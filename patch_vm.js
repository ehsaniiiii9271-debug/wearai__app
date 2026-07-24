const fs = require('fs');
const file = 'app/src/main/java/com/example/ui/screens/TryOnViewModel.kt';
let code = fs.readFileSync(file, 'utf8');

const regex = /fun createCryptoPayment\([\s\S]*?\}(?=\s*fun resetPaymentState)/;
const replacement = `fun submitPaymentClaim(planName: String, planPrice: String) {
        viewModelScope.launch {
            _paymentUiState.value = PaymentUiState.CreatingInvoice
            val result = paymentRepository.submitPaymentClaim(planName, planPrice)
            if (result.isSuccess) {
                _paymentUiState.value = PaymentUiState.PaymentSuccess
            } else {
                _paymentUiState.value = PaymentUiState.Error(result.exceptionOrNull()?.localizedMessage ?: "Unknown error.")
            }
        }
    }`;

code = code.replace(regex, replacement);
fs.writeFileSync(file, code);
