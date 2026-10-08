import re

with open('app/src/main/java/com/example/data/AuthRepository.kt', 'r') as f:
    content = f.read()

new_func = """
    suspend fun signInAnonymously(): Result<Unit> {
        return try {
            auth.signInAnonymously().await()
            Result.success(Unit)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
"""

if "signInAnonymously" not in content:
    content = content.replace("fun isUserSignedIn(): Boolean = auth.currentUser != null", new_func + "\n    fun isUserSignedIn(): Boolean = auth.currentUser != null")
    with open('app/src/main/java/com/example/data/AuthRepository.kt', 'w') as f:
        f.write(content)
