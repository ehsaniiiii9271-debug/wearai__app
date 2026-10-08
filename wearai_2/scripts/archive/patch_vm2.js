const fs = require('fs');
const file = 'app/src/main/java/com/example/ui/screens/TryOnViewModel.kt';
let code = fs.readFileSync(file, 'utf8');

const replacement = `    fun createCryptoPayment(planId: String, amountString: String) {
        viewModelScope.launch {
            _paymentUiState.value = PaymentUiState.CreatingInvoice
            val result = paymentRepository.createPayment(planId, amountString)
            if (result.isSuccess) {
                val response = result.getOrNull()
                if (response != null) {
                    val claimResult = paymentRepository.checkPaymentStatus(response.invoice_id)
                    if (claimResult.isSuccess) {
                        _paymentUiState.value = PaymentUiState.PaymentSuccess
                    } else {
                        _paymentUiState.value = PaymentUiState.Error("Payment notification failed.")
                    }
                } else {
                    _paymentUiState.value = PaymentUiState.Error("Failed to get payment ID.")
                }
            } else {
                _paymentUiState.value = PaymentUiState.Error(result.exceptionOrNull()?.localizedMessage ?: "Unknown error creating payment.")
            }
        }
    }`;

const regex = /fun createCryptoPayment\([\s\S]*?\}(?=\s*fun checkPaymentStatus)/;
code = code.replace(regex, replacement);

fs.writeFileSync(file, code);
