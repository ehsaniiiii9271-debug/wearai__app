const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', 'utf8');

const createInvoiceFunc = `
    fun createPaymentInvoice(planName: String, planPrice: String) {
        viewModelScope.launch {
            _paymentUiState.value = PaymentUiState.CreatingInvoice
            val result = paymentRepository.createInvoice(planName, planPrice)
            if (result.isSuccess) {
                _paymentUiState.value = PaymentUiState.InvoiceCreated(
                    paymentUrl = result.getOrNull() ?: "",
                    invoiceId = ""
                )
            } else {
                _paymentUiState.value = PaymentUiState.Error(result.exceptionOrNull()?.localizedMessage ?: "Failed to generate payment link.")
            }
        }
    }
`;

code = code.replace(
    'fun submitPaymentClaim(planName: String, planPrice: String, txHash: String) {',
    createInvoiceFunc + '\n    fun submitPaymentClaim(planName: String, planPrice: String, txHash: String) {'
);

fs.writeFileSync('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', code);
