import re

with open('app/src/main/java/com.aistudio.fitmirror.qwertx/ui/screens/TryOnViewModel.kt', 'r') as f:
    content = f.read()

load_profile = """    fun loadUserProfile() {
        viewModelScope.launch {
            if (auth.currentUser == null) {
                try {
                    auth.signInAnonymously().kotlinx.coroutines.tasks.await()
                } catch(e: Exception) {}
            }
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
    }"""

# We'll replace the existing loadUserProfile
import re
pattern = re.compile(r'    fun loadUserProfile\(\) \{.*?\n    \}', re.DOTALL)
content = pattern.sub(load_profile, content)

with open('app/src/main/java/com.aistudio.fitmirror.qwertx/ui/screens/TryOnViewModel.kt', 'w') as f:
    f.write(content)
