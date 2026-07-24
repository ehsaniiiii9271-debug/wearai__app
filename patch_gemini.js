const fs = require('fs');
const file = 'app/src/main/java/com/example/data/GeminiService.kt';
let code = fs.readFileSync(file, 'utf8');

const startMarker = '    suspend fun generateTryOn(userPhotoBase64: String, clothingPhotoBase64: String): String? {';
const endMarker = '    }';

let startIndex = code.indexOf(startMarker);
if (startIndex !== -1) {
    let braceCount = 0;
    let endIndex = -1;
    for (let i = startIndex + startMarker.length - 1; i < code.length; i++) {
        if (code[i] === '{') braceCount++;
        else if (code[i] === '}') {
            braceCount--;
            if (braceCount === 0) {
                endIndex = i + 1;
                break;
            }
        }
    }

    if (endIndex !== -1) {
        const replacement = `    suspend fun generateTryOn(userPhotoBase64: String, clothingPhotoBase64: String): String? {
        try {
            // 1. Get HuggingFace API Token
            val hfApiToken = try {
                BuildConfig::class.java.getField("ENV_HUGGINGFACE_API_KEY").get(null) as? String
            } catch (e: Exception) {
                null
            } ?: try {
                BuildConfig::class.java.getField("HUGGINGFACE_API_KEY").get(null) as? String
            } catch (e: Exception) {
                ""
            } ?: ""
            
            if (hfApiToken.isEmpty() || hfApiToken == "YOUR_HUGGINGFACE_API_KEY") {
                throw Exception("Hugging Face API token is missing. Please add your HUGGINGFACE_API_KEY in the Secrets panel in AI Studio.")
            }

            // 2. Generate a highly descriptive prompt combining the person's features and the clothing item
            val sdxlPrompt = generateSdxlPrompt(userPhotoBase64, clothingPhotoBase64)

            // 3. Clean up prompt to prevent formatting corruption in JSON
            val cleanPrompt = sdxlPrompt.replace("\"", "\\\"").replace("\\n", " ").replace("\\r", " ").trim()

            // 4. Construct JSON payload for Hugging Face Inference API
            val payload = """
                {
                  "inputs": "$cleanPrompt"
                }
            """.trimIndent()

            val client = OkHttpClient.Builder()
                .connectTimeout(120, TimeUnit.SECONDS)
                .readTimeout(120, TimeUnit.SECONDS)
                .writeTimeout(120, TimeUnit.SECONDS)
                .build()

            val mediaType = "application/json".toMediaType()
            val requestBody = okhttp3.RequestBody.create(mediaType, payload)

            // Request Hugging Face Inference API
            var retryCount = 0
            val maxRetries = 3
            while (retryCount < maxRetries) {
                val request = Request.Builder()
                    .url("https://api-inference.huggingface.co/models/stabilityai/stable-diffusion-xl-base-1.0")
                    .header("Authorization", "Bearer $hfApiToken")
                    .header("Content-Type", "application/json")
                    .post(requestBody)
                    .build()

                val response = client.newCall(request).execute()

                if (!response.isSuccessful) {
                    val responseBodyString = response.body?.string() ?: ""
                    
                    // HF often returns 503 "Model is loading"
                    if (response.code == 503 && responseBodyString.contains("loading")) {
                        retryCount++
                        kotlinx.coroutines.delay(10000) // Wait 10 seconds for model to load
                        continue
                    }
                    
                    throw Exception("Hugging Face API prediction error (\${response.code}): $responseBodyString")
                }

                val bytes = response.body?.bytes()
                if (bytes != null && bytes.isNotEmpty()) {
                    // Check if it's actually JSON error (rare but possible)
                    if (bytes.size < 1000 && bytes[0].toInt() == 123) { // 123 is '{'
                        val jsonStr = String(bytes)
                        if (jsonStr.contains("error") && jsonStr.contains("loading")) {
                            retryCount++
                            kotlinx.coroutines.delay(10000)
                            continue
                        }
                    }
                    return android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP)
                } else {
                    throw Exception("Hugging Face prediction succeeded but no output image was returned.")
                }
            }
            throw Exception("Hugging Face API failed after $maxRetries retries (Model may be still loading).")
        } catch (e: Exception) {
            e.printStackTrace()
            throw Exception("Try-on failed: \${e.localizedMessage}")
        }
    }`;
        code = code.substring(0, startIndex) + replacement + code.substring(endIndex);
        fs.writeFileSync(file, code);
        console.log("Patched successfully");
    } else {
        console.log("Could not find end of function");
    }
} else {
    console.log("Target not found");
}
