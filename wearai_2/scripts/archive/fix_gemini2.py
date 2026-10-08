import re

with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    content = f.read()

target = """        return null
    }
        val hasNativeKey = nativeApiKey.isNotEmpty() && nativeApiKey != "MY_GEMINI_API_KEY" """

replacement = """        return null
    }

    suspend fun generateTryOnResult(userPhotoBase64: String, clothingPhotosBase64: List<String>): Result<String> {
        val nativeApiKey = if (BuildConfig.ENV_GEMINI_API_KEY.isNotEmpty()) {
            BuildConfig.ENV_GEMINI_API_KEY
        } else {
            BuildConfig.GEMINI_API_KEY
        }
        val hasNativeKey = nativeApiKey.isNotEmpty() && nativeApiKey != "MY_GEMINI_API_KEY" """

content = content.replace(target, replacement)

# Now check the end of generateTryOnResult which had fallback_2 removed!
target2 = """return Result.failure(Exception("No valid API key found"))
    }
}"""
replacement2 = """return Result.failure(Exception("No valid API key found"))
    }
}"""
# Wait, I don't know what it replaced there.

with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.write(content)
