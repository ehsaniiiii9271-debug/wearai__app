import re

import com.aistudio.fitmirror.qwertx.R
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
    content = content.replace("    fun generateReferralCode() {", new_methods + "\n    fun generateReferralCode() {")

# Replace generateReferralCode
pattern1 = re.compile(r'    fun generateReferralCode\(\) \{.*?\n    \}', re.DOTALL)
replacement1 = """    fun generateReferralCode() {
        val user = auth.currentUser ?: return
        viewModelScope.launch {
            // Check seller balance first
            val profile = sellerRepository.getSellerProfile(user.uid, user.email ?: "")
                        if (profile.credits <= 0 && !AdminHelper.isCurrentUserAdmin()) {
                            _referralMessage.value = getApplication<Application>().getString(R.string.generate_code_needs_pack)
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
content = pattern1.sub(replacement1, content, count=1)

# Replace redeemReferralCode
pattern2 = re.compile(r'fun redeemReferralCode\(code: String\) \{.*?\n    \}', re.DOTALL)
replacement2 = """fun redeemReferralCode(code: String) {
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
                    _userProfile.value = updatedProfile
                }
            } else {
                _referralMessage.value = result.exceptionOrNull()?.localizedMessage ?: "Failed to apply code."
            }
        }
    }"""
content = pattern2.sub(replacement2, content, count=1)

with open('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', 'w') as f:
    f.write(content)
