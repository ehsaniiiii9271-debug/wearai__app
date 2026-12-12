package com.aistudio.fitmirror.qwertx.ui.screens

import com.aistudio.fitmirror.qwertx.R
import com.aistudio.fitmirror.qwertx.FreeTrialPolicy
import com.aistudio.fitmirror.qwertx.data.AdminHelper
import android.app.Application
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.net.Uri
import android.util.Base64
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.navigation.NavController
import com.aistudio.fitmirror.qwertx.data.AppConfig
import com.aistudio.fitmirror.qwertx.data.AppDatabase
import com.aistudio.fitmirror.qwertx.data.DeepLinkRedeemHelper
import com.aistudio.fitmirror.qwertx.data.GeminiService
import com.aistudio.fitmirror.qwertx.data.ImageStorageRepository
import com.aistudio.fitmirror.qwertx.data.ReferralCode
import com.aistudio.fitmirror.qwertx.data.ReferralRepository
import com.aistudio.fitmirror.qwertx.data.SavedTryOn
import com.aistudio.fitmirror.qwertx.data.SavedTryOnRepository
import com.aistudio.fitmirror.qwertx.data.SellerProduct
import com.aistudio.fitmirror.qwertx.data.SellerProductRepository
import com.aistudio.fitmirror.qwertx.data.SellerProfile
import com.aistudio.fitmirror.qwertx.data.SellerProvisioning
import com.aistudio.fitmirror.qwertx.data.SellerRepository
import com.aistudio.fitmirror.qwertx.data.UserProfile
import com.aistudio.fitmirror.qwertx.data.UserRepository
import com.aistudio.fitmirror.qwertx.data.repository.PaymentRepository
import com.aistudio.fitmirror.qwertx.data.repository.SubscriptionRepository
import com.google.firebase.auth.FirebaseAuth
import com.aistudio.fitmirror.qwertx.data.api.RetrofitClient
import com.aistudio.fitmirror.qwertx.data.api.AdminCreditsRequest
import com.aistudio.fitmirror.qwertx.data.api.SellerFollowRequest
import com.aistudio.fitmirror.qwertx.data.api.SellerSocialRequest
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.SetOptions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.FileOutputStream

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
    data class InvoiceCreated(val paymentUrl: String, val invoiceId: String, val walletAddress: String = "", val amount: Double = 0.0) : PaymentUiState
    object CheckingPayment : PaymentUiState
    object PaymentSuccess : PaymentUiState
    data class Error(val message: String) : PaymentUiState
}

data class PendingPackPurchase(val packId: String, val amount: String)

class TryOnViewModel(application: Application) : AndroidViewModel(application) {
    private val geminiService = GeminiService()
    private val userRepository by lazy { UserRepository() }
    private val sellerRepository by lazy { SellerRepository(application) }
    private val referralRepository by lazy { ReferralRepository() }
    private val auth by lazy { FirebaseAuth.getInstance() }
    private val paymentRepository by lazy { PaymentRepository() }
    private val subscriptionRepository by lazy { SubscriptionRepository() }
    private val prefs = application.getSharedPreferences("app_prefs", Context.MODE_PRIVATE)
    private val database by lazy { AppDatabase.getDatabase(application) }
    private val savedTryOnRepository by lazy { SavedTryOnRepository(database.savedTryOnDao()) }

    val savedTryOns: StateFlow<List<SavedTryOn>> by lazy {
        savedTryOnRepository.allSavedTryOns
            .stateIn(scope = viewModelScope, started = SharingStarted.WhileSubscribed(5000), initialValue = emptyList())
    }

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

    // Dark is the product look; light is the opt-out. See the prefs default below.
    private val _darkThemeEnabled = MutableStateFlow(true)
    val darkThemeEnabled: StateFlow<Boolean> = _darkThemeEnabled

    var sellerPageIdForWatermark: String? = null

    // ✅ تست رایگان فروشنده (۳ بار)
    private val _sellerFreeTestRemaining = MutableStateFlow(prefs.getInt("seller_free_test_remaining", 3))
    val sellerFreeTestRemaining: Int get() = _sellerFreeTestRemaining.value

    var isSellerTestMode = false
        private set

    var pendingBusinessFreeTrialAfterLogin = false
        private set

    private var pendingPackPurchaseAfterLogin: PendingPackPurchase? = null
    private var pendingAdminAddCreditsPackId: String? = null

    fun preparePackPurchaseAfterLogin(packId: String, amount: String) {
        pendingPackPurchaseAfterLogin = PendingPackPurchase(packId, amount)
    }

    fun consumePendingPackPurchaseAfterLogin(): PendingPackPurchase? {
        val pendingPurchase = pendingPackPurchaseAfterLogin
        pendingPackPurchaseAfterLogin = null
        return pendingPurchase
    }

    fun prepareAdminAddCreditsAfterLogin(packId: String) {
        pendingAdminAddCreditsPackId = packId
    }

    fun consumePendingAdminAddCreditsAfterLogin(): String? {
        val packId = pendingAdminAddCreditsPackId
        pendingAdminAddCreditsPackId = null
        return packId
    }

    fun prepareBusinessFreeTrialAfterLogin() {
        pendingBusinessFreeTrialAfterLogin = true
    }

    fun clearPendingBusinessFreeTrialAfterLogin() {
        pendingBusinessFreeTrialAfterLogin = false
    }

    // ✅ تست رایگان = کل اپ باز می‌شود (خریدار + فروشنده)
    fun startSellerFreeTest() {
        isSellerTestMode = true
        isSellerPreview = true
        pendingBusinessFreeTrialAfterLogin = false
    }

    // ✅ پایان تست رایگان: بعد از خرید پکیج، حالت تست کاملاً خاموش می‌شود
    // تا "دریافت کد" مثل حالت عادی فعال شود.
    fun endSellerFreeTest() {
        isSellerTestMode = false
        isSellerPreview = false
        pendingBusinessFreeTrialAfterLogin = false
    }

    fun consumeSellerFreeTest() {
        val remaining = (_sellerFreeTestRemaining.value - 1).coerceAtLeast(0)
        _sellerFreeTestRemaining.value = remaining
        prefs.edit().putInt("seller_free_test_remaining", remaining).apply()
        if (remaining <= 0) isSellerTestMode = false
    }

    // ✅ پیش‌نمایش فروشنده: فروشنده قسمت خریدار را می‌بیند
    var isSellerPreview = false
        private set

    fun enableSellerPreview() { isSellerPreview = true }

    init {
        try {
            com.google.firebase.FirebaseApp.getInstance()
            loadUserProfile()
        } catch (e: Exception) {
            android.util.Log.w("TryOnViewModel", "Firebase not initialized, skipping user profile load")
        }
        _darkThemeEnabled.value = prefs.getBoolean("dark_theme", true)
    }

    fun signOut() { auth.signOut() }

    fun setDarkTheme(enabled: Boolean) {
        _darkThemeEnabled.value = enabled
        prefs.edit().putBoolean("dark_theme", enabled).apply()
    }

    private val _referralCodes = MutableStateFlow<List<ReferralCode>>(emptyList())
    val referralCodes: StateFlow<List<ReferralCode>> = _referralCodes

    private val _referralMessage = MutableStateFlow<String?>(null)
    val referralMessage: StateFlow<String?> = _referralMessage

    private val _isGeneratingReferralCodes = MutableStateFlow(false)
    val isGeneratingReferralCodes: StateFlow<Boolean> = _isGeneratingReferralCodes

    fun clearReferralMessage() { _referralMessage.value = null }

    fun loadGeneratedReferralCodes() {
        val uid = auth.currentUser?.uid ?: return
        viewModelScope.launch {
            try {
                // ✅ استفاده از متد صحیح: getGeneratedCodes
                _referralCodes.value = referralRepository.getGeneratedCodes(uid)
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    fun loadSellerProfile() {
        val user = auth.currentUser ?: return
        _sellerProfile.value = sellerRepository.getLocalSellerProfile(user.uid, user.email ?: "")
        // Paint the admin UI from last time, then correct it from the server.
        AdminHelper.primeFromCache(prefs.getBoolean("is_admin", false))
        viewModelScope.launch {
            refreshAdminFlag()
            try {
                val profile = sellerRepository.getSellerProfile(user.uid, user.email ?: "")
                _sellerProfile.value = profile

                // A seller only gets a pk_live_ key when they complete a checkout,
                // so anyone topped up another way (admin grants, a manual credit
                // adjustment, or an account older than this feature) would see an
                // empty link card forever. Mint the key on first sight instead;
                // ensurePublicKey is a no-op once one exists, so this cannot
                // rotate a link the seller has already shared.
                if (profile.publicKey.isBlank()) {
                    val key = SellerProvisioning.ensurePublicKey(user.uid)
                    if (!key.isNullOrBlank()) {
                        sellerRepository.cacheSellerPublicKey(user.uid, key)
                        _sellerProfile.value = profile.copy(publicKey = key)
                    }
                }
            } catch (e: Exception) { e.printStackTrace() }
        }
    }

    /**
     * Admin-only test top-up.
     *
     * This used to run a Firestore transaction that raised  from the
     * client, which meant anyone could patch the app and mint credits. Firestore
     * rules now refuse that, so the call goes through the admin endpoint, which
     * checks the uid against its own allowlist.
     */
    fun adminAddCreditsForTesting(packId: String, onComplete: (Boolean) -> Unit) {
        val user = FirebaseAuth.getInstance().currentUser
        if (user == null) { onComplete(false); return }
        viewModelScope.launch {
            val ok = try {
                val token = user.getIdToken(false).await().token
                if (token.isNullOrBlank()) {
                    false
                } else {
                    val response = RetrofitClient.paymentApi.adminAddTestCredits(
                        "Bearer $token",
                        AdminCreditsRequest(pack_id = packId)
                    )
                    if (response.isSuccessful && response.body()?.success == true) {
                        // The endpoint answers with the balance it just wrote. Use it
                        // instead of re-reading Firestore, which can hand back a cached
                        // document and leave the dashboard showing the old number.
                        val credited = response.body()?.credits
                        if (credited != null && _sellerProfile.value != null) {
                            // Trust the number the transaction wrote. Calling
                            // loadSellerProfile() here would re-read Firestore and
                            // could paint an older value over it.
                            _sellerProfile.value = _sellerProfile.value?.copy(credits = credited)
                            prefs.edit().putInt("credits_${user.uid}", credited).apply()
                        } else {
                            // No profile on screen yet, or no balance in the reply:
                            // fall back to the read.
                            loadSellerProfile()
                        }
                        true
                    } else {
                        _referralMessage.value = response.body()?.error ?: "Could not add test credits."
                        false
                    }
                }
            } catch (e: Exception) {
                _referralMessage.value = e.localizedMessage ?: "Could not add test credits."
                false
            }
            onComplete(ok)
        }
    }

    // The server creates the batch and deducts credits atomically.
    fun generateReferralCodes() {
        val user = auth.currentUser ?: return
        if (_isGeneratingReferralCodes.value) return
        _isGeneratingReferralCodes.value = true
        viewModelScope.launch {
            try {
                val profile = sellerRepository.getSellerProfile(user.uid, user.email ?: "")
                if (profile.credits <= 0) {
                    _referralMessage.value = getApplication<Application>().getString(R.string.no_credits_message)
                    return@launch
                }
                val countToGenerate = minOf(profile.credits, 100)
                val result = referralRepository.generateCodes(user.uid, countToGenerate)
                if (result.isSuccess) {
                    val batch = result.getOrNull()
                    val codes = batch?.codes.orEmpty()
                    // Trust the balance the server wrote in the same transaction.
                    // Re-reading right after the deduction could return a cached
                    // document and leave the counter showing the old number.
                    batch?.credits?.let { remaining ->
                        _sellerProfile.value = _sellerProfile.value?.copy(credits = remaining)
                        prefs.edit().putInt("credits_${user.uid}", remaining).apply()
                    }
                    _referralMessage.value = getApplication<Application>().getString(
                        R.string.referral_codes_batch_generated,
                        codes.size
                    )
                    loadGeneratedReferralCodes()
                } else {
                    _referralMessage.value = result.exceptionOrNull()?.localizedMessage ?: "Could not generate code. Check your connection and try again."
                }
            } catch (e: Exception) {
                _referralMessage.value = "Could not generate code. Check your connection and try again."
            } finally {
                _isGeneratingReferralCodes.value = false
            }
        }
    }

    /**
     * Asks the server whether this account is an admin.
     *
     * The answer lives in `admins/{uid}` and is not something the client can
     * decide for itself. Cached in prefs so the UI does not flicker on the next
     * launch; the cache is corrected on every load.
     */
    private suspend fun refreshAdminFlag() {
        val user = auth.currentUser ?: return
        try {
            val token = user.getIdToken(false).await().token ?: return
            val response = RetrofitClient.paymentApi.whoAmI("Bearer $token")
            val body = response.body()
            if (response.isSuccessful && body?.isAdmin != null) {
                AdminHelper.setAdmin(body.isAdmin)
                prefs.edit().putBoolean("is_admin", body.isAdmin).apply()
                android.util.Log.d("ADMIN_CHECK", "whoami: isAdmin=${body.isAdmin}")
            } else {
                android.util.Log.w("ADMIN_CHECK", "whoami HTTP ${response.code()}")
            }
        } catch (e: Exception) {
            // Keep the cached answer; a network blip must not demote an admin.
            android.util.Log.w("TryOnViewModel", "whoami failed: ${e.message}")
        }
    }

    private fun getOrCreateGuestUserId(context: Context): String {
        val guestPrefs = context.getSharedPreferences("app_prefs", Context.MODE_PRIVATE)
        val now = System.currentTimeMillis()
        val ttlMs = 24L * 60L * 60L * 1000L
        val currentGuestId = guestPrefs.getString("guest_user_id", null)
        val expiresAt = guestPrefs.getLong("guest_user_id_expires_at", 0L)

        return if (!currentGuestId.isNullOrBlank() && now < expiresAt) {
            currentGuestId
        } else {
            val newGuestId = "guest_${java.util.UUID.randomUUID()}"
            guestPrefs.edit()
                .putString("guest_user_id", newGuestId)
                .putLong("guest_user_id_expires_at", now + ttlMs)
                .apply()
            newGuestId
        }
    }

    fun redeemReferralCode(code: String, forcedUserId: String? = null) {
        val effectiveUid = forcedUserId ?: auth.currentUser?.uid ?: getOrCreateGuestUserId(getApplication())
        val cleanCode = code.trim().uppercase()
        if (cleanCode.isBlank()) { _referralMessage.value = "Enter code"; return }

        if (AppConfig.IS_TEST_MODE) {
            prefs.edit().putBoolean("has_used_referral_code", true).commit()
            _referralMessage.value = "Referral code applied successfully! Enjoy your pro photo generations."
            viewModelScope.launch {
                val profile = userRepository.getUserProfile(effectiveUid)
                if (profile != null) {
                    userRepository.createUserProfile(profile.copy(freeUsesRemaining = profile.freeUsesRemaining + 999))
                    loadUserProfile()
                }
            }
            return
        }

        viewModelScope.launch {
            val result = referralRepository.redeemCode(effectiveUid, cleanCode)
            if (result.isSuccess) {
                prefs.edit().putBoolean("has_used_referral_code", true).commit()
                _referralMessage.value = "Referral code applied successfully! Enjoy your pro photo generations."
                val profile = userRepository.getUserProfile(effectiveUid)
                if (profile != null) {
                    userRepository.createUserProfile(profile.copy(freeUsesRemaining = profile.freeUsesRemaining + 5))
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

    fun setPendingDeepLink(productId: String?, sellerId: String?) { pendingProductId = productId; pendingSellerId = sellerId }
    fun hasPendingDeepLink() = pendingProductId != null && pendingSellerId != null
    fun clearPendingDeepLink() { pendingProductId = null; pendingSellerId = null }

    fun loadSellerProducts() {
        val uid = auth.currentUser?.uid ?: return
        viewModelScope.launch {
            // ✅ استفاده از متد صحیح: getProductsBySeller
            _sellerProducts.value = sellerProductRepository.getProductsBySeller(uid)
        }
    }

    fun uploadNewSellerProduct(uri: Uri, context: Context) {
        val uid = auth.currentUser?.uid ?: return
        viewModelScope.launch {
            _isUploadingProduct.value = true
            val url = imageStorageRepository.uploadSellerProductPhoto(uid, uri)
            if (url != null) {
                val product = SellerProduct(productId = java.util.UUID.randomUUID().toString(), sellerId = uid, productImageUrl = url, productName = "New Outfit", productPrice = "")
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
            try {
                val sellerProf = sellerRepository.getSellerProfile(product.sellerId, "")
                // ✅ اصلاح الویس اپراتور
                sellerPageIdForWatermark = if (sellerProf.instagramPageId.isNotEmpty()) sellerProf.instagramPageId else sellerProf.socialHandle
            } catch (_: Exception) { sellerPageIdForWatermark = null }
            val profile = userRepository.getUserProfile(uid)
            if (profile?.lastPhotoUrl.isNullOrEmpty()) {
                _clothingPhotoUris.value = listOf(Uri.parse(product.productImageUrl))
                navController.navigate("tryon_step1") { popUpTo(0) }
            } else {
                _userPhotoUri.value = Uri.parse(profile!!.lastPhotoUrl)
                _clothingPhotoUris.value = listOf(Uri.parse(product.productImageUrl))
                navController.navigate("processing") { popUpTo(0) }
            }
            pendingProductId = null; pendingSellerId = null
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
                val newProfile = UserProfile(uid = uid, name = auth.currentUser?.displayName ?: "Test User", email = auth.currentUser?.email ?: "test@example.com", phoneNumber = auth.currentUser?.phoneNumber ?: "+15555555555", freeUsesRemaining = 3, isSubscribed = false)
                userRepository.createUserProfile(newProfile)
                _freeUsesRemaining.value = 3
                _isSubscribed.value = false
            }
        }
    }

    fun reset() {
        _userPhotoUri.value = null
        _clothingPhotoUris.value = emptyList()
        _uiState.value = TryOnUiState.Idle
        _resultImageBase64.value = null
        _saveStatus.value = SaveStatus.Idle
    }

    fun setUserPhotoUri(uri: Uri?) { _userPhotoUri.value = uri }
    fun addClothingPhoto(uri: Uri) { if (_clothingPhotoUris.value.size < 5) _clothingPhotoUris.value = _clothingPhotoUris.value + uri }
    fun removeClothingPhoto(uri: Uri) { _clothingPhotoUris.value = _clothingPhotoUris.value - uri }

    fun generateTryOn(context: Context, onRequiresPaywall: () -> Unit, onNavigateToResult: () -> Unit) {
        val fullBody = _userPhotoUri.value ?: return
        // Preview mode is a walkthrough: it collects the photo, the clothing and
        // the measurements, then stops. Sending that to the API would bill a
        // render for someone who has not bought a package yet.
        if (isSellerTestMode) {
            _uiState.value = TryOnUiState.Idle
            onRequiresPaywall()
            return
        }
        viewModelScope.launch {
            _uiState.value = TryOnUiState.Processing()
            try {
                val isBusinessFreeTrial = isSellerTestMode && _sellerFreeTestRemaining.value > 0
                if (isBusinessFreeTrial && _clothingPhotoUris.value.size > FreeTrialPolicy.maxClothingPhotosForFreeTrial()) {
                    _uiState.value = TryOnUiState.Idle
                    onRequiresPaywall()
                    return@launch
                }
                if (!AppConfig.IS_TEST_MODE) {
                    val sellerTest = isBusinessFreeTrial
                    val testUsedUp = _sellerFreeTestRemaining.value <= 0
                    if (!sellerTest && !_isSubscribed.value) {
                        if (testUsedUp || _freeUsesRemaining.value <= 0) {
                            _uiState.value = TryOnUiState.Idle
                            onRequiresPaywall()
                            return@launch
                        }
                    }
                }
                val fullBodyBase64 = uriToBase64(context, fullBody)
                val clothingBase64 = _clothingPhotoUris.value.map { uriToBase64(context, it) }
                val result = geminiService.generateTryOn(fullBodyBase64, clothingBase64)
                if (result != null) {
                    if (isSellerTestMode && _sellerFreeTestRemaining.value > 0) {
                        consumeSellerFreeTest()
                    }
                    // /api/tryon now checks the allowance before calling AvalAI and
                    // deducts the credit server-side only after the image exists.
                    // This client must NOT write freeUsesRemaining any more, or
                    // every generated image costs the buyer two of their ten.
                    // Read the authoritative balance back so the local paywall
                    // gate stays in sync; nothing here moves money.
                    val uid = auth.currentUser?.uid
                    if (uid != null) {
                        val profile = userRepository.getUserProfile(uid)
                        if (profile != null) _freeUsesRemaining.value = profile.freeUsesRemaining
                    }
                    // A buyer who arrived through a seller's link should get that
                    // seller's handle on the result, not just buyers who opened a
                    // product deep-link. Without this the watermark silently
                    // disappears for the normal "upload your photo + garment" flow.
                    if (sellerPageIdForWatermark.isNullOrBlank()) {
                        sellerPageIdForWatermark = resolveSellerPageIdFromLink()
                    }
                    _resultImageBase64.value = applyWatermark(result, sellerPageIdForWatermark)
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

    private suspend fun uriToBase64(context: Context, uri: Uri): String = withContext(Dispatchers.IO) {
        val inputStream = context.contentResolver.openInputStream(uri)
        val bitmap = BitmapFactory.decodeStream(inputStream)
        inputStream?.close()
        val out = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.JPEG, 80, out)
        Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    }

    /**
     * The seller this buyer belongs to, by way of `users/{uid}.seller_id`, which
     * the redemption path writes. Returns the seller's page id, falling back to
     * their social handle, or null when the buyer is not attached to a seller.
     */
    private suspend fun resolveSellerPageIdFromLink(): String? {
        return try {
            val uid = auth.currentUser?.uid ?: return null
            val userSnap = FirebaseFirestore.getInstance().collection("users").document(uid).get().await()
            val sellerId = userSnap.getString("seller_id")
            if (sellerId.isNullOrBlank()) return null
            val sellerProf = sellerRepository.getSellerProfile(sellerId, "")
            val pageId = sellerProf.instagramPageId.ifBlank { sellerProf.socialHandle }
            pageId.ifBlank { null }
        } catch (_: Exception) {
            null
        }
    }

    private fun applyWatermark(base64: String, pageId: String?): String {
        if (pageId.isNullOrBlank()) return base64
        return try {
            val bytes = Base64.decode(base64, Base64.DEFAULT)
            val original = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
            val result = original.copy(Bitmap.Config.ARGB_8888, true)
            val canvas = Canvas(result)
            val scale = original.width / 1080f
            val padding = (original.width * 0.03f).coerceAtLeast(16f)
            val paintApp = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = android.graphics.Color.WHITE; textSize = 52f * scale; typeface = android.graphics.Typeface.DEFAULT_BOLD; setShadowLayer(10f * scale, 3f * scale, 3f * scale, android.graphics.Color.BLACK) }
            val paintPage = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = android.graphics.Color.WHITE; textSize = 40f * scale; setShadowLayer(10f * scale, 3f * scale, 3f * scale, android.graphics.Color.BLACK) }
            val appName = "WearAI"
            val pageText = "@$pageId"
            canvas.drawText(appName, original.width - padding - paintApp.measureText(appName), original.height - padding - (50f * scale), paintApp)
            canvas.drawText(pageText, original.width - padding - paintPage.measureText(pageText), original.height - padding, paintPage)
            val out = ByteArrayOutputStream()
            result.compress(Bitmap.CompressFormat.JPEG, 90, out)
            Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        } catch (e: Exception) { base64 }
    }

    fun saveResultImage(context: Context) {
        val base64 = _resultImageBase64.value ?: return
        _saveStatus.value = SaveStatus.Saving
        viewModelScope.launch {
            try {
                savedTryOnRepository.insert(SavedTryOn(base64Image = base64, timestamp = System.currentTimeMillis()))
                _saveStatus.value = SaveStatus.Success
            } catch (e: Exception) { _saveStatus.value = SaveStatus.Error(e.localizedMessage ?: "Saved to local App History.") }
        }
    }

    fun resetSaveStatus() { _saveStatus.value = SaveStatus.Idle }

    fun deleteSavedTryOn(savedTryOn: SavedTryOn) {
        viewModelScope.launch { savedTryOnRepository.delete(savedTryOn) }
    }

    fun shareImage(context: Context, base64Str: String) {
        try {
            val decodedBytes = Base64.decode(base64Str, Base64.DEFAULT)
            val bitmap = BitmapFactory.decodeByteArray(decodedBytes, 0, decodedBytes.size) ?: return
            val cachePath = java.io.File(context.cacheDir, "shared_images"); cachePath.mkdirs()
            val file = java.io.File(cachePath, "shared_tryon.jpg")
            val stream = FileOutputStream(file); bitmap.compress(Bitmap.CompressFormat.JPEG, 100, stream); stream.close()
            val authority = "${context.packageName}.fileprovider"
            val contentUri = androidx.core.content.FileProvider.getUriForFile(context, authority, file)
            val shareIntent = Intent().apply { action = Intent.ACTION_SEND; addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); setDataAndType(contentUri, context.contentResolver.getType(contentUri)); putExtra(Intent.EXTRA_STREAM, contentUri); type = "image/jpeg" }
            context.startActivity(Intent.createChooser(shareIntent, "Share Try-On Preview"))
        } catch (e: Exception) { e.printStackTrace() }
    }

    fun setUserPhoto(uri: Uri?) { _userPhotoUri.value = uri }
    fun setClothingPhoto(uri: Uri?) { if (uri != null) _clothingPhotoUris.value = _clothingPhotoUris.value + uri }
    fun setClothingPhotos(uris: List<Uri>) { _clothingPhotoUris.value = uris }
    fun removeClothingItem(uri: Uri) { _clothingPhotoUris.value = _clothingPhotoUris.value.filter { it != uri } }

    var clothingPhotoUriToCrop: Uri? = null
    fun verifyScreenshotAndShowCrop(context: Context, uri: Uri) { clothingPhotoUriToCrop = uri; _showCropScreen.value = true }
    fun dismissScreenshotError() { _screenshotError.value = null }
    fun dismissCropScreen() { _showCropScreen.value = false }
    fun applyCroppedImage(uri: Uri) { _clothingPhotoUris.value = _clothingPhotoUris.value + uri; _showCropScreen.value = false; clothingPhotoUriToCrop = null }

    fun processWalletPayment(txHash: String, planName: String, planPrice: String = "") {
        viewModelScope.launch {
            _paymentUiState.value = PaymentUiState.CheckingPayment
            try {
                val uid = auth.currentUser?.uid
                if (uid != null) {
                    val result = paymentRepository.submitPaymentClaim(planName, planPrice, txHash)
                    if (result.isFailure) { _paymentUiState.value = PaymentUiState.Error("Error: ${result.exceptionOrNull()?.message}"); return@launch }
                }
                _paymentUiState.value = PaymentUiState.PaymentSuccess
            } catch (e: Exception) { _paymentUiState.value = PaymentUiState.Error("Error: ${e.message}") }
        }
    }

    fun resetPaymentState() { _paymentUiState.value = PaymentUiState.Idle }

    // consumeFreeUse() used to live here. It is gone on purpose: the credit
    // balance is server-owned now (/api/tryon), and a second writer in the APK
    // would charge the buyer twice for one image. Any local state that needs
    // the balance should read it from Firestore, not decrement it.

    fun saveInstagramPageId(pageId: String) {
        val uid = auth.currentUser?.uid ?: return
        viewModelScope.launch { userRepository.updateInstagramPageId(uid, pageId); _instagramPageId.value = pageId }
    }

    /**
     * Saving the handle goes through the API, not straight to Firestore.
     *
     * The previous version wrote `sellers/{uid}` with the Firebase SDK, which
     * made the follow-gate decorative: the field was disabled in the UI but the
     * client still had write access, so a patched build could set socialHandle
     * without ever tapping Follow. The server now refuses the write unless
     * `followedWearAi` is set on the seller document.
     */
    suspend fun saveSellerSocial(platform: String, handle: String): Result<Unit> {
        return try {
            val user = auth.currentUser ?: return Result.failure(Exception("Sign in to save your page ID."))
            val token = user.getIdToken(false).await().token
                ?: return Result.failure(Exception("Could not verify your account."))
            val response = RetrofitClient.paymentApi.saveSellerSocial(
                "Bearer $token",
                SellerSocialRequest(platform = platform, handle = handle)
            )
            val body = response.body()
            if (response.isSuccessful && body?.success == true) {
                loadSellerProfile()
                Result.success(Unit)
            } else {
                Result.failure(Exception(body?.error ?: "Could not save your page ID (${response.code()})."))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    /** Records the follow server-side; see api/seller-follow.js for why it cannot be verified. */
    suspend fun markWearAiFollowed(): Result<Unit> {
        return try {
            val user = auth.currentUser ?: return Result.failure(Exception("Sign in first."))
            val token = user.getIdToken(false).await().token
                ?: return Result.failure(Exception("Could not verify your account."))
            val response = RetrofitClient.paymentApi.markSellerFollowed("Bearer $token", SellerFollowRequest(true))
            val body = response.body()
            if (response.isSuccessful && body?.success == true) {
                Result.success(Unit)
            } else {
                Result.failure(Exception(body?.error ?: "Could not record the follow (${response.code()})."))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
}