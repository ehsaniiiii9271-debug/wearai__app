import re

with open('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', 'r') as f:
    content = f.read()

old_result = """                val result = withContext(Dispatchers.IO) {
                    geminiService.generateTryOn(userBase64, clothingBase64List)
                }

                if (result != null) {
                    _resultImageBase64.value = result
                    
                    val uid = auth.currentUser?.uid
                    if (uid != null) {
                        userRepository.decrementFreeUses(uid)
                        loadUserProfile()
                    } else {
                        _freeUsesRemaining.value = (_freeUsesRemaining.value - 1).coerceAtLeast(0)
                    }

                    _uiState.value = TryOnUiState.Success
                    onNavigateToResult()
                } else {
                    _uiState.value = TryOnUiState.Error("AI failed to generate preview. Try again.")
                }
            } catch (e: Exception) {
                _uiState.value = TryOnUiState.Error(e.message ?: "An error occurred")
            }
        }
    }"""

new_result = """                val result = withContext(Dispatchers.IO) {
                    geminiService.generateTryOn(userBase64, clothingBase64List)
                }

                if (result != null) {
                    _resultImageBase64.value = result
                    
                    val uid = auth.currentUser?.uid
                    if (uid != null) {
                        userRepository.decrementFreeUses(uid)
                        loadUserProfile()
                    } else {
                        _freeUsesRemaining.value = (_freeUsesRemaining.value - 1).coerceAtLeast(0)
                    }

                    _uiState.value = TryOnUiState.Success
                    onNavigateToResult()
                } else {
                    _uiState.value = TryOnUiState.Error("AI failed to generate preview. Try again.")
                }
            } catch (e: Exception) {
                _uiState.value = TryOnUiState.Error("Generation Error: ${e.message}")
            }
        }
    }"""

# Wait, let me check what TryOnViewModel currently has for the catch block.
