const fs = require('fs');
const file = '/app/applet/app/src/main/java/com/example/ui/screens/TryOnScreens.kt';
let code = fs.readFileSync(file, 'utf8');

code = code.replace('@Composable\\nfun TryOnStep2Screen(viewModel: TryOnViewModel', '@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)\\n@Composable\\nfun TryOnStep2Screen(viewModel: TryOnViewModel');

fs.writeFileSync(file, code);
