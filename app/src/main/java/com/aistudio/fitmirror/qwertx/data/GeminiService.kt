package com.aistudio.fitmirror.qwertx.data
import kotlinx.coroutines.delay

import android.util.Base64
import com.aistudio.fitmirror.qwertx.BuildConfig
import com.squareup.moshi.JsonClass
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.ResponseBody
import org.json.JSONObject
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import retrofit2.http.Body
import retrofit2.http.Header
import retrofit2.http.POST
import retrofit2.http.Path
import java.util.concurrent.TimeUnit

@JsonClass(generateAdapter = true)
data class GeminiPart(
    val text: String? = null,
    val inlineData: GeminiInlineData? = null
)

@JsonClass(generateAdapter = true)
data class GeminiInlineData(
    val mimeType: String,
    val data: String
)

@JsonClass(generateAdapter = true)
data class GeminiContent(
    val parts: List<GeminiPart>
)

@JsonClass(generateAdapter = true)
data class GeminiGenerateContentRequest(
    val contents: List<GeminiContent>
)

interface GeminiApi {
    @POST("v1beta/models/{model}:generateContent")
    suspend fun generateContentWithModel(
        @Path("model") model: String,
        @Header("x-goog-api-key") apiKey: String,
        @Body request: GeminiGenerateContentRequest
    ): ResponseBody
}

object GeminiClient {
    private val client = OkHttpClient.Builder()
        .connectTimeout(60, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .build()

    private val retrofit = Retrofit.Builder()
        .baseUrl("https://generativelanguage.googleapis.com/")
        .addConverterFactory(MoshiConverterFactory.create())
        .client(client)
        .build()

    val service: GeminiApi = retrofit.create(GeminiApi::class.java)
}

class GeminiService {
    private val client = OkHttpClient.Builder()
        .connectTimeout(120, TimeUnit.SECONDS)
        .readTimeout(120, TimeUnit.SECONDS)
        .writeTimeout(120, TimeUnit.SECONDS)
        .build()

    private fun getGeminiKey(): String {
        return try {
            val sysEnv = System.getenv("GEMINI_API_KEY")
            if (!sysEnv.isNullOrEmpty()) return sysEnv
            
            val key = BuildConfig.ENV_GEMINI_API_KEY
            if (key.isNotEmpty() && key != "YOUR_GEMINI_API_KEY") key else BuildConfig.GEMINI_API_KEY
        } catch (e: Exception) {
            try {
                BuildConfig.GEMINI_API_KEY
            } catch (e2: Exception) {
                ""
            }
        }
    }

    suspend fun generateSdxlPrompt(userPhotoBase64: String, clothingPhotosBase64: List<String>): String {
        val geminiKey = getGeminiKey()
        if (geminiKey.isNotEmpty() && geminiKey != "MY_GEMINI_API_KEY") {
            try {
                val promptText = """
                    Analyze these images. The first image is a person. The others are clothing items.
                    Generate a highly detailed prompt for Flux/SDXL to show this person wearing ALL these clothing items.
                    Describe the person's features (hair, face, skin) and the clothes (style, color, material).
                    Professional fashion studio photography, photorealistic, 8k.
                    ONLY return the final prompt text.
                """.trimIndent()

                val request = GeminiGenerateContentRequest(
                    contents = listOf(
                        GeminiContent(
                            parts = listOf(
                                GeminiPart(text = promptText),
                                GeminiPart(inlineData = GeminiInlineData(mimeType = "image/jpeg", data = userPhotoBase64))
                            ) + clothingPhotosBase64.map { GeminiPart(inlineData = GeminiInlineData(mimeType = "image/jpeg", data = it)) }
                        )
                    )
                )

                val responseBody = GeminiClient.service.generateContentWithModel(
                    model = "gemini-2.5-flash",
                    apiKey = geminiKey,
                    request = request
                )

                val jsonString = responseBody.string()
                val textRegex = """"text"\s*:\s*"([^"]+)"""".toRegex()
                val match = textRegex.find(jsonString)
                if (match != null) {
                    val desc = match.groupValues[1].replace("\\n", " ").replace("\\\"", "\"").replace("\\\\", "\\").trim()
                    if (desc.isNotEmpty()) return desc
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
        
        // Fallback to simple description if Gemini fails
        return "Professional fashion studio photography, realistic portrait of a person wearing stylish clothing, highly detailed, 8k."
    }

    private suspend fun callGeminiImageGeneration(
        model: String,
        apiKey: String,
        userPhotoBase64: String,
        clothingPhotosBase64: List<String>
    ): String? {
        val json = org.json.JSONObject()
        
        // contents array
        val contentsArray = org.json.JSONArray()
        val contentObj = org.json.JSONObject()
        val partsArray = org.json.JSONArray()
        
        // 1. Text prompt
        val textPart = org.json.JSONObject()
        textPart.put("text", "This is a virtual try-on request. Dress the person in the first image with the clothing item from the second image. Generate a clean, photorealistic, and highly detailed fashion studio portrait of the person wearing that clothing item.")
        partsArray.put(textPart)
        
        // 2. User image
        val userImagePart = org.json.JSONObject()
        val userInlineData = org.json.JSONObject()
        userInlineData.put("mimeType", "image/jpeg")
        userInlineData.put("data", userPhotoBase64)
        userImagePart.put("inlineData", userInlineData)
        partsArray.put(userImagePart)
        
        // 3. Clothing images
        for (clothBase64 in clothingPhotosBase64) {
            val clothPart = org.json.JSONObject()
            val clothInlineData = org.json.JSONObject()
            clothInlineData.put("mimeType", "image/jpeg")
            clothInlineData.put("data", clothBase64)
            clothPart.put("inlineData", clothInlineData)
            partsArray.put(clothPart)
        }
        
        contentObj.put("parts", partsArray)
        contentsArray.put(contentObj)
        json.put("contents", contentsArray)
        
        // generationConfig
        val generationConfig = org.json.JSONObject()
        
        // imageConfig
        val imageConfig = org.json.JSONObject()
        imageConfig.put("aspectRatio", "3:4")
        imageConfig.put("imageSize", "1K")
        generationConfig.put("imageConfig", imageConfig)
        
        // responseModalities
        val responseModalities = org.json.JSONArray()
        responseModalities.put("TEXT")
        responseModalities.put("IMAGE")
        generationConfig.put("responseModalities", responseModalities)
        
        json.put("generationConfig", generationConfig)
        
        // Request
        val requestBody = okhttp3.RequestBody.create("application/json".toMediaType(), json.toString())
        val url = "https://generativelanguage.googleapis.com/v1beta/models/$model:generateContent?key=$apiKey"
        
        val request = okhttp3.Request.Builder()
            .url(url)
            .post(requestBody)
            .build()
            
        // Execute on Dispatchers.IO
        return kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
            val response = client.newCall(request).execute()
            val responseString = response.body?.string() ?: ""
            if (!response.isSuccessful) {
                throw Exception("Gemini API error (${response.code}): $responseString")
            }
            
            val respJson = org.json.JSONObject(responseString)
            val candidates = respJson.optJSONArray("candidates")
            if (candidates != null && candidates.length() > 0) {
                val content = candidates.getJSONObject(0).optJSONObject("content")
                val parts = content?.optJSONArray("parts")
                if (parts != null) {
                    for (i in 0 until parts.length()) {
                        val part = parts.getJSONObject(i)
                        val inlineData = part.optJSONObject("inlineData")
                        if (inlineData != null) {
                            val data = inlineData.optString("data")
                            if (data.isNotEmpty()) {
                                return@withContext data
                            }
                        }
                    }
                }
            }
            throw Exception("Could not find generated image in Gemini response: $responseString")
        }
    }

    suspend fun generateTryOn(
        userPhotoBase64: String, 
        clothingPhotosBase64: List<String>,
        userPhotoUrl: String? = null,
        clothingPhotoUrls: List<String> = emptyList()
    ): String? = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
        android.util.Log.d("GEMINI_SERVICE", "Starting secure backend generateImage request...")
        try {
            val request = com.aistudio.fitmirror.qwertx.data.api.GenerateImageRequest(
                userPhotoBase64 = userPhotoBase64,
                clothingPhotosBase64 = clothingPhotosBase64
            )
            val response = com.aistudio.fitmirror.qwertx.data.api.ApiClient.api.generateImage(request)
            if (response.success && !response.imageBase64.isNullOrEmpty()) {
                android.util.Log.d("GEMINI_SERVICE", "Successfully received generated image from backend.")
                response.imageBase64
            } else {
                throw Exception(response.error ?: "Unknown error occurred on backend image generation")
            }
        } catch (e: Exception) {
            android.util.Log.e("GEMINI_SERVICE", "Backend try-on failed: ${e.message}", e)
            throw e
        }
    }

    suspend fun verifyScreenshot(photoBase64: String): retrofit2.Response<ResponseBody>? = null

    suspend fun analyzeReferenceObjectAndMeasurements(
        photoBase64: String,
        referenceObjectName: String,
        referenceObjectLengthCm: Float
    ): MeasurementResult? = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
        android.util.Log.d("GEMINI_SERVICE", "Starting measurement analysis with reference object: $referenceObjectName")
        try {
            val geminiKey = getGeminiKey()
            if (geminiKey.isEmpty() || geminiKey == "MY_GEMINI_API_KEY") {
                throw Exception("Gemini API key not configured")
            }

            val promptText = """
                Analyze this image carefully. The image contains a person and/or clothing with a reference object placed next to it for scale.
                
                Reference Object: $referenceObjectName
                Known Length of Reference Object: $referenceObjectLengthCm cm
                
                Your task:
                1. Identify the reference object in the image and estimate its length in pixels.
                2. Calculate the scale factor: pixels per cm = (reference object length in pixels) / $referenceObjectLengthCm
                3. Measure the following body/clothing dimensions in pixels and convert them to centimeters using the scale factor:
                   - Height (full body height if visible)
                   - Shoulder Width (distance between shoulders)
                   - Chest/Bust Width (widest part of chest)
                   - Waist Width (narrowest part of waist)
                   - Hip Width (widest part of hips)
                   - Arm Length (shoulder to wrist if visible)
                   - Leg Length (waist to ankle if visible)
                
                Return ONLY a valid JSON object with this exact structure:
                {
                    "referenceObjectPixels": <number>,
                    "scaleFactor": <number>,
                    "measurements": {
                        "height": <number in cm>,
                        "shoulderWidth": <number in cm>,
                        "chestWidth": <number in cm>,
                        "waistWidth": <number in cm>,
                        "hipWidth": <number in cm>,
                        "armLength": <number in cm or null if not visible>,
                        "legLength": <number in cm or null if not visible>
                    },
                    "confidence": <string: "high", "medium", or "low">,
                    "notes": <string with any relevant observations>
                }
                
                If a measurement cannot be determined reliably, set it to null.
                Be as accurate as possible. This is for fashion fitting purposes.
            """.trimIndent()

            val request = GeminiGenerateContentRequest(
                contents = listOf(
                    GeminiContent(
                        parts = listOf(
                            GeminiPart(text = promptText),
                            GeminiPart(inlineData = GeminiInlineData(mimeType = "image/jpeg", data = photoBase64))
                        )
                    )
                )
            )

            val responseBody = GeminiClient.service.generateContentWithModel(
                model = "gemini-2.5-flash",
                apiKey = geminiKey,
                request = request
            )

            val jsonString = responseBody.string()
            android.util.Log.d("GEMINI_SERVICE", "Measurement analysis response: $jsonString")
            
            // Extract JSON from response
            val jsonRegex = """\{[\s\S]*\}""".toRegex()
            val jsonMatch = jsonRegex.find(jsonString)
            if (jsonMatch != null) {
                val jsonStr = jsonMatch.value
                val jsonObj = JSONObject(jsonStr)
                
                val referenceObjectPixels = jsonObj.optDouble("referenceObjectPixels", 0.0).toFloat()
                val scaleFactor = jsonObj.optDouble("scaleFactor", 0.0).toFloat()
                val confidence = jsonObj.optString("confidence", "low")
                val notes = jsonObj.optString("notes", "")
                
                val measurementsObj = jsonObj.optJSONObject("measurements")
                val measurements = mutableMapOf<String, Float?>()
                
                if (measurementsObj != null) {
                    measurements["height"] = measurementsObj.optDouble("height", Double.NaN).toFloat().takeIf { !it.isNaN() }
                    measurements["shoulderWidth"] = measurementsObj.optDouble("shoulderWidth", Double.NaN).toFloat().takeIf { !it.isNaN() }
                    measurements["chestWidth"] = measurementsObj.optDouble("chestWidth", Double.NaN).toFloat().takeIf { !it.isNaN() }
                    measurements["waistWidth"] = measurementsObj.optDouble("waistWidth", Double.NaN).toFloat().takeIf { !it.isNaN() }
                    measurements["hipWidth"] = measurementsObj.optDouble("hipWidth", Double.NaN).toFloat().takeIf { !it.isNaN() }
                    
                    if (measurementsObj.has("armLength") && !measurementsObj.isNull("armLength")) {
                        measurements["armLength"] = measurementsObj.getDouble("armLength").toFloat()
                    } else {
                        measurements["armLength"] = null
                    }
                    
                    if (measurementsObj.has("legLength") && !measurementsObj.isNull("legLength")) {
                        measurements["legLength"] = measurementsObj.getDouble("legLength").toFloat()
                    } else {
                        measurements["legLength"] = null
                    }
                }
                
                return@withContext MeasurementResult(
                    referenceObjectPixels = referenceObjectPixels,
                    scaleFactor = scaleFactor,
                    measurements = measurements,
                    confidence = confidence,
                    notes = notes
                )
            } else {
                throw Exception("Could not parse measurement data from AI response")
            }
        } catch (e: Exception) {
            android.util.Log.e("GEMINI_SERVICE", "Measurement analysis failed: ${e.message}", e)
            throw e
        }
    }
}

data class MeasurementResult(
    val referenceObjectPixels: Float,
    val scaleFactor: Float,
    val measurements: Map<String, Float?>,
    val confidence: String,
    val notes: String
)
