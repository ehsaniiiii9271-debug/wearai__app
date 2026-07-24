import re

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "r") as f:
    content = f.read()

target = """                _isSubscribed.value = true
                _freeUsesRemaining.value = 9999
                _paymentUiState.value = PaymentUiState.PaymentSuccess"""

replacement = """                kotlinx.coroutines.delay(1500)
                _isSubscribed.value = true
                _freeUsesRemaining.value = 9999
                _paymentUiState.value = PaymentUiState.PaymentSuccess"""

content = content.replace(target, replacement)

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "w") as f:
    f.write(content)
