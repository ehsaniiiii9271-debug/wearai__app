package com.aistudio.fitmirror.qwertx.data
import android.content.Context
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.SetOptions
import kotlinx.coroutines.tasks.await

class SellerRepository(context: Context) {
    private val prefs = context.getSharedPreferences("seller_prefs", Context.MODE_PRIVATE)
    private val firestore by lazy { FirebaseFirestore.getInstance() }
    fun getLocalSellerProfile(uid: String, email: String): SellerProfile {
        val credits = prefs.getInt("credits_$uid", 0)
        val platform = prefs.getString("seller_platform_$uid", "Instagram") ?: "Instagram"
        val handle = prefs.getString("seller_handle_$uid", "") ?: ""
        val publicKey = prefs.getString("seller_public_key_$uid", "") ?: ""
        return SellerProfile(uid=uid, email=email, credits=credits, socialPlatform=platform, socialHandle=handle, instagramPageId=handle, publicKey=publicKey)
    }
    fun saveSellerProfile(p: SellerProfile) {
        // ذخیره در SharedPreferences
        val editor = prefs.edit()
            .putInt("credits_${p.uid}", p.credits)
            .putString("seller_platform_${p.uid}", p.socialPlatform)
            .putString("seller_handle_${p.uid}", p.socialHandle)
        // Only cache a key we actually have; never overwrite a stored one with "".
        if (p.publicKey.isNotBlank()) editor.putString("seller_public_key_${p.uid}", p.publicKey)
        editor.apply()

        // ✅ ذخیره در Firestore
        try {
            val data = mutableMapOf<String, Any>(
                "uid" to p.uid,
                "email" to p.email,
                "credits" to p.credits,
                "socialPlatform" to p.socialPlatform,
                "socialHandle" to p.socialHandle,
                "instagramPageId" to p.instagramPageId
            )
            // Same rule for Firestore: merge() with a blank value would clobber the
            // live pk_live_ key that PaymentViewModel minted at purchase time.
            if (p.publicKey.isNotBlank()) data["public_key"] = p.publicKey
            firestore.collection("sellers").document(p.uid).set(data, SetOptions.merge())
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }
    suspend fun getSellerProfile(uid: String, email: String): SellerProfile {
        return try {
            val doc = firestore.collection("sellers").document(uid).get().await()
            if(doc.exists()) SellerProfile.fromDocument(doc) else getLocalSellerProfile(uid, email)
        } catch(e: Exception) { getLocalSellerProfile(uid, email) }
    }

    /**
     * Caches a freshly minted pk_live_ key locally so the link card can render it
     * on the next cold start, before Firestore answers.
     *
     * Deliberately narrower than saveSellerProfile: it must never touch credits,
     * which the caller may only hold a stale copy of.
     */
    fun cacheSellerPublicKey(uid: String, publicKey: String) {
        if (publicKey.isBlank()) return
        prefs.edit().putString("seller_public_key_$uid", publicKey).apply()
    }
}