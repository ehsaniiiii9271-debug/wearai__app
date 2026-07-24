const fs = require('fs');
const file = '/app/applet/app/src/main/java/com/example/ui/screens/PaywallScreen.kt';
let code = fs.readFileSync(file, 'utf8');

code = code.replace(
    'Text("Processing wallet withdrawal...")',
    'Text("Verifying transaction hash...")'
);

fs.writeFileSync(file, code);
