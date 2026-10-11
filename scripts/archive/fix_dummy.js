const fs = require('fs');
const file = '/app/applet/app/src/main/java/com/example/ui/screens/PaywallScreen.kt';
let code = fs.readFileSync(file, 'utf8');

code = code.replace(
    /is PaymentUiState\.CreatingInvoiceDummy -> \{[\s\S]*?is PaymentUiState\.InvoiceCreated/g,
    'is PaymentUiState.InvoiceCreated'
);

fs.writeFileSync(file, code);
