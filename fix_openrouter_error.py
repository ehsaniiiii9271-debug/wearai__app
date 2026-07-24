import re

with open('app/src/main/java/com/example/data/GeminiService.kt', 'r') as f:
    content = f.read()

new_logic = """                val response = client.newCall(request).execute()
                val responseString = response.body?.string() ?: ""
                if (!response.isSuccessful) {
                    throw Exception("OpenRouter API error (${response.code}): $responseString")
                }
                
                val respJson = JSONObject(responseString)
                val choices = respJson.optJSONArray("choices")
                if (choices != null && choices.length() > 0) {
                    val messageObj = choices.getJSONObject(0).optJSONObject("message")
                    val contentStr = messageObj?.optString("content") ?: ""
                    
                    val urlRegex = \"\"\"https?://[^ )\\n]+\"\"\".toRegex()
                    val urlMatch = urlRegex.find(contentStr)
                    if (urlMatch != null) {
                        val url = urlMatch.groupValues[0]
                        val imgRequest = Request.Builder().url(url).get().build()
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
                }"""

# We need to replace the execution block from `val response = client.newCall(request).execute()` up to the end of `try {` block
pattern = re.compile(r'                val response = client\.newCall\(request\)\.execute\(\).*?                \}\n', re.DOTALL)
content = pattern.sub(new_logic + "\n", content)

with open('app/src/main/java/com/example/data/GeminiService.kt', 'w') as f:
    f.write(content)

