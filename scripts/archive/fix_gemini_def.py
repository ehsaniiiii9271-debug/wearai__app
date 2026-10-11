import re

with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    content = f.read()

target = """        return null
    }
        val hasNativeKey = nativeApiKey.isNotEmpty() && nativeApiKey != "MY_GEMINI_API_KEY" """

replacement = """        return null
    }

    suspend fun generateSdxlPrompt(userPhotoBase64: String, clothingPhotosBase64: List<String>): String {
        val nativeApiKey = if (BuildConfig.ENV_GEMINI_API_KEY.isNotEmpty()) {
            BuildConfig.ENV_GEMINI_API_KEY
        } else {
            BuildConfig.GEMINI_API_KEY
        }
        val hasNativeKey = nativeApiKey.isNotEmpty() && nativeApiKey != "MY_GEMINI_API_KEY" """

content = content.replace(target, replacement)

with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.write(content)
