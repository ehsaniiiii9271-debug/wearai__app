with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "r") as f:
    content = f.read()

bad_dupe = """    val shouldProcess by ScannedState.shouldProcess.collectAsState()
    val scannedClothingUris by ScannedState.clothingUris.collectAsState()
    
    LaunchedEffect(shouldProcess) {
        if (shouldProcess && scannedClothingUris.isNotEmpty()) {
            viewModel.setClothingPhotos(scannedClothingUris)
            ScannedState.shouldProcess.value = false
            ScannedState.clothingUris.value = emptyList()
        }
    }
    val shouldProcess by ScannedState.shouldProcess.collectAsState()
    val scannedClothingUris by ScannedState.clothingUris.collectAsState()
    
    LaunchedEffect(shouldProcess) {
        if (shouldProcess && scannedClothingUris.isNotEmpty()) {
            viewModel.setClothingPhotos(scannedClothingUris)
            ScannedState.shouldProcess.value = false
            ScannedState.clothingUris.value = emptyList()
            if (viewModel.userPhotoUri.value != null) {
                onNext()
            }
        }
    }"""

good_dupe = """    val shouldProcess by ScannedState.shouldProcess.collectAsState()
    val scannedClothingUris by ScannedState.clothingUris.collectAsState()
    
    LaunchedEffect(shouldProcess) {
        if (shouldProcess && scannedClothingUris.isNotEmpty()) {
            viewModel.setClothingPhotos(scannedClothingUris)
            ScannedState.shouldProcess.value = false
            ScannedState.clothingUris.value = emptyList()
            if (viewModel.userPhotoUri.value != null) {
                onNext()
            }
        }
    }"""

content = content.replace(bad_dupe, good_dupe)

# Add to TryOnStep2Screen
step2_target = """fun TryOnStep2Screen(viewModel: TryOnViewModel, onGenerate: () -> Unit, onBack: () -> Unit) {
    val clothingPhotoUris by viewModel.clothingPhotoUris.collectAsState()
    val isVerifyingScreenshot by viewModel.isVerifyingScreenshot.collectAsState()
    val screenshotError by viewModel.screenshotError.collectAsState()
    val showCropScreen by viewModel.showCropScreen.collectAsState()
    val context = LocalContext.current"""

step2_new = """fun TryOnStep2Screen(viewModel: TryOnViewModel, onGenerate: () -> Unit, onBack: () -> Unit) {
    val clothingPhotoUris by viewModel.clothingPhotoUris.collectAsState()
    val isVerifyingScreenshot by viewModel.isVerifyingScreenshot.collectAsState()
    val screenshotError by viewModel.screenshotError.collectAsState()
    val showCropScreen by viewModel.showCropScreen.collectAsState()
    val context = LocalContext.current
    
    val shouldProcess by ScannedState.shouldProcess.collectAsState()
    val scannedClothingUris by ScannedState.clothingUris.collectAsState()
    
    LaunchedEffect(shouldProcess) {
        if (shouldProcess && scannedClothingUris.isNotEmpty()) {
            viewModel.setClothingPhotos(scannedClothingUris)
            ScannedState.shouldProcess.value = false
            ScannedState.clothingUris.value = emptyList()
        }
    }"""

content = content.replace(step2_target, step2_new)

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "w") as f:
    f.write(content)
