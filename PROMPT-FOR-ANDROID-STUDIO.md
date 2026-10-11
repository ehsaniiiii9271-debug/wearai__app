# Prompt for Android Studio AI

Copy everything inside the fenced block below and paste it into Android Studio's
AI assistant. It describes one file, one bug, and the exact fix.

---

## The bug in one line

`SellerProvisioning.ensurePublicKey()` writes the seller's `pk_live_` key to
Firestore successfully, then throws that key away when a **non-essential** HTTP
call to `/api/seller-provision` fails — so the dashboard shows
"Setting up your link. Tap Refresh Sync to try again." forever, no matter how
many credits the seller has.

## Why this is safe to fix on the client

The key mint already happens entirely in Firestore from the app
(`FirebaseFirestore.getInstance().collection("sellers").document(uid)`), and the
app writes `sellers/{uid}` directly in five other places too, so it has the
needed write access. The server call is only meant to keep a secondary record in
sync. Treating it as mandatory turns an optional step into a hard failure.

## The fix

In `app/src/main/java/com/aistudio/fitmirror/qwertx/data/SellerProvisioning.kt`,
`ensurePublicKey()` currently looks like this (lines ~36-79):

```kotlin
suspend fun ensurePublicKey(uid: String, orderId: String? = null): String? {
    return try {
        val firestore = FirebaseFirestore.getInstance()
        val sellerRef = firestore.collection("sellers").document(uid)
        val candidate = "pk_live_" + UUID.randomUUID().toString().replace("-", "")

        val key = firestore.runTransaction { transaction ->
            val existingKey = transaction.get(sellerRef).getString("public_key")
            if (!existingKey.isNullOrBlank()) {
                existingKey
            } else {
                transaction.set(
                    sellerRef,
                    mapOf("uid" to uid, "public_key" to candidate),
                    SetOptions.merge()
                )
                candidate
            }
        }.await()

        val token = FirebaseAuth.getInstance().currentUser?.getIdToken(false)?.await()?.token
            ?: return null

        val response = RetrofitClient.paymentApi.provisionSeller(
            authorization = "Bearer $token",
            request = SellerProvisionRequest(public_key = key, order_id = orderId)
        )
        if (!response.isSuccessful || response.body()?.success != true) {
            throw IllegalStateException(response.body()?.error ?: "Seller provisioning failed")
        }

        val provisionedKey = response.body()?.publicKey ?: key
        if (provisionedKey != key) {
            sellerRef.set(mapOf("public_key" to provisionedKey), SetOptions.merge()).await()
        }
        provisionedKey
    } catch (e: Exception) {
        Log.e(TAG, "Could not create the seller public key", e)
        null
    }
}
```

Change it to the following three things:

1. Keep the Firestore transaction exactly as it is — do not touch the minting
   logic or the `pk_live_` format.
2. Once the transaction returns a non-blank key, **that key is the result**.
   Move the server call into its own `try { } catch { }` block so a failure is
   logged but never changes the return value.
3. Delete the throw. If the server responds with a *different* key, still mirror
   it into Firestore (the server is the authority when it is reachable), but
   never treat an unreachable server as "no key".

The corrected function:

```kotlin
suspend fun ensurePublicKey(uid: String, orderId: String? = null): String? {
    // 1. Mint or read the key in Firestore. This is the only step that must
    //    succeed: the key lives in Firestore and the buyer's redemption path
    //    reads it from there.
    val key: String = try {
        val firestore = FirebaseFirestore.getInstance()
        val sellerRef = firestore.collection("sellers").document(uid)
        val candidate = "pk_live_" + UUID.randomUUID().toString().replace("-", "")

        firestore.runTransaction { transaction ->
            val existingKey = transaction.get(sellerRef).getString("public_key")
            if (!existingKey.isNullOrBlank()) {
                existingKey
            } else {
                transaction.set(
                    sellerRef,
                    mapOf("uid" to uid, "public_key" to candidate),
                    SetOptions.merge()
                )
                candidate
            }
        }.await()
    } catch (e: Exception) {
        Log.e(TAG, "Could not create the seller public key", e)
        return null
    }

    if (key.isBlank()) return null

    // 2. Best-effort: let the server mirror its own record. A failure here must
    //    NOT discard a key that is already live in Firestore, otherwise the
    //    seller sees an empty link card forever whenever the endpoint is down
    //    or not deployed yet.
    try {
        val token = FirebaseAuth.getInstance().currentUser?.getIdToken(false)?.await()?.token
            ?: return key

        val response = RetrofitClient.paymentApi.provisionSeller(
            authorization = "Bearer $token",
            request = SellerProvisionRequest(public_key = key, order_id = orderId)
        )

        // The server is the authority when it answers, so mirror a differing key
        // back into Firestore. An unreachable server changes nothing.
        val provisionedKey = response.body()?.publicKey
        if (response.isSuccessful && !provisionedKey.isNullOrBlank() && provisionedKey != key) {
            FirebaseFirestore.getInstance()
                .collection("sellers").document(uid)
                .set(mapOf("public_key" to provisionedKey), SetOptions.merge())
                .await()
            return provisionedKey
        }
    } catch (e: Exception) {
        Log.w(TAG, "Seller provisioning endpoint unreachable; keeping the local key", e)
    }

    return key
}
```

4. Confirm the imports at the top of the file still cover `Log`, `UUID`,
   `SetOptions`, `FirebaseAuth`, `FirebaseFirestore`, `RetrofitClient`,
   `SellerProvisionRequest` and `kotlinx.coroutines.tasks.await`. Add any that
   are missing.

5. Verify it compiles:

```
./gradlew :app:compileDebugKotlin
```

## Also update the error text

The card currently falls back to
`referral_link_preparing` = "Setting up your link. Tap Refresh Sync to try again."
in `app/src/main/res/values/strings.xml`. After this fix it should almost never
appear, but if the seller genuinely has no credits, the correct message is
`referral_link_needs_pack`. Check the branch in
`SellerDashboardScreen.kt` around `SellerLinkCard` and make sure:

- `publicKey` blank **and** `credits > 0` → `referral_link_preparing`
- `publicKey` blank **and** `credits == 0` → `referral_link_needs_pack`

## What this does NOT fix

`https://wearai-app.vercel.app/api/seller-provision` returns **404** because that
function has not been deployed. This prompt makes the app resilient to that, which
is the correct client behaviour regardless. The endpoint still needs to be
deployed for the server-side record to be created — but the seller's link will
work without it.
