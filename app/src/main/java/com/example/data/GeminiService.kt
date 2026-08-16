package com.example.data
import kotlinx.coroutines.delay

import android.util.Base64
import com.example.BuildConfig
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
        android.util.Log.d("GEMINI_SERVICE", "Compressing images to fit Vercel payload limit...")
        
        fun compressB64(originalB64: String): String {
            return try {
                val clean = if (originalB64.contains("base64,")) originalB64.substringAfter("base64,") else originalB64
                val bytes = android.util.Base64.decode(clean, android.util.Base64.DEFAULT)
                val bitmap = android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return clean
                
                // ریسایز به حداکثر سایز استاندارد 1024px
                val maxDim = 1024
                val ratio = Math.min(maxDim.toFloat() / bitmap.width, maxDim.toFloat() / bitmap.height)
                val newWidth = if (ratio < 1f) (bitmap.width * ratio).toInt() else bitmap.width
                val newHeight = if (ratio < 1f) (bitmap.height * ratio).toInt() else bitmap.height
                
                val scaled = if (ratio < 1f) android.graphics.Bitmap.createScaledBitmap(bitmap, newWidth, newHeight, true) else bitmap
                
                val stream = java.io.ByteArrayOutputStream()
                scaled.compress(android.graphics.Bitmap.CompressFormat.JPEG, 80, stream)
                val compressedBytes = stream.toByteArray()
                android.util.Base64.encodeToString(compressedBytes, android.util.Base64.NO_WRAP)
            } catch (e: Exception) {
                originalB64
            }
        }

        val compressedUserPhoto = compressB64(userPhotoBase64)
        val compressedClothingPhotos = clothingPhotosBase64.map { compressB64(it) }

        try {
            val request = com.aistudio.fitmirror.qwertx.data.api.GenerateImageRequest(
                userPhotoBase64 = compressedUserPhoto,
                clothingPhotosBase64 = compressedClothingPhotos
            )
            val response = com.aistudio.fitmirror.qwertx.data.api.ApiClient.api.generateImage(request)
            if (response.success && !response.imageBase64.isNullOrEmpty()) {
                response.imageBase64
            } else {
                throw Exception(response.error ?: "خطا در تولید تصویر")
            }
        } catch (e: Exception) {
            android.util.Log.e("GEMINI_SERVICE", "Backend try-on failed: ${e.message}", e)
            throw e
        }
    }
