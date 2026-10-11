const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com.aistudio.fitmirror.qwertx/ui/screens/TryOnViewModel.kt', 'utf8');

const importReferralRepo = `import com.aistudio.fitmirror.qwertx.data.ReferralRepository\nimport com.aistudio.fitmirror.qwertx.data.ReferralCode`;
code = code.replace('import com.aistudio.fitmirror.qwertx.data.UserRepository', importReferralRepo + '\nimport com.aistudio.fitmirror.qwertx.data.UserRepository');

const initReferralRepo = `    private val userRepository = UserRepository()
    private val referralRepository = ReferralRepository()`;
code = code.replace('    private val userRepository = UserRepository()', initReferralRepo);

const referralStates = `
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

    fun generateReferralCode() {
        val uid = auth.currentUser?.uid ?: return
        viewModelScope.launch {
            val result = referralRepository.generateCode(uid)
            if (result.isSuccess) {
                _referralMessage.value = "Referral code generated: \${result.getOrNull()}"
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
                // Update user profile to be subscribed
                val profile = userRepository.getUserProfile(uid)
                if (profile != null) {
                    val updatedProfile = profile.copy(isSubscribed = true)
                    userRepository.createUserProfile(updatedProfile)
                    _isSubscribed.value = true
                    _referralMessage.value = "Referral code redeemed successfully! You now have premium access."
                }
            } else {
                _referralMessage.value = result.exceptionOrNull()?.localizedMessage ?: "Failed to redeem code."
            }
        }
    }
`;

code = code.replace(
    'fun loadUserProfile() {',
    referralStates + '\n    fun loadUserProfile() {'
);

fs.writeFileSync('app/src/main/java/com.aistudio.fitmirror.qwertx/ui/screens/TryOnViewModel.kt', code);
