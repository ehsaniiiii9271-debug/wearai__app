package com.aistudio.fitmirror.qwertx.ui.screens

import android.app.Application
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.util.Base64
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.aistudio.fitmirror.qwertx.data.AppDatabase
import com.aistudio.fitmirror.qwertx.data.GeminiService
import com.aistudio.fitmirror.qwertx.data.SavedTryOn
import com.aistudio.fitmirror.qwertx.data.SavedTryOnRepository
import com.aistudio.fitmirror.qwertx.data.ReferralRepository
import com.aistudio.fitmirror.qwertx.data.ReferralCode
import com.aistudio.fitmirror.qwertx.data.SellerProduct
import com.aistudio.fitmirror.qwertx.data.SellerProductRepository
import com.aistudio.fitmirror.qwertx.data.ImageStorageRepository
import androidx.navigation.NavController
import kotlinx.coroutines.delay
import kotlinx.coroutines.tasks.await
import com.aistudio.fitmirror.qwertx.data.UserRepository
import com.aistudio.fitmirror.qwertx.data.SellerRepository
import com.aistudio.fitmirror.qwertx.data.SellerProfile
import com.aistudio.fitmirror.qwertx.data.UserProfile
import com.aistudio.fitmirror.qwertx.data.repository.PaymentRepository
import com.aistudio.fitmirror.qwertx.data.repository.SubscriptionRepository
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.InputStream

sealed interface TryOnUiState {
    object Idle : TryOnUiState
    data class Processing(val message: String = "AI is sewing the clothing into your photo. This usually takes around 15-20 seconds...") : TryOnUiState
    object Success : TryOnUiState
    data class Error(val message: String) : TryOnUiState
}

sealed interface SaveStatus {
    object Idle : SaveStatus
    object Saving : SaveStatus
    object Success : SaveStatus
    data class Error(val message: String) : SaveStatus


}

sealed interface PaymentUiState {
    object Idle : PaymentUiState
    object CreatingInvoice : PaymentUiState
    data class InvoiceCreated(
        val paymentUrl: String, 
        val invoiceId: String,
        val walletAddress: String = "",
        val amount: Double = 0.0
    ) : PaymentUiState
    object CheckingPayment : PaymentUiState
    object PaymentSuccess : PaymentUiState
    data class Error(val message: String) : PaymentUiState


}

class TryOnViewModel(application: Application) : AndroidViewModel(application) {
    private val geminiService = GeminiService()
    private val userRepository = UserRepository()
    private val sellerRepository = SellerRepository(application)
    private val referralRepository = ReferralRepository()
    private val auth = FirebaseAuth.getInstance()
    private val paymentRepository = PaymentRepository()
    private val subscriptionRepository = SubscriptionRepository()

    private val database = AppDatabase.getDatabase(application)
    private val savedTryOnRepository = SavedTryOnRepository(database.savedTryOnDao())

    val savedTryOns: StateFlow<List<SavedTryOn>> = savedTryOnRepository.allSavedTryOns
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = emptyList()
        )

    private val _uiState = MutableStateFlow<TryOnUiState>(TryOnUiState.Idle)
    val uiState: StateFlow<TryOnUiState> = _uiState

    private val _sellerProfile = MutableStateFlow<SellerProfile?>(null)
    val sellerProfile: StateFlow<SellerProfile?> = _sellerProfile

    private val _saveStatus = MutableStateFlow<SaveStatus>(SaveStatus.Idle)
    val saveStatus: StateFlow<SaveStatus> = _saveStatus

    private val _paymentUiState = MutableStateFlow<PaymentUiState>(PaymentUiState.Idle)
    val paymentUiState: StateFlow<PaymentUiState> = _paymentUiState

    private val _userPhotoUri = MutableStateFlow<Uri?>(null)
    val userPhotoUri: StateFlow<Uri?> = _userPhotoUri

    private val _clothingPhotoUris = MutableStateFlow<List<Uri>>(emptyList())
    val clothingPhotoUris: StateFlow<List<Uri>> = _clothingPhotoUris.asStateFlow()

    private val _isVerifyingScreenshot = MutableStateFlow(false)
    val isVerifyingScreenshot: StateFlow<Boolean> = _isVerifyingScreenshot

    private val _screenshotError = MutableStateFlow<String?>(null)
    val screenshotError: StateFlow<String?> = _screenshotError

    private val _showCropScreen = MutableStateFlow(false)
    val showCropScreen: StateFlow<Boolean> = _showCropScreen

    private val _resultImageBase64 = MutableStateFlow<String?>(null)
    val resultImageBase64: StateFlow<String?> = _resultImageBase64

    private val _freeUsesRemaining = MutableStateFlow(3)
    val freeUsesRemaining: StateFlow<Int> = _freeUsesRemaining

    private val _isSubscribed = MutableStateFlow(false)
    val isSubscribed: StateFlow<Boolean> = _isSubscribed

    private val _instagramPageId = MutableStateFlow<String?>(null)
    val instagramPageId: StateFlow<String?> = _instagramPageId

    private val _darkThemeEnabled = MutableStateFlow(false)
    val darkThemeEnabled: StateFlow<Boolean> = _darkThemeEnabled

    init {
        loadUserProfile()
        val prefs = application.getSharedPreferences("app_prefs", Context.MODE_PRIVATE)
        _darkThemeEnabled.value = prefs.getBoolean("dark_theme", false)
    }

    fun signOut() {
        auth.signOut()
    }

    fun setDarkTheme(enabled: Boolean) {
        _darkThemeEnabled.value = enabled
        val prefs = getApplication<Application>().getSharedPreferences("app_prefs", Context.MODE_PRIVATE)
        prefs.edit().putBoolean("dark_theme", enabled).apply()
    }

    private val _referralCodes = MutableStateFlow<List<ReferralCode>>(emptyList())
    val referralCodes: StateFlow<List<ReferralCode>> = _referralCodes

    private val _referralMessage = MutableStateFlow<String?>(null)
    val referralMessage: StateFlow<String?> = _referralMessage

    fun clearReferralMessage() {
        _referralMessage.value = null

    }

    fun loadGeneratedReferralCodes() {
        val uid = auth.currentUser?.uid ?: return
        viewModelScope.launch {
            _referralCodes.value = referralRepository.getGeneratedCodes(uid)

        }

    }

    
    fun loadSellerProfile() {
        val user = auth.currentUser ?: return
        // 1. Immediately load local profile so UI shows it right away
        _sellerProfile.value = sellerRepository.getLocalSellerProfile(user.uid, user.email ?: "")
        
        // 2. In background, fetch from Firestore and update if successful
        viewModelScope.launch {
            try {
                val profile = sellerRepository.getSellerProfile(user.uid, user.email ?: "")
                _sellerProfile.value = profile
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    fun generateReferralCode() {
        val user = auth.currentUser ?: return
        viewModelScope.launch {
            // Check seller balance first via local cache
            val profile = sellerRepository.getLocalSellerProfile(user.uid, user.email ?: "")
            if (profile.credits <= 0) {
                _referralMessage.value = "Insufficient credits to generate a code."
                return@launch
            }
            
            val result = referralRepository.generateCode(user.uid)
            if (result.isSuccess) {
                val deducted = sellerRepository.deductCredit(user.uid, user.email ?: "")
                if (deducted) {
                    _sellerProfile.value = sellerRepository.getLocalSellerProfile(user.uid, user.email ?: "")
                }
                _referralMessage.value = "Referral code generated: ${result.getOrNull()}"
                loadGeneratedReferralCodes()
            } else {
                _referralMessage.value = result.exceptionOrNull()?.localizedMessage ?: "Failed to generate code."
            }
        }
    }

fun redeemReferralCode(code: String) {
        val uid = auth.currentUser?.uid ?: return
        viewModelScope.launch {
            val result = referralRepository.redeemCode(uid, code)
            if (result.isSuccess) {
                _referralMessage.value = "Referral code applied successfully! Enjoy your pro photo generations."
                val profile = userRepository.getUserProfile(uid)
                if (profile != null) {
                    // Add 5 free uses
                    val updatedProfile = profile.copy(freeUsesRemaining = profile.freeUsesRemaining + 5)
                    userRepository.createUserProfile(updatedProfile)
                    loadUserProfile()
                }
            } else {
                _referralMessage.value = result.exceptionOrNull()?.localizedMessage ?: "Failed to apply code."
            }
        }
    }

    private val sellerProductRepository = SellerProductRepository()
    private val imageStorageRepository = ImageStorageRepository()
    
    private val _sellerProducts = MutableStateFlow<List<SellerProduct>>(emptyList())
    val sellerProducts: StateFlow<List<SellerProduct>> = _sellerProducts
    
    private val _isUploadingProduct = MutableStateFlow(false)
    val isUploadingProduct: StateFlow<Boolean> = _isUploadingProduct
    
    var pendingProductId: String? = null
        private set
    var pendingSellerId: String? = null
        private set
        
    fun setPendingDeepLink(productId: String?, sellerId: String?) {
        pendingProductId = productId
        pendingSellerId = sellerId
    
    }

    fun hasPendingDeepLink() = pendingProductId != null && pendingSellerId != null
    
    fun loadSellerProducts() {
        val uid = auth.currentUser?.uid ?: return
        viewModelScope.launch {
            _sellerProducts.value = sellerProductRepository.getProductsBySeller(uid)
    
        }

    }

    fun uploadNewSellerProduct(uri: Uri, context: Context) {
        val uid = auth.currentUser?.uid ?: return
        viewModelScope.launch {
            _isUploadingProduct.value = true
            val url = imageStorageRepository.uploadSellerProductPhoto(uid, uri)
            if (url != null) {
                val productId = java.util.UUID.randomUUID().toString()
                val product = SellerProduct(
                    productId = productId,
                    sellerId = uid,
                    productImageUrl = url,
                    productName = "New Outfit",
                    productPrice = ""
                )
                sellerProductRepository.addProduct(product)
                loadSellerProducts()
            }

            _isUploadingProduct.value = false
    
        }

    }

    fun handleDeepLink(productId: String?, sellerId: String?, navController: NavController) {
        if (productId == null) return
        val uid = auth.currentUser?.uid ?: return
        viewModelScope.launch {
            val product = sellerProductRepository.getProduct(productId) ?: return@launch
            
            val profile = userRepository.getUserProfile(uid)
            if (profile?.lastPhotoUrl.isNullOrEmpty()) {
                // Needs user photo
                _clothingPhotoUris.value = listOf(Uri.parse(product.productImageUrl))
                navController.navigate("tryon_step1") {
                    popUpTo(0)
                }

            } else {
                // Has photo, go straight to processing
                _userPhotoUri.value = Uri.parse(profile!!.lastPhotoUrl)
                _clothingPhotoUris.value = listOf(Uri.parse(product.productImageUrl))
                
                navController.navigate("processing") {
                    popUpTo(0)
                }

            }

            pendingProductId = null
            pendingSellerId = null

        }

    }

    fun loadUserProfile() {
        viewModelScope.launch {
            
            val uid = auth.currentUser?.uid ?: "test_user_id"
            val profile = userRepository.getUserProfile(uid)
            if (profile != null) {
                _freeUsesRemaining.value = profile.freeUsesRemaining
                _isSubscribed.value = profile.isSubscribed
                _instagramPageId.value = profile.instagramPageId
            } else {
                val newProfile = com.aistudio.fitmirror.qwertx.data.UserProfile(
                    uid = uid,
                    name = auth.currentUser?.displayName ?: "Test User",
                    email = auth.currentUser?.email ?: "test@example.com",
                    phoneNumber = auth.currentUser?.phoneNumber ?: "+15555555555",
                    freeUsesRemaining = 3,
                    isSubscribed = false
                )
                userRepository.createUserProfile(newProfile)
                _freeUsesRemaining.value = 3
                _isSubscribed.value = false
            }
        }
    }

    fun setUserPhoto(uri: Uri?) {
        _userPhotoUri.value = uri
        val uid = auth.currentUser?.uid
        if (uri != null && uid != null) {
            viewModelScope.launch {
                val url = imageStorageRepository.uploadUserPhoto(uid, uri)
                if (url != null) {
                    userRepository.updateLastPhotoUrl(uid, url)

                }

            }

        }

    }

    fun setClothingPhoto(uri: Uri?) {
        if (uri != null) {
            _clothingPhotoUris.value = _clothingPhotoUris.value + uri
    
        }

    }

    fun setClothingPhotos(uris: List<Uri>) {
        _clothingPhotoUris.value = uris

    }

    fun verifyScreenshotAndShowCrop(context: Context, uri: Uri) {
        // Skip verification entirely as requested for testing and free trial.
        clothingPhotoUriToCrop = uri
        _showCropScreen.value = true
    
    }

    fun dismissScreenshotError() {
        _screenshotError.value = null
    
    }

    fun dismissCropScreen() {
        _showCropScreen.value = false
    
    }

    var clothingPhotoUriToCrop: Uri? = null

    fun applyCroppedImage(uri: Uri) {
        _clothingPhotoUris.value = _clothingPhotoUris.value + uri
        _showCropScreen.value = false
        clothingPhotoUriToCrop = null
    
    }

    fun removeClothingItem(uri: Uri) {
        _clothingPhotoUris.value = _clothingPhotoUris.value.filter { it != uri }


    }

    fun generateTryOn(context: Context, onRequiresPaywall: () -> Unit, onNavigateToResult: () -> Unit) {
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

        _uiState.value = TryOnUiState.Processing()

        viewModelScope.launch {
            try {
                val userBase64 = compressAndEncodeImage(context, userUri)
                val clothingBase64List = clothingUris.mapNotNull { compressAndEncodeImage(context, it) }

                if (userBase64 == null || clothingBase64List.isEmpty()) {
                    _uiState.value = TryOnUiState.Error("Error processing input images.")
                    return@launch

                }

                val uid = auth.currentUser?.uid ?: "anonymous"
                
                // Get or upload user photo URL
                var userUrl = _userPhotoUri.value?.toString()
                if (userUrl.isNullOrEmpty() || !userUrl.startsWith("http")) {
                    android.util.Log.d("TRY_ON_VIEW_MODEL", "Uploading user photo to Firebase Storage...")
                    val uploadedUrl = imageStorageRepository.uploadUserPhoto(uid, userUri)
                    if (uploadedUrl != null) {
                        userUrl = uploadedUrl
                        userRepository.updateLastPhotoUrl(uid, uploadedUrl)
                    }
                }
                
                // Get or upload clothing photo URLs
                val clothingUrls = clothingUris.mapIndexed { index, uri ->
                    if (uri.toString().startsWith("http")) {
                        uri.toString()
                    } else {
                        android.util.Log.d("TRY_ON_VIEW_MODEL", "Uploading clothing photo $index to Firebase Storage...")
                        imageStorageRepository.uploadSellerProductPhoto(uid, uri) ?: uri.toString()
                    }
                }
                
                android.util.Log.d("TRY_ON_VIEW_MODEL", "Resolved URLs - userUrl: $userUrl, clothingUrls: $clothingUrls")

                var result: String? = null
                var attempt = 1
                val maxAttempts = 6
                
                while (attempt <= maxAttempts) {
                    try {
                        _uiState.value = TryOnUiState.Processing(
                            if (attempt > 1) {
                                "Warming up model, retrying in 10s... (Attempt $attempt of $maxAttempts)"
                            } else {
                                "AI is sewing the clothing into your photo. This usually takes around 15-20 seconds..."
                            }
                        )
                        
                        result = withContext(Dispatchers.IO) {
                            geminiService.generateTryOn(userBase64, clothingBase64List, userUrl, clothingUrls)
                        }
                        break // Success, exit retry loop!
                    } catch (e: Exception) {
                        val msg = e.message ?: ""
                        if (msg.contains("503") || msg.contains("warm") || msg.contains("sleep") || msg.contains("unavailable")) {
                            if (attempt < maxAttempts) {
                                android.util.Log.d("TRY_ON_VIEW_MODEL", "Space warming up (503). Attempt $attempt of $maxAttempts. Waiting 10s...")
                                delay(10000)
                                attempt++
                            } else {
                                throw Exception("Model failed to warm up after multiple attempts. Please try again.")
                            }
                        } else {
                            throw e // Actual error, fail immediately
                        }
                    }
                }

                if (result != null) {
                    _resultImageBase64.value = applyWatermark(result)
                    
                    val uid = auth.currentUser?.uid
                    if (uid != null) {
                        userRepository.decrementFreeUses(uid)
                        loadUserProfile()
                    } else {
                        _freeUsesRemaining.value = (_freeUsesRemaining.value - 1).coerceAtLeast(0)

                    }

                    _uiState.value = TryOnUiState.Success
                    onNavigateToResult()
                } else {
                    _uiState.value = TryOnUiState.Error("AI failed to generate preview. Try again.")
                }

            } catch (e: Exception) {
                _uiState.value = TryOnUiState.Error(e.localizedMessage ?: "Generation failed.")

            }

        }

    }

    private suspend fun compressAndEncodeImage(context: android.content.Context, uri: android.net.Uri): String? = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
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
                val savedEntity = com.aistudio.fitmirror.qwertx.data.SavedTryOn(base64Image = base64, timestamp = System.currentTimeMillis())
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
            val filename = "wearAi_${System.currentTimeMillis()}.jpg"
            val contentValues = android.content.ContentValues().apply {
                put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, filename)
                put(android.provider.MediaStore.MediaColumns.MIME_TYPE, "image/jpeg")
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
                    put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, android.os.Environment.DIRECTORY_PICTURES + "/wearAi")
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

    fun deleteSavedTryOn(savedTryOn: com.aistudio.fitmirror.qwertx.data.SavedTryOn) {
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
                    // Just submit the claim, wait for admin approval
                    val result = paymentRepository.submitPaymentClaim(planName, planPrice, txHash)
                    if (result.isFailure) {
                        _paymentUiState.value = PaymentUiState.Error("Error: ${result.exceptionOrNull()?.message}")
                        return@launch
                    }
                }
                _paymentUiState.value = PaymentUiState.PaymentSuccess
            } catch (e: Exception) {
                _paymentUiState.value = PaymentUiState.Error("Error: ${e.message}")
            }
        }
    }

    
    fun consumeFreeUse() {
        val uid = auth.currentUser?.uid
        if (uid != null && !_isSubscribed.value && _freeUsesRemaining.value > 0) {
            viewModelScope.launch {
                val profile = userRepository.getUserProfile(uid)
                if (profile != null) {
                    val updatedProfile = profile.copy(
                        freeUsesRemaining = (profile.freeUsesRemaining - 1).coerceAtLeast(0)
                    )
                    userRepository.createUserProfile(updatedProfile)
                    _freeUsesRemaining.value = updatedProfile.freeUsesRemaining
                }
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

    private fun applyWatermark(base64Image: String): String {
        try {
            val context = getApplication<Application>()
            val decodedBytes = Base64.decode(base64Image, Base64.DEFAULT)
            val originalBitmap = BitmapFactory.decodeByteArray(decodedBytes, 0, decodedBytes.size) ?: return base64Image
            
            val watermarkOptions = BitmapFactory.Options().apply {
                inPreferredConfig = Bitmap.Config.ARGB_8888
            }
            val watermark = BitmapFactory.decodeResource(
                context.resources,
                com.aistudio.fitmirror.qwertx.R.drawable.fitmirror_logo,
                watermarkOptions
            ) ?: return base64Image

            val resultBitmap = originalBitmap.copy(Bitmap.Config.ARGB_8888, true)
            val canvas = android.graphics.Canvas(resultBitmap)

            // Scale watermark to be about 22% of the image width
            val targetWidth = (originalBitmap.width * 0.22f).toInt().coerceIn(120, 350)
            val targetHeight = (watermark.height * (targetWidth.toFloat() / watermark.width)).toInt()

            val scaledWatermark = Bitmap.createScaledBitmap(watermark, targetWidth, targetHeight, true)

            // Align to Top-Right corner with 4% padding
            val paddingX = (originalBitmap.width * 0.04f).toInt().coerceAtLeast(16)
            val paddingY = (originalBitmap.height * 0.04f).toInt().coerceAtLeast(16)
            val x = originalBitmap.width - targetWidth - paddingX
            val y = paddingY

            val paint = android.graphics.Paint().apply {
                alpha = 240 // 94% opacity
                isAntiAlias = true
            }

            canvas.drawBitmap(scaledWatermark, x.toFloat(), y.toFloat(), paint)

            val outputStream = ByteArrayOutputStream()
            resultBitmap.compress(Bitmap.CompressFormat.JPEG, 90, outputStream)
            val watermarkedBytes = outputStream.toByteArray()

            if (scaledWatermark != watermark) {
                scaledWatermark.recycle()
            }
            watermark.recycle()
            originalBitmap.recycle()
            resultBitmap.recycle()

            return Base64.encodeToString(watermarkedBytes, Base64.NO_WRAP)
        } catch (e: Exception) {
            e.printStackTrace()
            return base64Image
        }
    }
}
