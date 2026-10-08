const fs = require('fs');
const file = '/app/applet/app/src/main/java/com/example/ui/screens/TryOnScreens.kt';
let code = fs.readFileSync(file, 'utf8');

code = code.replace(/@OptIn\\(ExperimentalMaterial3Api::class\\)\\n@Composable\\n@OptIn\\(ExperimentalMaterial3Api::class\\)\\n@Composable/g, '@OptIn(ExperimentalMaterial3Api::class)\\n@Composable');

fs.writeFileSync(file, code);
