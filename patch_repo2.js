const fs = require('fs');
const file = 'app/src/main/java/com/example/data/repository/PaymentRepository.kt';
let code = fs.readFileSync(file, 'utf8');

code = code.replace(
  'suspend fun createPayment(planId: String): Result<CreatePaymentResponse> {',
  'suspend fun createPayment(planId: String, amountString: String = "0.0"): Result<CreatePaymentResponse> {'
);

code = code.replace(
  '"amount" to 0.0,',
  '"amount" to (amountString.replace(Regex("[^0-9.]"), "").toDoubleOrNull() ?: 0.0),'
);

code = code.replace(
  'amount = 0.0,',
  'amount = (amountString.replace(Regex("[^0-9.]"), "").toDoubleOrNull() ?: 0.0),'
);

fs.writeFileSync(file, code);
