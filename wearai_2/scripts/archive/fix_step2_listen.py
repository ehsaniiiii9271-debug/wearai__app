import re

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "r") as f:
    content = f.read()

listen_code = """    val context = LocalContext.current
    
    val shouldProcess by ScannedState.shouldProcess.collectAsState()
    val scannedClothingUris by ScannedState.clothingUris.collectAsState()
    
    LaunchedEffect(shouldProcess) {
        if (shouldProcess && scannedClothingUris.isNotEmpty()) {
            viewModel.setClothingPhotos(scannedClothingUris)
            ScannedState.shouldProcess.value = false
            ScannedState.clothingUris.value = emptyList()
        }
    }"""

content = content.replace("    val context = LocalContext.current", listen_code, 1)

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "w") as f:
    f.write(content)
