with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "r") as f:
    content = f.read()

target1 = """    private val _isSubscribed = MutableStateFlow(false)
    val isSubscribed: StateFlow<Boolean> = _isSubscribed"""

replacement1 = """    private val _isSubscribed = MutableStateFlow(false)
    val isSubscribed: StateFlow<Boolean> = _isSubscribed

    private val _instagramPageId = MutableStateFlow<String?>(null)
    val instagramPageId: StateFlow<String?> = _instagramPageId"""
content = content.replace(target1, replacement1)

target2 = """                _freeUsesRemaining.value = profile.freeUsesRemaining
                _isSubscribed.value = profile.isSubscribed
            }
        }
    }"""
replacement2 = """                _freeUsesRemaining.value = profile.freeUsesRemaining
                _isSubscribed.value = profile.isSubscribed
                _instagramPageId.value = profile.instagramPageId
            }
        }
    }

    fun saveInstagramPageId(pageId: String) {
        val uid = auth.currentUser?.uid ?: return
        viewModelScope.launch {
            userRepository.updateInstagramPageId(uid, pageId)
            _instagramPageId.value = pageId
        }
    }"""
content = content.replace(target2, replacement2)

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "w") as f:
    f.write(content)
