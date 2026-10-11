package com.aistudio.fitmirror.qwertx

import com.aistudio.fitmirror.qwertx.ui.screens.businessPlans
import org.junit.Assert.assertTrue
import org.junit.Test

class PaywallPlanTest {
    @Test
    fun businessPlans_doNotUseOneTimePurchaseCaption() {
        assertTrue(
            "Business plans should not display a one-time purchase caption.",
            businessPlans.all { it.captionRes == 0 }
        )
    }
}
