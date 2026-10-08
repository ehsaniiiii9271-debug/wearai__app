const fs = require('fs');
const file = '/app/applet/app/src/main/java/com/example/ui/screens/TryOnViewModel.kt';
let code = fs.readFileSync(file, 'utf8');

code = code.replace('    private val _clothingPhotoUri = MutableStateFlow<Uri?>(null)\n    val clothingPhotoUri: StateFlow<Uri?> = _clothingPhotoUri',
`    private val _clothingPhotoUri = MutableStateFlow<Uri?>(null)
    val clothingPhotoUri: StateFlow<Uri?> = _clothingPhotoUri

    private val _isVerifyingScreenshot = MutableStateFlow(false)
    val isVerifyingScreenshot: StateFlow<Boolean> = _isVerifyingScreenshot

    private val _screenshotError = MutableStateFlow<String?>(null)
    val screenshotError: StateFlow<String?> = _screenshotError

    private val _showCropScreen = MutableStateFlow(false)
    val showCropScreen: StateFlow<Boolean> = _showCropScreen`);

code = code.replace('    fun setClothingPhoto(uri: Uri?) {\n        _clothingPhotoUri.value = uri\n    }',
`    fun setClothingPhoto(uri: Uri?) {
        _clothingPhotoUri.value = uri
    }

    fun verifyScreenshotAndShowCrop(context: Context, uri: Uri) {
        viewModelScope.launch {
            _isVerifyingScreenshot.value = true
            _screenshotError.value = null
            try {
                val base64 = compressAndEncodeImage(context, uri)
                if (base64 == null) {
                    _screenshotError.value = "Failed to process image."
                    _isVerifyingScreenshot.value = false
                    return@launch
                }
                val result = geminiService.verifyInstagramScreenshot(base64)
                if (result.isSuccess) {
                    _clothingPhotoUri.value = uri
                    _showCropScreen.value = true
                } else {
                    _screenshotError.value = result.exceptionOrNull()?.message ?: "Invalid screenshot."
                    _clothingPhotoUri.value = null
                }
            } catch (e: Exception) {
                _screenshotError.value = e.localizedMessage
                _clothingPhotoUri.value = null
            } finally {
                _isVerifyingScreenshot.value = false
            }
        }
    }
    
    fun dismissScreenshotError() {
        _screenshotError.value = null
    }
    
    fun dismissCropScreen() {
        _showCropScreen.value = false
    }
    
    fun applyCroppedImage(uri: Uri) {
        _clothingPhotoUri.value = uri
        _showCropScreen.value = false
    }
`);
fs.writeFileSync(file, code);
