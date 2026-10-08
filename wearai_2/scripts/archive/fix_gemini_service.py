import re

with open('app/src/main/java/com/example/data/GeminiService.kt', 'r') as f:
    content = f.read()

new_generate_tryon = """
    suspend fun generateTryOn(userPhotoBase64: String, clothingPhotosBase64: List<String>): String? {
        // Try Replicate VTON first
        val replicateKey = try {
            val key = com.aistudio.fitmirror.qwertx.BuildConfig.ENV_REPLICATE_API_TOKEN
            if (key.isNotEmpty() && key != "YOUR_REPLICATE_API_TOKEN") key else com.aistudio.fitmirror.qwertx.BuildConfig.REPLICATE_API_TOKEN
        } catch (e: Exception) { "" }

        if (replicateKey.isNotEmpty() && replicateKey != "YOUR_REPLICATE_API_TOKEN" && clothingPhotosBase64.isNotEmpty()) {
            try {
                val json = JSONObject()
                val input = JSONObject()
                input.put("model_image", "data:image/jpeg;base64,$userPhotoBase64")
                input.put("garment_image", "data:image/jpeg;base64,${clothingPhotosBase64.first()}")
                input.put("category", "tops")
                json.put("input", input)

                val body = RequestBody.create("application/json".toMediaType(), json.toString())
                val request = Request.Builder()
                    .url("https://api.replicate.com/v1/models/fashn-ai/fashn-tryon/predictions")
                    .post(body)
                    .addHeader("Authorization", "Bearer $replicateKey")
                    .build()
                
                val response = client.newCall(request).execute()
                if (response.isSuccessful) {
                    val respJson = JSONObject(response.body?.string() ?: "")
                    var getUrl = respJson.getJSONObject("urls").getString("get")
                    
                    // Poll for completion
                    var status = "starting"
                    var outputUrl: String? = null
                    var retries = 0
                    while ((status == "starting" || status == "processing") && retries < 20) {
                        kotlinx.coroutines.delay(3000) // Wait 3 seconds
                        val pollRequest = Request.Builder()
                            .url(getUrl)
                            .get()
                            .addHeader("Authorization", "Bearer $replicateKey")
                            .build()
                        val pollResponse = client.newCall(pollRequest).execute()
                        if (pollResponse.isSuccessful) {
                            val pollJson = JSONObject(pollResponse.body?.string() ?: "")
                            status = pollJson.getString("status")
                            if (status == "succeeded") {
                                val output = pollJson.get("output")
                                if (output is org.json.JSONArray) {
                                    outputUrl = output.getString(0)
                                } else if (output is String) {
                                    outputUrl = output
                                }
                                break
                            } else if (status == "failed") {
                                break
                            }
                        }
                        retries++
                    }
                    
                    if (outputUrl != null) {
                        // Download the image and convert to base64
                        val imgRequest = Request.Builder().url(outputUrl).get().build()
                        val imgResponse = client.newCall(imgRequest).execute()
                        val bytes = imgResponse.body?.bytes()
                        if (bytes != null) {
                            return Base64.encodeToString(bytes, Base64.NO_WRAP)
                        }
                    }
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }

        // Fallback to previous logic...
        val prompt = generateSdxlPrompt(userPhotoBase64, clothingPhotosBase64)
        
        // Try Together AI first if key exists
        val togetherKey = getTogetherKey()
        if (togetherKey.isNotEmpty() && togetherKey != "YOUR_TOGETHER_API_KEY") {
            try {
                val json = JSONObject()
                json.put("model", "black-forest-labs/FLUX.1-schnell")
                json.put("prompt", prompt)
                json.put("width", 768)
                json.put("height", 1024)
                json.put("steps", 4)
                json.put("n", 1)
                json.put("response_format", "b64_json")

                val body = RequestBody.create("application/json".toMediaType(), json.toString())
                val request = Request.Builder()
                    .url("https://api.together.xyz/v1/images/generations")
                    .post(body)
                    .addHeader("Authorization", "Bearer $togetherKey")
                    .build()

                val response = client.newCall(request).execute()
                if (response.isSuccessful) {
                    val respJson = JSONObject(response.body?.string() ?: "")
                    val data = respJson.getJSONArray("data")
                    if (data.length() > 0) {
                        return data.getJSONObject(0).getString("b64_json")
                    }
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }

        // Fallback to Pollinations AI
        try {
            val pollinationsKey = getPollinationsKey()
            val jsonObject = JSONObject()
            jsonObject.put("prompt", prompt)
            jsonObject.put("width", 768)
            jsonObject.put("height", 1024)
            jsonObject.put("nologo", true)
            jsonObject.put("model", "flux")
            
            val requestBody = RequestBody.create("application/json".toMediaType(), jsonObject.toString())
            val requestBuilder = Request.Builder()
                .url("https://image.pollinations.ai/")
                .post(requestBody)
            
            if (pollinationsKey.isNotEmpty() && pollinationsKey != "YOUR_POLLINATIONS_API_KEY") {
                requestBuilder.addHeader("Authorization", "Bearer $pollinationsKey")
            }
            
            val response = client.newCall(requestBuilder.build()).execute()
            if (response.isSuccessful) {
                val bytes = response.body?.bytes()
                if (bytes != null) {
                    return Base64.encodeToString(bytes, Base64.NO_WRAP)
                }
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
        
        return null
    }
"""

pattern = re.compile(r'    suspend fun generateTryOn\(userPhotoBase64: String, clothingPhotosBase64: List<String>\): String\? \{.*?\n    \}', re.DOTALL)
content = pattern.sub(new_generate_tryon.strip('\n'), content)

with open('app/src/main/java/com/example/data/GeminiService.kt', 'w') as f:
    f.write(content)
