package com.aistudio.fitmirror.qwertx

object FreeTrialPolicy {
    const val FREE_TRIAL_MAX_CLOTHING_PHOTOS = 3

    fun maxClothingPhotosForFreeTrial(): Int = FREE_TRIAL_MAX_CLOTHING_PHOTOS

    fun canGenerateReferralCode(isFreeTrial: Boolean): Boolean = !isFreeTrial
}
