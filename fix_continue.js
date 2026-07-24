const fs = require('fs');
const file = 'app/src/main/java/com/example/ui/screens/PaywallScreen.kt';
let code = fs.readFileSync(file, 'utf8');

code = code.replace(
    'text = "CONTINUE",\n                                    onClick = onNavigateToLogin,',
    'text = "CONTINUE",\n                                    onClick = onClose,'
);
fs.writeFileSync(file, code);
