package com.aistudio.fitmirror.qwertx.data

import android.content.Context
import android.content.SharedPreferences
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeoutOrNull

data class SellerProfile(
    val email: String = "",
    val credits: Int = 0,
    val plan: String = ""
)

class SellerRepository(private val context: Context) {
    private val firestore by lazy { FirebaseFirestore.getInstance() }
    private val sellersCollection = firestore.collection("sellers")
    private val prefs: SharedPreferences = context.getSharedPreferences("seller_prefs", Context.MODE_PRIVATE)

    fun getLocalSellerProfile(uid: String, email: String): SellerProfile {
        val localCredits = prefs.getInt("credits_$uid", 0)
        val localPlan = prefs.getString("plan_$uid", "") ?: ""
        return SellerProfile(email, localCredits, localPlan)
    }

    suspend fun getSellerProfile(uid: String, email: String): SellerProfile {
        val local = getLocalSellerProfile(uid, email)
        return try {
            val result = withTimeoutOrNull(15000) {
                val document = sellersCollection.document(uid).get().await()
                if (document.exists()) {
                    val profile = document.toObject(SellerProfile::class.java) ?: SellerProfile(email = email)
                    saveToLocal(profile, uid)
                    profile
                } else {
                    null
                }
            }
            result ?: local
        } catch (e: Exception) {
            e.printStackTrace()
            local
        }
    }

    suspend fun updateCredits(uid: String, email: String, newCredits: Int, plan: String = "") {
        val profile = SellerProfile(email, newCredits, plan)
        saveToLocal(profile, uid)
        try {
            withTimeoutOrNull(15000) {
                sellersCollection.document(uid).set(profile).await()
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }
    
    suspend fun deductCredit(uid: String, email: String): Boolean {
        val profile = getLocalSellerProfile(uid, email)
        if (profile.credits > 0) {
            updateCredits(uid, email, profile.credits - 1, profile.plan)
            return true
        }
        return false
    }

    private fun saveToLocal(profile: SellerProfile, uid: String) {
        val editor = prefs.edit()
        editor.putInt("credits_$uid", profile.credits)
        editor.putString("plan_$uid", profile.plan)
        editor.apply()
    }
}
