const fs = require('fs');
const file = '/app/applet/app/src/main/java/com/example/ui/screens/PaywallScreen.kt';
let code = fs.readFileSync(file, 'utf8');

code = code.replace(
    'val destinationWallet = "TDV1xY...YOUR_TRON_WALLET...XYZ"',
    'val destinationWallet = "TFqwmFURTMW6ksMZ6z8cWrpUUE3JbHMV8e"'
);

fs.writeFileSync(file, code);
