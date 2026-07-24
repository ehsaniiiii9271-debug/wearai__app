import re

with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    content = f.read()

replacement = """    suspend fun generateTryOn(userPhotoBase64: String, clothingPhotosBase64: List<String>): String? {
        try {
            val pollinationsKey = try {
                BuildConfig::class.java.getField("ENV_POLLINATIONS_API_KEY").get(null) as? String
            } catch (e: Exception) {
                null
            } ?: try {
                BuildConfig::class.java.getField("POLLINATIONS_API_KEY").get(null) as? String
            } catch (e: Exception) {
                ""
            } ?: ""
            
            val prompt = generateSdxlPrompt(userPhotoBase64, clothingPhotosBase64)
            val encodedPrompt = java.net.URLEncoder.encode(prompt, "UTF-8")
            val url = "https://image.pollinations.ai/prompt/${encodedPrompt}?width=768&height=1024&nologo=true"
            
            val client = okhttp3.OkHttpClient.Builder()
                .connectTimeout(120, java.util.concurrent.TimeUnit.SECONDS)
                .readTimeout(120, java.util.concurrent.TimeUnit.SECONDS)
                .writeTimeout(120, java.util.concurrent.TimeUnit.SECONDS)
                .build()
                
            val requestBuilder = okhttp3.Request.Builder().url(url).get()
            if (pollinationsKey.isNotEmpty() && pollinationsKey != "YOUR_POLLINATIONS_API_KEY") {
                requestBuilder.addHeader("Authorization", "Bearer $pollinationsKey")
            }
            
            val request = requestBuilder.build()
            
            var retryCount = 0
            val maxRetries = 3
            
            while (retryCount < maxRetries) {
                val response = client.newCall(request).execute()
                if (response.isSuccessful) {
                    val bytes = response.body?.bytes()
                    if (bytes != null) {
                        return android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP)
                    }
                }
                retryCount++
                kotlinx.coroutines.delay(5000)
            }
            throw Exception("Failed to generate image from Pollinations API.")
        } catch (e: Exception) {
            e.printStackTrace()
            return null
        }
    }"""

# Using regex to replace
pattern = re.compile(r'    suspend fun generateTryOn\(.*?\).*?^    }', re.MULTILINE | re.DOTALL)
new_content = pattern.sub(replacement, content)

with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.write(new_content)
