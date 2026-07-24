import re

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "r") as f:
    content = f.read()

# Add imports
if "import com.example.services.FloatingWidgetService" not in content:
    content = content.replace("import com.example.R", "import com.example.services.FloatingWidgetService\nimport com.example.services.ScannedState\nimport android.content.Intent\nimport android.app.Activity\nimport com.example.R")

# Modify TryOnStep1Screen declaration to include context and state
step1_start = r'fun TryOnStep1Screen\(viewModel: TryOnViewModel, onNext: \(\) -> Unit, onBack: \(\) -> Unit\) \{'
step1_vars = """fun TryOnStep1Screen(viewModel: TryOnViewModel, onNext: () -> Unit, onBack: () -> Unit) {
    val context = LocalContext.current
    val shouldProcess by ScannedState.shouldProcess.collectAsState()
    val scannedClothingUri by ScannedState.clothingUri.collectAsState()
    
    LaunchedEffect(shouldProcess) {
        if (shouldProcess && scannedClothingUri != null) {
            viewModel.setClothingPhoto(scannedClothingUri!!)
            ScannedState.shouldProcess.value = false
            ScannedState.clothingUri.value = null
            onNext()
        }
    }"""
content = re.sub(step1_start, step1_vars, content)

# Modify FashionGradientButton
btn_pattern = r'FashionGradientButton\(\s*text = "CONTINUE",\s*onClick = onNext,\s*enabled = userPhotoUri != null,\s*modifier = Modifier\.fillMaxWidth\(\)\s*\)'
btn_replacement = """FashionGradientButton(
                    text = "START MAGIC SCANNER",
                    onClick = {
                        val intent = Intent(context, FloatingWidgetService::class.java)
                        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION.O) {
                            context.startForegroundService(intent)
                        } else {
                            context.startService(intent)
                        }
                        (context as? Activity)?.moveTaskToBack(true)
                    },
                    enabled = userPhotoUri != null,
                    modifier = Modifier.fillMaxWidth()
                )"""
content = re.sub(btn_pattern, btn_replacement, content)

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "w") as f:
    f.write(content)
