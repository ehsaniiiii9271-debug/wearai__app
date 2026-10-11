package com.aistudio.fitmirror.qwertx.data

import android.content.Context
import com.google.firebase.auth.FirebaseAuth

object AdminHelper {

    private val ADMIN_UIDS = setOf(
        "ht8FbhIzfhRPundRO9PeSU3xL0Y2"
    )

    private val ADMIN_EMAILS = setOf(
        "hastamesy@gmail.com"
    ).map { it.lowercase() }.toSet()

    fun isCurrentUserAdmin(): Boolean {
        val user = FirebaseAuth.getInstance().currentUser ?: return false
        val uid = user.uid
        val email = user.email?.lowercase()?.trim() ?: ""
        return ADMIN_UIDS.contains(uid) || ADMIN_EMAILS.contains(email)
    }

    fun canAccessFeatures(context: Context): Boolean {
        if (isCurrentUserAdmin()) return true
        val prefs = context.getSharedPreferences("app_prefs", Context.MODE_PRIVATE)
        return prefs.getBoolean("has_used_referral_code", false)
    }

    fun canGenerateCode(credits: Int): Boolean {
        return credits > 0
    }

    fun getExpectedCreditsForPack(packId: String): Int {
        return when (packId) {
            "pack_1" -> 20
            "pack_2" -> 40
            "pack_3" -> 70
            "pack_4" -> 120
            "bulk_300" -> 500
            "bulk_500" -> 1000
            "bulk_700" -> 1600
            "bulk_1000" -> 3000
            "bulk_1500" -> 5000
            "bulk_3000" -> 15000
            else -> 20
        }
    }

    fun logCurrentUser() {
        val user = FirebaseAuth.getInstance().currentUser
        android.util.Log.d("ADMIN_CHECK", "==============================")
        android.util.Log.d("ADMIN_CHECK", "UID: ${user?.uid ?: "NULL - NOT LOGGED IN"}")
        android.util.Log.d("ADMIN_CHECK", "Email: ${user?.email ?: "NULL"}")
        android.util.Log.d("ADMIN_CHECK", "IsAdmin: ${isCurrentUserAdmin()}")
        android.util.Log.d("ADMIN_CHECK", "==============================")
    }
}