import re

with open('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', 'r') as f:
    content = f.read()

new_process = """    fun processWalletPayment(txHash: String, planName: String, planPrice: String = "") {
        viewModelScope.launch {
            _paymentUiState.value = PaymentUiState.CheckingPayment
            try {
                val uid = auth.currentUser?.uid
                if (uid != null) {
                    // Save claim to Firestore
                    val result = paymentRepository.submitPaymentClaim(planName, planPrice, txHash)
                    if (result.isFailure) {
                        _paymentUiState.value = PaymentUiState.Error("Error: ${result.exceptionOrNull()?.message}")
                        return@launch
                    }
                    
                    // Grant access immediately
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
                    _isSubscribed.value = true
                    _freeUsesRemaining.value = 9999
                }
                
                _paymentUiState.value = PaymentUiState.PaymentSuccess
            } catch (e: Exception) {
                _paymentUiState.value = PaymentUiState.Error("Error: ${e.message}")
            }
        }
    }"""

pattern = re.compile(r'    fun processWalletPayment\(txHash: String, planName: String, planPrice: String = ""\) \{.*?    \}', re.DOTALL)
content = pattern.sub(new_process, content)

with open('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', 'w') as f:
    f.write(content)

