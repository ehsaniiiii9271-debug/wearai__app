import re

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "r") as f:
    content = f.read()

# Fix scannedClothingUri -> scannedClothingUris
scanned_old = """    val scannedClothingUri by ScannedState.clothingUri.collectAsState()
    
    LaunchedEffect(shouldProcess) {
        if (shouldProcess && scannedClothingUri != null) {
            viewModel.setClothingPhoto(scannedClothingUri!!)
            ScannedState.shouldProcess.value = false
            ScannedState.clothingUri.value = null
            onNext()
        }
    }"""
scanned_new = """    val scannedClothingUris by ScannedState.clothingUris.collectAsState()
    
    LaunchedEffect(shouldProcess) {
        if (shouldProcess && scannedClothingUris.isNotEmpty()) {
            viewModel.setClothingPhotos(scannedClothingUris)
            ScannedState.shouldProcess.value = false
            ScannedState.clothingUris.value = emptyList()
            onNext()
        }
    }"""
content = content.replace(scanned_old, scanned_new)

# Fix clothing photo uri display
display_old = """    val clothingPhotoUri by viewModel.clothingPhotoUri.collectAsState()"""
display_new = """    val clothingPhotoUris by viewModel.clothingPhotoUris.collectAsState()"""
content = content.replace(display_old, display_new)

display2_old = """                } else if (clothingPhotoUri != null) {
                    ImagePreview(uri = clothingPhotoUri!!)"""
display2_new = """                } else if (clothingPhotoUris.isNotEmpty()) {
                    ImagePreview(uri = clothingPhotoUris.first()) // Just show the first one for preview"""
content = content.replace(display2_old, display2_new)

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "w") as f:
    f.write(content)
