package com.aistudio.fitmirror.qwertx.data

object AppConfig {
    // Set to true for testing in Android Studio, false for Release APK
    const val IS_TEST_MODE = false 
    const val FEEDBACK_EMAIL = "im.wearai@gmail.com"

    // Base of every seller's public referral link; the seller's pk_live_ key is
    // appended to it. Kept here so the domain can move without touching the UI.
    // Must stay on the same host as RetrofitClient.BASE_URL, because the link page
    // posts back to /api/claim-code on its own origin.
    const val REFERRAL_LINK_BASE = "https://wearai-app.vercel.app/r?pk="

    // The brand account a seller has to follow before their own handle can be
    // printed on buyer photos. One place to change it if the handle moves.
    const val WEARAI_INSTAGRAM_HANDLE = "wearai__"
    const val WEARAI_INSTAGRAM_URL = "https://instagram.com/$WEARAI_INSTAGRAM_HANDLE"
}