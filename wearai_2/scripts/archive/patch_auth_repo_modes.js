const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/data/AuthRepository.kt', 'utf8');

const explicitAuth = `    suspend fun logInWithEmail(email: String, pass: String): Result<Unit> {
        return try {
            auth.signInWithEmailAndPassword(email, pass).await()
            Result.success(Unit)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun signUpWithEmail(email: String, pass: String): Result<Unit> {
        return try {
            auth.createUserWithEmailAndPassword(email, pass).await()
            Result.success(Unit)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }`;

code = code.replace(/suspend fun signInWithEmail[\s\S]*?fun isUserSignedIn/, explicitAuth + '\n\n    fun isUserSignedIn');

fs.writeFileSync('app/src/main/java/com/example/data/AuthRepository.kt', code);
