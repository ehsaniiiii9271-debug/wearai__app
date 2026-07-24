const fs = require('fs');
const file = '/app/applet/app/src/main/java/com/example/ui/screens/PaywallScreen.kt';
let code = fs.readFileSync(file, 'utf8');

if (!code.includes('import androidx.compose.material.icons.filled.ContentCopy')) {
    code = code.replace('import androidx.compose.material.icons.filled.CheckCircle', 'import androidx.compose.material.icons.filled.CheckCircle\nimport androidx.compose.material.icons.filled.ContentCopy');
}

fs.writeFileSync(file, code);
