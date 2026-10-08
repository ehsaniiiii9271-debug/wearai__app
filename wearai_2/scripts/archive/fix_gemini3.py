with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    content = f.read()

content = content.replace("suspend fun generateTryOnResult(userPhotoBase64: String, clothingPhotosBase64: List<String>): Result<String> {", "suspend fun generateTryOn(userPhotoBase64: String, clothingPhotosBase64: List<String>): String? {")

with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.write(content)
