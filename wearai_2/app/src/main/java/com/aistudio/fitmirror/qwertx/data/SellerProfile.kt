package com.aistudio.fitmirror.qwertx.data

import com.google.firebase.firestore.DocumentSnapshot

data class SellerProfile(
    val uid: String = "",
    val email: String = "",
    val credits: Int = 0,
    val totalEarnings: Double = 0.0,
    val referralCodesGenerated: Int = 0,
    val referralCodesUsed: Int = 0,
    val socialPlatform: String = "Instagram",
    val socialHandle: String = "",
    val instagramPageId: String = "",
    // The seller's public key (pk_live_...) is minted once at purchase time by
    // PaymentViewModel and is what makes the shared referral link unique to this
    // seller. It is read-only here on purpose: writing it back could overwrite a
    // live key with an empty string, so toMap() never emits it.
    val publicKey: String = "",
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis()
) {
    fun toMap(): Map<String, Any> = mapOf(
        "uid" to uid,
        "email" to email,
        "credits" to credits,
        "totalEarnings" to totalEarnings,
        "referralCodesGenerated" to referralCodesGenerated,
        "referralCodesUsed" to referralCodesUsed,
        "socialPlatform" to socialPlatform,
        "socialHandle" to socialHandle,
        "instagramPageId" to socialHandle.ifEmpty { instagramPageId },
        "createdAt" to createdAt,
        "updatedAt" to System.currentTimeMillis()
    )
    companion object {
        fun fromDocument(doc: DocumentSnapshot): SellerProfile {
            val data = doc.data ?: return SellerProfile(uid = doc.id)
            return SellerProfile(
                uid = data["uid"] as? String ?: doc.id,
                email = data["email"] as? String ?: "",
                credits = (data["credits"] as? Long)?.toInt() ?: (data["credits"] as? Int) ?: 0,
                totalEarnings = (data["totalEarnings"] as? Double) ?: 0.0,
                referralCodesGenerated = (data["referralCodesGenerated"] as? Long)?.toInt() ?: 0,
                referralCodesUsed = (data["referralCodesUsed"] as? Long)?.toInt() ?: 0,
                socialPlatform = data["socialPlatform"] as? String ?: "Instagram",
                socialHandle = data["socialHandle"] as? String ?: data["instagramPageId"] as? String ?: "",
                instagramPageId = data["instagramPageId"] as? String ?: data["socialHandle"] as? String ?: "",
                publicKey = data["public_key"] as? String ?: "",
                createdAt = data["createdAt"] as? Long ?: System.currentTimeMillis(),
                updatedAt = data["updatedAt"] as? Long ?: System.currentTimeMillis()
            )
        }
    }
}