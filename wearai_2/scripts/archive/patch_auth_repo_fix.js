const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/data/AuthRepository.kt', 'utf8');

code = code.replace(
    'private val auth: FirebaseAuth by lazy { FirebaseAuth.getInstance()     suspend fun signInWithGoogleCredential',
    'private val auth: FirebaseAuth by lazy { FirebaseAuth.getInstance() }\n    suspend fun signInWithGoogleCredential'
);

code = code.replace(
    '        } catch (e: Exception) {\n            Result.failure(e)\n        }\n    }\n}',
    '        } catch (e: Exception) {\n            Result.failure(e)\n        }\n    }'
);

fs.writeFileSync('app/src/main/java/com/example/data/AuthRepository.kt', code);
