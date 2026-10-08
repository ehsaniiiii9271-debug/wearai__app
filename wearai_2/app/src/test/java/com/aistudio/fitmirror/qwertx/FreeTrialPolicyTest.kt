package com.aistudio.fitmirror.qwertx

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class FreeTrialPolicyTest {
    @Test
    fun businessFreeTrial_allowsThreeAiPhotosAndNoReferralCode() {
        assertEquals(3, FreeTrialPolicy.maxClothingPhotosForFreeTrial())
        assertFalse(FreeTrialPolicy.canGenerateReferralCode(isFreeTrial = true))
        assertTrue(FreeTrialPolicy.canGenerateReferralCode(isFreeTrial = false))
    }
}
