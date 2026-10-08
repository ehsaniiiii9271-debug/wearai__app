with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "r") as f:
    content = f.read()

target1 = """    private val _isSubscribed = MutableStateFlow(false)
    val isSubscribed: StateFlow<Boolean> = _isSubscribed"""

replacement1 = """    private val _isSubscribed = MutableStateFlow(false)
    val isSubscribed: StateFlow<Boolean> = _isSubscribed

    private val _instagramPageId = MutableStateFlow<String?>(null)
    val instagramPageId: StateFlow<String?> = _instagramPageId"""

if "val instagramPageId" not in content:
    content = content.replace(target1, replacement1)

# Adding the function at the end of the class
# Look for the last closing brace
last_brace_index = content.rfind('}')
if last_brace_index != -1:
    new_method = """

    fun saveInstagramPageId(pageId: String) {
        val uid = auth.currentUser?.uid ?: return
        viewModelScope.launch {
            userRepository.updateInstagramPageId(uid, pageId)
            _instagramPageId.value = pageId
        }
    }
"""
    content = content[:last_brace_index] + new_method + content[last_brace_index:]

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "w") as f:
    f.write(content)
