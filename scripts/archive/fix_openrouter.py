import re

with open('app/src/main/java/com.aistudio.fitmirror.qwertx/data/GeminiService.kt', 'r') as f:
    content = f.read()

new_func = """    suspend fun generateTryOn(userPhotoBase64: String, clothingPhotosBase64: List<String>): String? {
        val openRouterKey = try {
            val key = com.aistudio.fitmirror.qwertx.BuildConfig.ENV_OPENROUTER_API_KEY
            if (key.isNotEmpty() && key != "YOUR_OPENROUTER_API_KEY") key else com.aistudio.fitmirror.qwertx.BuildConfig.OPENROUTER_API_KEY
        } catch (e: Exception) { "" }

        if (openRouterKey.isNotEmpty() && openRouterKey != "YOUR_OPENROUTER_API_KEY" && clothingPhotosBase64.isNotEmpty()) {
            try {
                val json = JSONObject()
                json.put("model", "google/gemini-2.5-flash")
                
                val messages = org.json.JSONArray()
                val message = JSONObject()
                message.put("role", "user")
                
                val contentArray = org.json.JSONArray()
                
                // Text prompt
                val textContent = JSONObject()
                textContent.put("type", "text")
                textContent.put("text", "This is a virtual try-on request. Place the clothing item from the second image onto the person in the first image. Generate a photorealistic result.")
                contentArray.put(textContent)
                
                // First image (user)
                val img1Content = JSONObject()
                img1Content.put("type", "image_url")
                val img1Url = JSONObject()
                img1Url.put("url", "data:image/jpeg;base64,$userPhotoBase64")
                img1Content.put("image_url", img1Url)
                contentArray.put(img1Content)
                
                // Second image (clothing)
                val img2Content = JSONObject()
                img2Content.put("type", "image_url")
                val img2Url = JSONObject()
                img2Url.put("url", "data:image/jpeg;base64,${clothingPhotosBase64.first()}")
                img2Content.put("image_url", img2Url)
                contentArray.put(img2Content)
                
                message.put("content", contentArray)
                messages.put(message)
                
                json.put("messages", messages)
                
                val body = RequestBody.create("application/json".toMediaType(), json.toString())
                val request = Request.Builder()
                    .url("https://openrouter.ai/api/v1/chat/completions")
                    .post(body)
                    .addHeader("Authorization", "Bearer $openRouterKey")
                    .build()
                
                val response = client.newCall(request).execute()
                if (response.isSuccessful) {
                    val respJson = JSONObject(response.body?.string() ?: "")
                    val choices = respJson.optJSONArray("choices")
                    if (choices != null && choices.length() > 0) {
                        val messageObj = choices.getJSONObject(0).optJSONObject("message")
                        val contentStr = messageObj?.optString("content") ?: ""
                        // OpenRouter might return a markdown image URL like ![image](url) or the base64 string
                        val urlRegex = "https?://[^ )\\n]+".toRegex()
                        val urlMatch = urlRegex.find(contentStr)
                        if (urlMatch != null) {
                            // It's a URL, download it and convert to base64, or just return the URL?
                            // TryOnUiState expects base64 or URL depending on coil config, but TryOnViewModel.kt
                            // decodes it as base64 in the result screen. Wait, does it?
                            // The app expects Base64 for the ImageBitmap. Let's return the URL as a fallback, 
                            // or maybe it's just base64 string embedded.
                            val url = urlMatch.groupValues[0]
                            val imgRequest = Request.Builder().url(url).get().build()
                            val imgResponse = client.newCall(imgRequest).execute()
                            val bytes = imgResponse.body?.bytes()
                            if (bytes != null) {
                                return android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP)
                            }
                        } else {
                            // Maybe it returned base64 directly?
                            val b64Regex = "(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?".toRegex()
                            val b64Match = b64Regex.find(contentStr)
                            if (b64Match != null && b64Match.groupValues[0].length > 100) {
                                return b64Match.groupValues[0]
                            }
                        }
                    }
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
        
        return null
    }"""

pattern = re.compile(r'    suspend fun generateTryOn\(userPhotoBase64: String, clothingPhotosBase64: List<String>\): String\? \{.*?\n    \}', re.DOTALL)
content = pattern.sub(new_func.strip('\n'), content)

with open('app/src/main/java/com.aistudio.fitmirror.qwertx/data/GeminiService.kt', 'w') as f:
    f.write(content)

