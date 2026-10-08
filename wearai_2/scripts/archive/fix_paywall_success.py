import re

with open('app/src/main/java/com.aistudio.fitmirror.qwertx/ui/screens/PaywallScreen.kt', 'r') as f:
    content = f.read()

old_launched_effect = """    LaunchedEffect(paymentUiState) {
        if (paymentUiState is com.aistudio.fitmirror.qwertx.ui.screens.PaymentUiState.PaymentSuccess) {
            // Optional auto-close, but wait let's just make the continue button work.
        }
    }"""

new_launched_effect = """    LaunchedEffect(paymentUiState) {
        if (paymentUiState is com.aistudio.fitmirror.qwertx.ui.screens.PaymentUiState.PaymentSuccess) {
            kotlinx.coroutines.delay(2000)
            if (selectedTabIndex == 1) {
                onNavigateToSellerDashboard()
            } else {
                onClose()
            }
        }
    }"""

content = content.replace(old_launched_effect, new_launched_effect)

with open('app/src/main/java/com.aistudio.fitmirror.qwertx/ui/screens/PaywallScreen.kt', 'w') as f:
    f.write(content)
