const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/data/UserRepository.kt', 'utf8');

const method = `    suspend fun updateLastPhotoUrl(uid: String, photoUrl: String) {
        try {
            usersCollection.document(uid).update("lastPhotoUrl", photoUrl).await()
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }
}`;

code = code.replace(/}[\s\n]*$/, method + '\n');
fs.writeFileSync('app/src/main/java/com/example/data/UserRepository.kt', code);
