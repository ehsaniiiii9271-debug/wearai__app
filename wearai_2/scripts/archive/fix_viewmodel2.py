import re

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "r") as f:
    content = f.read()

target = """            if (isValid) {
                val uid = auth.currentUser?.uid
                if (uid != null) {
                    val profile = userRepository.getUserProfile(uid)
                    if (profile != null) {
                        val updatedProfile = profile.copy(
                            isSubscribed = true, 
                            freeUsesRemaining = 9999
                        )
                        userRepository.createUserProfile(updatedProfile)
                        _isSubscribed.value = true
                        _freeUsesRemaining.value = 9999
                    }
                }
                _paymentUiState.value = PaymentUiState.PaymentSuccess
            }"""

replacement = """            if (isValid) {
                val uid = auth.currentUser?.uid
                if (uid != null) {
                    val profile = userRepository.getUserProfile(uid)
                    if (profile != null) {
                        val updatedProfile = profile.copy(
                            isSubscribed = true, 
                            freeUsesRemaining = 9999
                        )
                        userRepository.createUserProfile(updatedProfile)
                    }
                }
                _isSubscribed.value = true
                _freeUsesRemaining.value = 9999
                _paymentUiState.value = PaymentUiState.PaymentSuccess
            }"""

content = content.replace(target, replacement)

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "w") as f:
    f.write(content)
