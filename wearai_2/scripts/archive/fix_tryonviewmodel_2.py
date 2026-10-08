import re

with open('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', 'r') as f:
    content = f.read()

# Add loadSellerProfile method
new_methods = """
    fun loadSellerProfile() {
        val user = auth.currentUser ?: return
        viewModelScope.launch {
            val profile = sellerRepository.getSellerProfile(user.uid, user.email ?: "")
            _sellerProfile.value = profile
        }
    }
"""

if "fun loadSellerProfile" not in content:
    content = content.replace("fun generateReferralCode() {", new_methods + "\n    fun generateReferralCode() {")

# Modify generateReferralCode
generate_method_old = """    fun generateReferralCode() {
        val uid = auth.currentUser?.uid ?: return
        viewModelScope.launch {
            val result = referralRepository.generateCode(uid)
            if (result.isSuccess) {
                _referralMessage.value = "Referral code generated: ${result.getOrNull()}"
                loadGeneratedReferralCodes()
            } else {
                _referralMessage.value = result.exceptionOrNull()?.localizedMessage ?: "Failed to generate code."
            }
        }
    }"""

generate_method_new = """    fun generateReferralCode() {
        val user = auth.currentUser ?: return
        viewModelScope.launch {
            // Check seller balance first
            val profile = sellerRepository.getSellerProfile(user.uid, user.email ?: "")
            if (profile.credits <= 0) {
                _referralMessage.value = "Insufficient credits to generate a code."
                return@launch
            }
            
            val result = referralRepository.generateCode(user.uid)
            if (result.isSuccess) {
                val deducted = sellerRepository.deductCredit(user.uid, user.email ?: "")
                if (deducted) {
                    _sellerProfile.value = sellerRepository.getSellerProfile(user.uid, user.email ?: "")
                }
                _referralMessage.value = "Referral code generated: ${result.getOrNull()}"
                loadGeneratedReferralCodes()
            } else {
                _referralMessage.value = result.exceptionOrNull()?.localizedMessage ?: "Failed to generate code."
            }
        }
    }"""

content = content.replace(generate_method_old, generate_method_new)

# Modify redeemReferralCode
redeem_method_old = """    fun redeemReferralCode(code: String) {
        val uid = auth.currentUser?.uid ?: return
        viewModelScope.launch {
            val result = referralRepository.redeemCode(uid, code)
            if (result.isSuccess) {
                _referralMessage.value = "Referral code applied successfully! Enjoy your pro photo generation."
                val profile = userRepository.getUserProfile(uid)
                if (profile != null) {
                    _userProfile.value = profile
                }
            } else {
                _referralMessage.value = result.exceptionOrNull()?.localizedMessage ?: "Failed to apply code."
            }
        }
    }"""

redeem_method_new = """    fun redeemReferralCode(code: String) {
        val uid = auth.currentUser?.uid ?: return
        viewModelScope.launch {
            val result = referralRepository.redeemCode(uid, code)
            if (result.isSuccess) {
                _referralMessage.value = "Referral code applied successfully! Enjoy your pro photo generations."
                val profile = userRepository.getUserProfile(uid)
                if (profile != null) {
                    // Add 5 free uses
                    val updatedProfile = profile.copy(freeUsesRemaining = profile.freeUsesRemaining + 5)
                    userRepository.createUserProfile(updatedProfile) // This will merge/update
                    _userProfile.value = updatedProfile
                }
            } else {
                _referralMessage.value = result.exceptionOrNull()?.localizedMessage ?: "Failed to apply code."
            }
        }
    }"""

content = content.replace(redeem_method_old, redeem_method_new)

with open('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', 'w') as f:
    f.write(content)
