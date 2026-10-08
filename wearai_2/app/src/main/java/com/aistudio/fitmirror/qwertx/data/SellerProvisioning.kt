package com.aistudio.fitmirror.qwertx.data

import android.util.Log
import com.aistudio.fitmirror.qwertx.data.api.RetrofitClient
import com.aistudio.fitmirror.qwertx.data.api.SellerProvisionRequest
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.tasks.await
import java.util.UUID

/**
 * Owns the seller's `pk_live_...` key, which is the whole identity of their
 * referral link.
 *
 * The key has to exist before the dashboard can show a link. It used to be
 * minted only inside the payment polling loop, which meant any seller who
 * received credits another way -- an admin/test grant, a manual top-up, or an
 * account that predates referral links -- had no key at all and saw an empty
 * link card. Minting is idempotent, so it is now safe to call from anywhere the
 * key might be needed.
 */
object SellerProvisioning {

    private const val TAG = "SellerProvisioning"

    /**
     * Returns the seller's public key, creating it when absent.
     *
     * Safe to call repeatedly and concurrently: an existing key is never
     * replaced, so a link the seller already shared keeps working. Returns null
     * only when nobody is signed in or the server could not be reached.
     *
     * @param orderId only pass this on the payment path. The server verifies that
     *   the order is paid before it mints codes, so a bogus id is rejected.
     */
    suspend fun ensurePublicKey(uid: String, orderId: String? = null): String? {
        return try {
            val candidate = "pk_live_" + UUID.randomUUID().toString().replace("-", "")
            val token = FirebaseAuth.getInstance().currentUser?.getIdToken(false)?.await()?.token
                ?: return null

            val response = RetrofitClient.paymentApi.provisionSeller(
                authorization = "Bearer $token",
                request = SellerProvisionRequest(public_key = candidate, order_id = orderId)
            )
            if (!response.isSuccessful || response.body()?.success != true) {
                throw IllegalStateException(
                    response.body()?.error ?: "Seller provisioning failed (${response.code()})"
                )
            }

            // The server is authoritative and writes through Admin SDK. Avoid a
            // client-side Firestore write here: seller security rules may forbid
            // it, which would otherwise prevent provisioning from ever running.
            response.body()?.publicKey?.takeIf { it.isNotBlank() } ?: candidate
        } catch (e: Exception) {
            Log.e(TAG, "Could not create the seller public key", e)
            null
        }
    }
}
