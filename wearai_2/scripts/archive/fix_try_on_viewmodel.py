import re

with open("app/src/main/java/com.aistudio.fitmirror.qwertx/ui/screens/TryOnViewModel.kt", "r") as f:
    content = f.read()

target = """    fun processWalletPayment(txHash: String, planName: String) {
        viewModelScope.launch {
            _paymentUiState.value = PaymentUiState.CheckingPayment
            
            val isValid = if (txHash == "FREE_TEST_BYPASS") true else verifyTronTransaction(txHash, "TFqwmFURTMW6ksMZ6z8cWrpUUE3JbHMV8e")
            
            if (isValid) {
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
            } else {
                _paymentUiState.value = PaymentUiState.Error("Invalid or unconfirmed transaction. Please check the Hash and try again.")
            }
        }
    }"""

replacement = """    fun processWalletPayment(txHash: String, planName: String) {
        viewModelScope.launch {
            _paymentUiState.value = PaymentUiState.CheckingPayment
            try {
                val isValid = if (txHash == "FREE_TEST_BYPASS") true else verifyTronTransaction(txHash, "TFqwmFURTMW6ksMZ6z8cWrpUUE3JbHMV8e")
                
                if (isValid) {
                    val uid = auth.currentUser?.uid
                    if (uid != null) {
                        val profile = userRepository.getUserProfile(uid)
                        if (profile != null) {
                            val updatedProfile = profile.copy(
                                isSubscribed = true, 
                                freeUsesRemaining = 9999
                            )
                            userRepository.createUserProfile(updatedProfile)
                        } else {
                            val newProfile = com.aistudio.fitmirror.qwertx.data.UserProfile(
                                uid = uid,
                                email = auth.currentUser?.email ?: "",
                                freeUsesRemaining = 9999,
                                isSubscribed = true
                            )
                            userRepository.createUserProfile(newProfile)
                        }
                    }
                    _isSubscribed.value = true
                    _freeUsesRemaining.value = 9999
                    _paymentUiState.value = PaymentUiState.PaymentSuccess
                } else {
                    _paymentUiState.value = PaymentUiState.Error("Invalid or unconfirmed transaction. Please check the Hash and try again.")
                }
            } catch (e: Exception) {
                _paymentUiState.value = PaymentUiState.Error("Error: ${e.message}")
            }
        }
    }"""

content = content.replace(target, replacement)

with open("app/src/main/java/com.aistudio.fitmirror.qwertx/ui/screens/TryOnViewModel.kt", "w") as f:
    f.write(content)
