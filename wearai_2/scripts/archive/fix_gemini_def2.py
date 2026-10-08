import re

with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    content = f.read()

# We need to insert the function signature right above `val hasNativeKey = nativeApiKey.isNotEmpty() && nativeApiKey != "MY_GEMINI_API_KEY"` which is right above `val promptText = """`

idx = content.find('val hasNativeKey = nativeApiKey.isNotEmpty() && nativeApiKey != "MY_GEMINI_API_KEY"\n        val promptText = """')
if idx != -1:
    # See what's above it
    before = content[:idx]
    
    # Let's see if we can find the end of the previous function
    last_brace = before.rfind('}')
    
    new_content = content[:last_brace+1] + """

    suspend fun generateSdxlPrompt(userPhotoBase64: String, clothingPhotosBase64: List<String>): String {
        val nativeApiKey = if (BuildConfig.ENV_GEMINI_API_KEY.isNotEmpty()) {
            BuildConfig.ENV_GEMINI_API_KEY
        } else {
            BuildConfig.GEMINI_API_KEY
        }
        """ + content[idx:]
        
    with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
        f.write(new_content)
    print("Fixed generateSdxlPrompt signature")
else:
    print("Could not find the injection point")
