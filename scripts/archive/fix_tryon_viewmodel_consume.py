import re

with open('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', 'r') as f:
    content = f.read()

func_code = """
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
"""

if "fun consumeFreeUse()" not in content:
    content = content.replace("fun saveInstagramPageId(pageId: String) {", func_code + "\n    fun saveInstagramPageId(pageId: String) {")
    with open('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', 'w') as f:
        f.write(content)
    print("Added consumeFreeUse")
else:
    print("Already exists")
