import re

# Fix TryOnViewModel.kt
with open('app/src/main/java/com.aistudio.fitmirror.qwertx/ui/screens/TryOnViewModel.kt', 'r') as f:
    tvm = f.read()

old_process = """    fun processWalletPayment(txHash: String, planName: String, planPrice: String = "") {
        viewModelScope.launch {
            _paymentUiState.value = PaymentUiState.CheckingPayment
            try {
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
                    if (txHash != "FREE_TEST_BYPASS") {
                        paymentRepository.submitPaymentClaim(planName, planPrice, txHash)
                    }
                }
                kotlinx.coroutines.delay(1500)
                _isSubscribed.value = true
                _freeUsesRemaining.value = 9999
                _paymentUiState.value = PaymentUiState.PaymentSuccess
            } catch (e: Exception) {
                _paymentUiState.value = PaymentUiState.Error("Error: ${e.message}")
            }
        }
    }"""

new_process = """    fun processWalletPayment(txHash: String, planName: String, planPrice: String = "") {
        viewModelScope.launch {
            _paymentUiState.value = PaymentUiState.CheckingPayment
            try {
                val uid = auth.currentUser?.uid
                if (uid != null) {
                    // Just submit the claim, wait for admin approval
                    val result = paymentRepository.submitPaymentClaim(planName, planPrice, txHash)
                    if (result.isFailure) {
                        _paymentUiState.value = PaymentUiState.Error("Error: ${result.exceptionOrNull()?.message}")
                        return@launch
                    }
                }
                _paymentUiState.value = PaymentUiState.PaymentSuccess
            } catch (e: Exception) {
                _paymentUiState.value = PaymentUiState.Error("Error: ${e.message}")
            }
        }
    }"""

if "fun processWalletPayment" in tvm:
    tvm = re.sub(r'    fun processWalletPayment\(.*?\n    \}', new_process.strip(), tvm, flags=re.DOTALL)
    with open('app/src/main/java/com.aistudio.fitmirror.qwertx/ui/screens/TryOnViewModel.kt', 'w') as f:
        f.write(tvm)

# Fix PaywallScreen.kt UI
with open('app/src/main/java/com.aistudio.fitmirror.qwertx/ui/screens/PaywallScreen.kt', 'r') as f:
    ps = f.read()

old_success_ui = """                                Text("Thanks! Your subscription is being processed.", textAlign = TextAlign.Center)"""
new_success_ui = """                                Text("Payment received! Activation within a few hours.", textAlign = TextAlign.Center)"""
ps = ps.replace(old_success_ui, new_success_ui)

# Update LaunchedEffect to make sure we navigate
old_effect = """    LaunchedEffect(paymentUiState) {
        if (paymentUiState is com.aistudio.fitmirror.qwertx.ui.screens.PaymentUiState.PaymentSuccess) {
            kotlinx.coroutines.delay(2000)
            if (selectedTabIndex == 1) {
                onNavigateToSellerDashboard()
            } else {
                onClose()
            }
        }
    }"""

new_effect = """    LaunchedEffect(paymentUiState) {
        if (paymentUiState is com.aistudio.fitmirror.qwertx.ui.screens.PaymentUiState.PaymentSuccess) {
            kotlinx.coroutines.delay(2500)
            onNavigateToSellerDashboard()
        }
    }"""

ps = ps.replace(old_effect, new_effect)
with open('app/src/main/java/com.aistudio.fitmirror.qwertx/ui/screens/PaywallScreen.kt', 'w') as f:
    f.write(ps)

