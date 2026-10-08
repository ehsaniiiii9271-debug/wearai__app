import re

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "r") as f:
    content = f.read()

gen_old = """    fun generateTryOn(context: Context, onRequiresPaywall: () -> Unit, onNavigateToResult: () -> Unit) {
        val userUri = _userPhotoUri.value
        val clothingUri = _clothingPhotoUri.value

        if (userUri == null || clothingUri == null) {
            _uiState.value = TryOnUiState.Error("Please upload both photos.")
            return
        }

        if (_freeUsesRemaining.value <= 0 && !_isSubscribed.value) {
            onRequiresPaywall()
            return
        }

        _uiState.value = TryOnUiState.Processing

        viewModelScope.launch {
            try {
                val userBase64 = compressAndEncodeImage(context, userUri)
                val clothingBase64 = compressAndEncodeImage(context, clothingUri)

                if (userBase64 == null || clothingBase64 == null) {
                    _uiState.value = TryOnUiState.Error("Error processing input images.")
                    return@launch
                }

                val result = withContext(Dispatchers.IO) {
                    geminiService.generateTryOn(userBase64, clothingBase64)
                }"""

gen_new = """    fun generateTryOn(context: Context, onRequiresPaywall: () -> Unit, onNavigateToResult: () -> Unit) {
        val userUri = _userPhotoUri.value
        val clothingUris = _clothingPhotoUris.value

        if (userUri == null || clothingUris.isEmpty()) {
            _uiState.value = TryOnUiState.Error("Please upload user photo and select clothing items.")
            return
        }

        if (_freeUsesRemaining.value <= 0 && !_isSubscribed.value) {
            onRequiresPaywall()
            return
        }

        _uiState.value = TryOnUiState.Processing

        viewModelScope.launch {
            try {
                val userBase64 = compressAndEncodeImage(context, userUri)
                val clothingBase64List = clothingUris.mapNotNull { compressAndEncodeImage(context, it) }

                if (userBase64 == null || clothingBase64List.isEmpty()) {
                    _uiState.value = TryOnUiState.Error("Error processing input images.")
                    return@launch
                }

                val result = withContext(Dispatchers.IO) {
                    geminiService.generateTryOn(userBase64, clothingBase64List)
                }"""

if gen_old in content:
    content = content.replace(gen_old, gen_new)
else:
    print("gen_old not found!")

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "w") as f:
    f.write(content)
