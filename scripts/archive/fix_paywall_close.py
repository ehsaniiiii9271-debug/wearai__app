import re

with open("app/src/main/java/com.aistudio.fitmirror.qwertx/ui/screens/PaywallScreen.kt", "r") as f:
    content = f.read()

target = """    LaunchedEffect(Unit) {
        showContent = true
    }"""
replacement = """    LaunchedEffect(Unit) {
        showContent = true
    }
    
    LaunchedEffect(paymentUiState) {
        if (paymentUiState is com.aistudio.fitmirror.qwertx.ui.screens.PaymentUiState.PaymentSuccess) {
            // Optional auto-close, but wait let's just make the continue button work.
        }
    }"""
content = content.replace(target, replacement)

with open("app/src/main/java/com.aistudio.fitmirror.qwertx/ui/screens/PaywallScreen.kt", "w") as f:
    f.write(content)
