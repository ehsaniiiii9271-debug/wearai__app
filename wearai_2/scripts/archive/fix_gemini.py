import re

with open('app/src/main/java/com/example/data/GeminiService.kt', 'r') as f:
    content = f.read()

new_method = """    suspend fun generateTryOn(userPhotoBase64: String, clothingPhotosBase64: List<String>): String? {
        val openRouterKey = try {
            val key = com.aistudio.fitmirror.qwertx.BuildConfig.OPENROUTER_API_KEY
            if (key.isNotEmpty() && key != "YOUR_OPENROUTER_API_KEY") key else com.aistudio.fitmirror.qwertx.BuildConfig.OPENROUTER_API_KEY
        } catch (e: Exception) { "" }

        if (openRouterKey.isNotEmpty() && openRouterKey != "YOUR_OPENROUTER_API_KEY" && clothingPhotosBase64.isNotEmpty()) {
            try {
                val json = org.json.JSONObject()
                json.put("model", "google/gemini-2.5-flash")
                
                val messages = org.json.JSONArray()
                val message = org.json.JSONObject()
                message.put("role", "user")
                
                val contentArray = org.json.JSONArray()
                
                // Text prompt
                val textContent = org.json.JSONObject()
                textContent.put("type", "text")
                textContent.put("text", "This is a virtual try-on request. Place the clothing item from the second image onto the person in the first image. Generate a photorealistic result.")
                contentArray.put(textContent)
                
                // First image (user)
                val img1Content = org.json.JSONObject()
                img1Content.put("type", "image_url")
                val img1Url = org.json.JSONObject()
                img1Url.put("url", "data:image/jpeg;base64,$userPhotoBase64")
                img1Content.put("image_url", img1Url)
                contentArray.put(img1Content)
                
                // Second image (clothing)
                val img2Content = org.json.JSONObject()
                img2Content.put("type", "image_url")
                val img2Url = org.json.JSONObject()
                img2Url.put("url", "data:image/jpeg;base64,${clothingPhotosBase64.first()}")
                img2Content.put("image_url", img2Url)
                contentArray.put(img2Content)
                
                message.put("content", contentArray)
                messages.put(message)
                
                json.put("messages", messages)
                
                val body = okhttp3.RequestBody.create("application/json".toMediaType(), json.toString())
                val request = okhttp3.Request.Builder()
                    .url("https://openrouter.ai/api/v1/chat/completions")
                    .post(body)
                    .addHeader("Authorization", "Bearer $openRouterKey")
                    .build()
                
                val response = client.newCall(request).execute()
                val responseString = response.body?.string() ?: ""
                if (!response.isSuccessful) {
                    throw Exception("OpenRouter API error (${response.code}): $responseString")
                }
                
                val respJson = org.json.JSONObject(responseString)
                val choices = respJson.optJSONArray("choices")
                if (choices != null && choices.length() > 0) {
                    val messageObj = choices.getJSONObject(0).optJSONObject("message")
                    val contentStr = messageObj?.optString("content") ?: ""
                    
                    val urlRegex = \"\"\"https?://[^ )\\n]+\"\"\".toRegex()
                    val urlMatch = urlRegex.find(contentStr)
                    if (urlMatch != null) {
                        val url = urlMatch.groupValues[0]
                        val imgRequest = okhttp3.Request.Builder().url(url).get().build()
                        val imgResponse = client.newCall(imgRequest).execute()
                        val bytes = imgResponse.body?.bytes()
                        if (bytes != null) {
                            return android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP)
                        } else {
                            throw Exception("Failed to download image from OpenRouter URL: $url")
                        }
                    } else {
                        val b64Regex = \"\"\"(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?\"\"\".toRegex()
                        val b64Match = b64Regex.find(contentStr)
                        if (b64Match != null && b64Match.groupValues[0].length > 100) {
                            return b64Match.groupValues[0]
                        } else {
                            throw Exception("Could not find image URL or Base64 in OpenRouter response: $contentStr")
                        }
                    }
                } else {
                    throw Exception("No choices found in OpenRouter response: $responseString")
                }
            } catch (e: Exception) {
                e.printStackTrace()
                throw e
            }
        }
        
        return null
    }"""

pattern = re.compile(r'    suspend fun generateTryOn\(.*?return null\n    \}', re.DOTALL)
content = pattern.sub(new_method, content)

with open('app/src/main/java/com/example/data/GeminiService.kt', 'w') as f:
    f.write(content)

