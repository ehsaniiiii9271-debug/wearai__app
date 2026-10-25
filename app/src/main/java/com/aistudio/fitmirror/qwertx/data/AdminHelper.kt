package com.aistudio.fitmirror.qwertx.data

import android.content.Context
import com.google.firebase.auth.FirebaseAuth

/**
 * Whether the signed-in account is an admin.
 *
 * This used to hold the owner's email and uid as string constants. They ended up
 * inside every APK, readable with jadx, and the only way to add or remove an
 * admin was to ship a new build. The allowlist lives in Firestore
 * (`admins/{uid}`) and is served by /api/whoami; this object just caches the
 * answer for the UI.
 *
 * The cache is a convenience, never the authority: every privileged endpoint
 * re-checks the Firestore document server-side, so a tampered cache buys a
 * screen, not a capability.
 */
object AdminHelper {

    @Volatile
    private var cachedIsAdmin: Boolean = false

    /** Called at startup with the last known answer, before the network replies. */
    fun primeFromCache(isAdmin: Boolean) {
        cachedIsAdmin = isAdmin
    }

    /** Called after /api/whoami answers. */
    fun setAdmin(isAdmin: Boolean) {
        cachedIsAdmin = isAdmin
    }

    fun isCurrentUserAdmin(): Boolean {
        // No session, no admin: a signed-out user must never inherit the flag
        // left behind by the previous account on this device.
        if (FirebaseAuth.getInstance().currentUser == null) return false
        return cachedIsAdmin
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
            "bulk_300" -> 300
            "bulk_500" -> 500
            "bulk_700" -> 700
            "bulk_1000" -> 1000
            "bulk_1500" -> 1500
            "bulk_3000" -> 3000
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