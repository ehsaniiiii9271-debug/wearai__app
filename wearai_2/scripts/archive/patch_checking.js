const fs = require('fs');
const file = '/app/applet/app/src/main/java/com/example/ui/screens/PaywallScreen.kt';
let code = fs.readFileSync(file, 'utf8');

code = code.replace(
    'is PaymentUiState.CreatingInvoice -> {',
    `is PaymentUiState.CreatingInvoice -> {
                        CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                        Spacer(modifier = Modifier.height(8.dp))
                        Text("Submitting your payment claim...")
                    }
                    is PaymentUiState.CheckingPayment -> {
                        CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                        Spacer(modifier = Modifier.height(8.dp))
                        Text("Processing wallet withdrawal...")
                    }
                    // DUMMY TO AVOID DUPLICATION IF NEEDED
                    is PaymentUiState.CreatingInvoiceDummy -> {`
);

fs.writeFileSync(file, code);
