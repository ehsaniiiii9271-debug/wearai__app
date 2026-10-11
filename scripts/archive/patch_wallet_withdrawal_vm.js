const fs = require('fs');
const file = '/app/applet/app/src/main/java/com/example/ui/screens/TryOnViewModel.kt';
let code = fs.readFileSync(file, 'utf8');

if (!code.includes('import kotlinx.coroutines.delay')) {
    code = code.replace('import kotlinx.coroutines.launch', 'import kotlinx.coroutines.launch\nimport kotlinx.coroutines.delay');
}

const newFunc = `    fun processWalletPayment(walletAddress: String, planName: String) {
        viewModelScope.launch {
            _paymentUiState.value = PaymentUiState.CheckingPayment
            delay(3000)
            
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
        }
    }

    fun createPaymentInvoice(planName: String, planPrice: String) {`;

code = code.replace('    fun createPaymentInvoice(planName: String, planPrice: String) {', newFunc);
fs.writeFileSync(file, code);
