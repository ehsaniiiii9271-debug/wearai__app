import re

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "r") as f:
    content = f.read()

# Replace _clothingPhotoUri with _clothingPhotoUris
content = content.replace("private val _clothingPhotoUri = MutableStateFlow<Uri?>(null)", "private val _clothingPhotoUris = MutableStateFlow<List<Uri>>(emptyList())")
content = content.replace("val clothingPhotoUri: StateFlow<Uri?> = _clothingPhotoUri", "val clothingPhotoUris: StateFlow<List<Uri>> = _clothingPhotoUris")

# Change setClothingPhoto to add to list
content = content.replace("fun setClothingPhoto(uri: Uri) {", "fun setClothingPhoto(uri: Uri) {\n        _clothingPhotoUris.value = _clothingPhotoUris.value + uri\n    }\n    fun setClothingPhotos(uris: List<Uri>) {")

content = content.replace("_clothingPhotoUri.value = uri", "_clothingPhotoUris.value = listOf(uri)")
content = content.replace("_clothingPhotoUri.value = Uri.parse(product.productImageUrl)", "_clothingPhotoUris.value = listOf(Uri.parse(product.productImageUrl))")
content = content.replace("_clothingPhotoUri.value = null", "_clothingPhotoUris.value = emptyList()")

# Fix generateTryOn method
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
                val clothingBase64List = clothingUris.map { compressAndEncodeImage(context, it) }

                val result = withContext(Dispatchers.IO) {
                    geminiService.generateTryOn(userBase64, clothingBase64List)
                }"""
content = content.replace(gen_old, gen_new)

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "w") as f:
    f.write(content)
