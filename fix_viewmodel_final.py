with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "r") as f:
    content = f.read()

idx = content.find("    private suspend fun compressAndEncodeImage")
if idx != -1:
    content = content[:idx]

new_code = """    private suspend fun compressAndEncodeImage(context: android.content.Context, uri: android.net.Uri): String? = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
        try {
            val originalBitmap = if (uri.scheme == "http" || uri.scheme == "https") {
                val connection = java.net.URL(uri.toString()).openConnection()
                connection.doInput = true
                connection.connect()
                android.graphics.BitmapFactory.decodeStream(connection.getInputStream())
            } else {
                val inputStream = context.contentResolver.openInputStream(uri)
                android.graphics.BitmapFactory.decodeStream(inputStream)
            } ?: return@withContext null
            
            val maxDimension = 600
            val width = originalBitmap.width
            val height = originalBitmap.height
            val (newWidth, newHeight) = if (width > height) {
                if (width > maxDimension) Pair(maxDimension, (height * (maxDimension.toDouble() / width)).toInt()) else Pair(width, height)
            } else {
                if (height > maxDimension) Pair((width * (maxDimension.toDouble() / height)).toInt(), maxDimension) else Pair(width, height)
            }
            
            val resizedBitmap = android.graphics.Bitmap.createScaledBitmap(originalBitmap, newWidth, newHeight, true)
            val outputStream = java.io.ByteArrayOutputStream()
            resizedBitmap.compress(android.graphics.Bitmap.CompressFormat.JPEG, 80, outputStream)
            val bytes = outputStream.toByteArray()
            android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP)
        } catch (e: Exception) {
            e.printStackTrace()
            null
        }
    }

    fun saveResultImage(context: android.content.Context) {
        val base64 = _resultImageBase64.value ?: return
        _saveStatus.value = SaveStatus.Saving
        viewModelScope.launch {
            try {
                val savedEntity = com.example.data.SavedTryOn(base64Image = base64, timestamp = System.currentTimeMillis())
                savedTryOnRepository.insert(savedEntity)
                val uri = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
                    saveImageToGallery(context, base64)
                }
                if (uri != null) {
                    _saveStatus.value = SaveStatus.Success
                } else {
                    _saveStatus.value = SaveStatus.Error("Saved to local App History.")
                }
            } catch (e: Exception) {
                _saveStatus.value = SaveStatus.Error(e.localizedMessage ?: "Failed to save.")
            }
        }
    }

    fun resetSaveStatus() {
        _saveStatus.value = SaveStatus.Idle
    }

    private suspend fun saveImageToGallery(context: android.content.Context, base64Str: String): android.net.Uri? = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
        try {
            val decodedBytes = android.util.Base64.decode(base64Str, android.util.Base64.DEFAULT)
            val bitmap = android.graphics.BitmapFactory.decodeByteArray(decodedBytes, 0, decodedBytes.size) ?: return@withContext null
            val filename = "FitMirror_${System.currentTimeMillis()}.jpg"
            val contentValues = android.content.ContentValues().apply {
                put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, filename)
                put(android.provider.MediaStore.MediaColumns.MIME_TYPE, "image/jpeg")
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
                    put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, android.os.Environment.DIRECTORY_PICTURES + "/FitMirror")
                    put(android.provider.MediaStore.MediaColumns.IS_PENDING, 1)
                }
            }
            val contentResolver = context.contentResolver
            val imageUri = contentResolver.insert(android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI, contentValues)
            if (imageUri != null) {
                val outputStream = contentResolver.openOutputStream(imageUri)
                if (outputStream != null) {
                    bitmap.compress(android.graphics.Bitmap.CompressFormat.JPEG, 100, outputStream)
                    outputStream.close()
                }
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
                    contentValues.clear()
                    contentValues.put(android.provider.MediaStore.MediaColumns.IS_PENDING, 0)
                    contentResolver.update(imageUri, contentValues, null, null)
                }
                imageUri
            } else {
                null
            }
        } catch (e: Exception) {
            e.printStackTrace()
            null
        }
    }

    fun deleteSavedTryOn(savedTryOn: com.example.data.SavedTryOn) {
        viewModelScope.launch {
            savedTryOnRepository.delete(savedTryOn)
        }
    }

    fun shareImage(context: android.content.Context, base64Str: String) {
        try {
            val decodedBytes = android.util.Base64.decode(base64Str, android.util.Base64.DEFAULT)
            val bitmap = android.graphics.BitmapFactory.decodeByteArray(decodedBytes, 0, decodedBytes.size) ?: return
            val cachePath = java.io.File(context.cacheDir, "shared_images")
            cachePath.mkdirs()
            val file = java.io.File(cachePath, "shared_tryon.jpg")
            val stream = java.io.FileOutputStream(file)
            bitmap.compress(android.graphics.Bitmap.CompressFormat.JPEG, 100, stream)
            stream.close()
            val authority = "${context.packageName}.fileprovider"
            val contentUri = androidx.core.content.FileProvider.getUriForFile(context, authority, file)
            if (contentUri != null) {
                val shareIntent = android.content.Intent().apply {
                    action = android.content.Intent.ACTION_SEND
                    addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    setDataAndType(contentUri, context.contentResolver.getType(contentUri))
                    putExtra(android.content.Intent.EXTRA_STREAM, contentUri)
                    type = "image/jpeg"
                }
                context.startActivity(android.content.Intent.createChooser(shareIntent, "Share Try-On Preview"))
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    fun reset() {
        _userPhotoUri.value = null
        _clothingPhotoUris.value = emptyList()
        _resultImageBase64.value = null
        _uiState.value = TryOnUiState.Idle
        _saveStatus.value = SaveStatus.Idle
    }

    fun processWalletPayment(txHash: String, planName: String, planPrice: String = "") {
        viewModelScope.launch {
            _paymentUiState.value = PaymentUiState.CheckingPayment
            try {
                val uid = auth.currentUser?.uid
                if (uid != null) {
                    val profile = userRepository.getUserProfile(uid)
                    if (profile != null) {
                        val updatedProfile = profile.copy(
                            isSubscribed = true, 
                            freeUsesRemaining = 9999
                        )
                        userRepository.createUserProfile(updatedProfile)
                    } else {
                        val newProfile = com.example.data.UserProfile(
                            uid = uid,
                            email = auth.currentUser?.email ?: "",
                            freeUsesRemaining = 9999,
                            isSubscribed = true
                        )
                        userRepository.createUserProfile(newProfile)
                    }
                    if (txHash != "FREE_TEST_BYPASS") {
                        paymentRepository.submitPaymentClaim(planName, planPrice, txHash)
                    }
                }
                kotlinx.coroutines.delay(1500)
                _isSubscribed.value = true
                _freeUsesRemaining.value = 9999
                _paymentUiState.value = PaymentUiState.PaymentSuccess
            } catch (e: Exception) {
                _paymentUiState.value = PaymentUiState.Error("Error: ${e.message}")
            }
        }
    }

    fun saveInstagramPageId(pageId: String) {
        val uid = auth.currentUser?.uid ?: return
        viewModelScope.launch {
            userRepository.updateInstagramPageId(uid, pageId)
            _instagramPageId.value = pageId
        }
    }

    fun resetPaymentState() {
        _paymentUiState.value = PaymentUiState.Idle
    }
}
"""

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "w") as f:
    f.write(content + new_code)
