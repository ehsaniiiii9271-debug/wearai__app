package com.aistudio.fitmirror.qwertx.data

import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.tasks.await
import java.util.UUID

data class ReferralCode(
    val code: String = "",
    val creatorUid: String = "",
    val isUsed: Boolean = false,
    val usedByUid: String? = null,
    val createdAt: Long = System.currentTimeMillis()
)

class ReferralRepository {
    private val firestore by lazy { FirebaseFirestore.getInstance() }
    private val referralsCollection = firestore.collection("referral_codes")

    suspend fun generateCode(creatorUid: String): Result<String> {
        return try {
            // Generate a random 8-character alphanumeric code
            val code = java.util.UUID.randomUUID().toString().substring(0, 8).uppercase()
            val referral = ReferralCode(code = code, creatorUid = creatorUid)
            
            val projectId = firestore.app.options.projectId
            android.util.Log.d("FIREBASE_PROJECT", "Firebase project ID: $projectId")
            
            // 1. Write to "referral_codes" collection (existing app logic compatibility)
            referralsCollection.document(code).set(referral).await()
            
            // 2. Write to "codes" collection (user's critical request)
            val userEmail = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser?.email?.lowercase() ?: ""
            val codeMap = mapOf(
                "code" to code,
                "creatorUid" to creatorUid,
                "creatorEmail" to userEmail,
                "isUsed" to false,
                "usedByUid" to null,
                "createdAt" to com.google.firebase.firestore.FieldValue.serverTimestamp()
            )
            firestore.collection("codes").document(code).set(codeMap)
                .addOnSuccessListener {
                    android.util.Log.d("FIREBASE_WRITE", "SUCCESS WRITE to fitai-503ad/codes for code: $code")
                }
                .addOnFailureListener { e ->
                    android.util.Log.e("FIREBASE_WRITE", "FAIL creating code in codes: " + e.message)
                }
                .await()
                
            Result.success(code)
        } catch (e: Exception) {
            android.util.Log.e("FIREBASE_WRITE", "FAIL creating code: " + e.message)
            Result.failure(e)
        }
    }

    suspend fun getGeneratedCodes(creatorUid: String): List<ReferralCode> {
        return try {
            val snapshot = referralsCollection.whereEqualTo("creatorUid", creatorUid).get().await()
            snapshot.documents.mapNotNull { it.toObject(ReferralCode::class.java) }.sortedByDescending { it.createdAt }
        } catch (e: Exception) {
            emptyList()
        }
    }

    suspend fun redeemCode(uid: String, code: String): Result<Boolean> {
        return try {
            val doc = referralsCollection.document(code.uppercase()).get().await()
            if (!doc.exists()) {
                return Result.failure(Exception("Invalid referral code."))
            }
            val referral = doc.toObject(ReferralCode::class.java)
            if (referral == null) {
                return Result.failure(Exception("Invalid referral code data."))
            }
            if (referral.isUsed) {
                return Result.failure(Exception("This referral code has already been used."))
            }
            if (referral.creatorUid == uid) {
                return Result.failure(Exception("You cannot use your own referral code."))
            }

            // Mark as used
            referralsCollection.document(code.uppercase()).update(
                mapOf(
                    "isUsed" to true,
                    "usedByUid" to uid
                )
            ).await()
            Result.success(true)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
}
