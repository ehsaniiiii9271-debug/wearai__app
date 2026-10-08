const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/data/AuthRepository.kt', 'utf8');

const importGoogle = `
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.AuthCredential
`;

if (!code.includes('import com.google.firebase.auth.GoogleAuthProvider')) {
    code = code.replace('import com.google.firebase.auth.FirebaseAuth', 'import com.google.firebase.auth.FirebaseAuth' + importGoogle);
}

const googleAuth = `
    suspend fun signInWithGoogleCredential(credential: AuthCredential): Result<Boolean> {
        return try {
            auth.signInWithCredential(credential).await()
            Result.success(true)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
`;

if (!code.includes('signInWithGoogleCredential')) {
    code = code.replace('}', googleAuth + '\n}');
}

fs.writeFileSync('app/src/main/java/com/example/data/AuthRepository.kt', code);
