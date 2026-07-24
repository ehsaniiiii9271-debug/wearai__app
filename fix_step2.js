const fs = require('fs');
const file = '/app/applet/app/src/main/java/com/example/ui/screens/TryOnScreens.kt';
let code = fs.readFileSync(file, 'utf8');

// First, fix the broken TryOnStep2Screen that has no '{'
code = code.replace('fun TryOnStep2Screen(viewModel: TryOnViewModel, onGenerate: () -> Unit, onBack: () -> Unit)\n    val clothingPhotoUri', 'fun TryOnStep2Screen(viewModel: TryOnViewModel, onGenerate: () -> Unit, onBack: () -> Unit) {\n    val clothingPhotoUri');

fs.writeFileSync(file, code);
