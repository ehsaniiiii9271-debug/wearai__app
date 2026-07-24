const fs = require('fs');
const file = 'app/src/main/java/com/example/ui/screens/PaywallScreen.kt';
let code = fs.readFileSync(file, 'utf8');

code = code.replace(
    'val isLoggedIn = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null',
    'val isLoggedIn = true // com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null'
);

fs.writeFileSync(file, code);
