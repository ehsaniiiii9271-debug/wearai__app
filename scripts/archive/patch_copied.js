const fs = require('fs');
const file = 'app/src/main/java/com/example/ui/screens/PaywallScreen.kt';
let code = fs.readFileSync(file, 'utf8');

code = code.replace(/"Copied!"/g, '"Wallet link copied!"');

fs.writeFileSync(file, code);
