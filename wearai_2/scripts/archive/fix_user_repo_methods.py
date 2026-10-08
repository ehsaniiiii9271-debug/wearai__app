with open("app/src/main/java/com/example/data/UserRepository.kt", "r") as f:
    content = f.read()

# remove what was appended at the end
bad_part = """    suspend fun updateInstagramPageId(uid: String, pageId: String) {
        try {
            usersCollection.document(uid).update("instagramPageId", pageId).await()
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }"""
content = content.replace(bad_part, "")

# insert it inside the class
target = "    suspend fun updateLastPhotoUrl"
replacement = """    suspend fun updateInstagramPageId(uid: String, pageId: String) {
        try {
            usersCollection.document(uid).update("instagramPageId", pageId).await()
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    suspend fun updateLastPhotoUrl"""

content = content.replace(target, replacement)

with open("app/src/main/java/com/example/data/UserRepository.kt", "w") as f:
    f.write(content)
