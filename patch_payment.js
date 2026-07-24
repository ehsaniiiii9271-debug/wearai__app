const fs = require('fs');

// Patch PaymentRepository.kt
let repoCode = fs.readFileSync('app/src/main/java/com/example/data/repository/PaymentRepository.kt', 'utf8');
repoCode = repoCode.replace(
    'suspend fun submitPaymentClaim(planName: String, planPrice: String): Result<Boolean> {',
    'suspend fun submitPaymentClaim(planName: String, planPrice: String, txHash: String): Result<Boolean> {'
);
repoCode = repoCode.replace(
    '"plan_price" to planPrice,',
    '"plan_price" to planPrice,\n                    "tx_hash" to txHash,'
);
fs.writeFileSync('app/src/main/java/com/example/data/repository/PaymentRepository.kt', repoCode);

// Patch TryOnViewModel.kt
let vmCode = fs.readFileSync('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', 'utf8');
vmCode = vmCode.replace(
    'fun submitPaymentClaim(planName: String, planPrice: String) {',
    'fun submitPaymentClaim(planName: String, planPrice: String, txHash: String) {'
);
vmCode = vmCode.replace(
    'paymentRepository.submitPaymentClaim(planName, planPrice)',
    'paymentRepository.submitPaymentClaim(planName, planPrice, txHash)'
);
fs.writeFileSync('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', vmCode);
