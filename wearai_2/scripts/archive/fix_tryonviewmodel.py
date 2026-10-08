import re

with open('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', 'r') as f:
    content = f.read()

# Add SellerRepository import and property
if "import com.aistudio.fitmirror.qwertx.data.SellerRepository" not in content:
    content = content.replace("import com.aistudio.fitmirror.qwertx.data.UserRepository", "import com.aistudio.fitmirror.qwertx.data.UserRepository\nimport com.aistudio.fitmirror.qwertx.data.SellerRepository\nimport com.aistudio.fitmirror.qwertx.data.SellerProfile")
    
    content = content.replace("private val userRepository = UserRepository()", "private val userRepository = UserRepository()\n    private val sellerRepository = SellerRepository(application)")

# Add state for seller profile
if "_sellerProfile" not in content:
    content = content.replace("val uiState: StateFlow<TryOnUiState> = _uiState", "val uiState: StateFlow<TryOnUiState> = _uiState\n\n    private val _sellerProfile = MutableStateFlow<SellerProfile?>(null)\n    val sellerProfile: StateFlow<SellerProfile?> = _sellerProfile")

with open('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', 'w') as f:
    f.write(content)
