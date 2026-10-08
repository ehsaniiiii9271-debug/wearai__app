const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com.aistudio.fitmirror.qwertx/ui/screens/TryOnViewModel.kt', 'utf8');

const newImports = `import com.aistudio.fitmirror.qwertx.data.SellerProduct
import com.aistudio.fitmirror.qwertx.data.SellerProductRepository
import com.aistudio.fitmirror.qwertx.data.ImageStorageRepository
import androidx.navigation.NavController
import kotlinx.coroutines.delay
`;

if (!code.includes('import com.aistudio.fitmirror.qwertx.data.SellerProduct')) {
    code = code.replace('import com.aistudio.fitmirror.qwertx.data.UserRepository', newImports + 'import com.aistudio.fitmirror.qwertx.data.UserRepository');
}

const vars = `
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
                _clothingPhotoUri.value = Uri.parse(product.productImageUrl)
                navController.navigate("tryon_step1") {
                    popUpTo(0)
                }
            } else {
                // Has photo, go straight to processing
                _userPhotoUri.value = Uri.parse(profile!!.lastPhotoUrl)
                _clothingPhotoUri.value = Uri.parse(product.productImageUrl)
                
                navController.navigate("processing") {
                    popUpTo(0)
                }
            }
            pendingProductId = null
            pendingSellerId = null
        }
    }
`;

code = code.replace(/fun loadUserProfile\(\) \{/, vars + '\n    fun loadUserProfile() {');

// Also update `setUserPhoto` to upload the photo and save URL
const setUserPhotoOld = `    fun setUserPhoto(uri: Uri?) {
        _userPhotoUri.value = uri
    }`;

const setUserPhotoNew = `    fun setUserPhoto(uri: Uri?) {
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
    }`;

code = code.replace(setUserPhotoOld, setUserPhotoNew);

fs.writeFileSync('app/src/main/java/com.aistudio.fitmirror.qwertx/ui/screens/TryOnViewModel.kt', code);
