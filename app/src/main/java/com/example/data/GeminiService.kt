package com.example.data

import android.graphics.Bitmap
import android.graphics.BitmapFactory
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
import java.io.ByteArrayOutputStream
import java.io.IOException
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
        .connectTimeout(120, TimeUnit.SECONDS)
        .readTimeout(120, TimeUnit.SECONDS)
        .writeTimeout(120, TimeUnit.SECONDS)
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

    private fun stripDataPrefix(base64: String): String {
        val idx = base64.indexOf("base64,")
        return if (idx >= 0) base64.substring(idx + 7) else base64
    }

    private fun resizeBase64Image(base64: String, maxDim: Int = 1024, quality: Int = 85): String {
        return try {
            val clean = stripDataPrefix(base64)
            val bytes = Base64.decode(clean, Base64.DEFAULT)
            val options = BitmapFactory.Options()
            options.inJustDecodeBounds = true
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
            var width = options.outWidth
            var height = options.outHeight
            if (width <= 0 || height <= 0) return clean

            var scale = 1.0
            if (width > maxDim || height > maxDim) {
                scale = if (width >= height) maxDim.toDouble() / width else maxDim.toDouble() / height
            }

            if (scale >= 0.999) return clean // no resize needed

            // decode full bitmap
            val full = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
            val newW = (width * scale).toInt()
            val newH = (height * scale).toInt()
            val resized = Bitmap.createScaledBitmap(full, newW, newH, true)
            val baos = ByteArrayOutputStream()
            resized.compress(Bitmap.CompressFormat.JPEG, quality, baos)
            val compressed = baos.toByteArray()
            Base64.encodeToString(compressed, Base64.NO_WRAP)
        } catch (e: Exception) {
            // If anything fails, return original (without data: prefix)
            try {
                stripDataPrefix(base64)
            } catch (e2: Exception) {
                base64
            }
        }
    }

    private suspend fun callGeminiImageGenerationWithRetries(
        model: String,
        apiKey: String,
        userPhotoBase64: String,
        clothingPhotosBase64: List<String>,
        maxRetries: Int = 3
    ): String? {
        var attempt = 0
        var lastErr: Exception? = null
        while (attempt < maxRetries) {
            attempt++
            try {
                // Prepare payload using inlineData parts
                val json = JSONObject()
                val contentsArray = org.json.JSONArray()
                val contentObj = org.json.JSONObject()
                val partsArray = org.json.JSONArray()

                // 1. Text prompt - concise prompt instructing Gemini/Imagen
                val promptText = "This is a virtual try-on request. Dress the person in the first image with the clothing items from the subsequent images. Generate a clean, photorealistic, highly-detailed image showing the person wearing the clothes. Return image data in inlineData as base64 JPEG."
                val textPart = org.json.JSONObject()
                textPart.put("text", promptText)
                partsArray.put(textPart)

                // 2. User image (resized)
                val userClean = resizeBase64Image(userPhotoBase64, 1024)
                val userImagePart = org.json.JSONObject()
                val userInlineData = org.json.JSONObject()
                userInlineData.put("mimeType", "image/jpeg")
                userInlineData.put("data", userClean)
                userImagePart.put("inlineData", userInlineData)
                partsArray.put(userImagePart)

                // 3. Clothing images (resized)
                for (clothBase64 in clothingPhotosBase64) {
                    val clothClean = resizeBase64Image(clothBase64, 1024)
                    val clothPart = org.json.JSONObject()
                    val clothInlineData = org.json.JSONObject()
                    clothInlineData.put("mimeType", "image/jpeg")
                    clothInlineData.put("data", clothClean)
                    clothPart.put("inlineData", clothInlineData)
                    partsArray.put(clothPart)
                }

                contentObj.put("parts", partsArray)
                contentsArray.put(contentObj)
                json.put("contents", contentsArray)

                // generationConfig
                val generationConfig = org.json.JSONObject()
                val imageConfig = org.json.JSONObject()
                imageConfig.put("aspectRatio", "3:4")
                imageConfig.put("imageSize", "1K")
                generationConfig.put("imageConfig", imageConfig)

                val responseModalities = org.json.JSONArray()
                responseModalities.put("IMAGE")
                responseModalities.put("TEXT")
                generationConfig.put("responseModalities", responseModalities)

                json.put("generationConfig", generationConfig)

                val requestBody = RequestBody.create("application/json".toMediaType(), json.toString())
                val url = "https://generativelanguage.googleapis.com/v1beta/models/$model:generateContent?key=$apiKey"
                val request = Request.Builder()
                    .url(url)
                    .post(requestBody)
                    .build()

                val resp = client.newCall(request).execute()
                val responseString = resp.body?.string() ?: ""

                if (!resp.isSuccessful) {
                    val code = resp.code
                    resp.close()
                    if (code >= 500 && attempt < maxRetries) {
                        // Server error, retry after backoff
                        val backoff = 1000L * attempt
                        kotlinx.coroutines.delay(backoff)
                        continue
                    }
                    throw IOException("Gemini API error ($code): $responseString")
                }

                // parse response JSON to find inline image data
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
                                    return data
                                }
                            }
                        }
                    }
                }

                // Fallback: sometimes image comes in "image" field or data URIs
                val imageField = respJson.optString("image", "")
                if (imageField.isNotEmpty()) return imageField

                throw IOException("Could not find generated image in Gemini response: $responseString")
            } catch (e: Exception) {
                lastErr = e
                // Retry on network errors or server-side errors
                if (e is IOException || e.message?.contains("Connection closed by peer") == true || (e.message?.contains("500") == true)) {
                    if (attempt < maxRetries) {
                        val backoff = 1000L * attempt
                        kotlinx.coroutines.delay(backoff)
                        continue
                    }
                }
                break
            }
        }
        // if we get here, fail with last error
        lastErr?.let { throw it }
        return null
    }

    suspend fun generateTryOn(
        userPhotoBase64: String,
        clothingPhotosBase64: List<String>,
        apiKeyOverride: String? = null
    ): String? = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
        val geminiKey = apiKeyOverride ?: run {
            val sysEnv = System.getenv("GEMINI_API_KEY")
            if (!sysEnv.isNullOrEmpty()) sysEnv else BuildConfig.GEMINI_API_KEY
        }

        if (geminiKey.isNullOrEmpty()) {
            throw IllegalStateException("GEMINI_API_KEY is not configured")
        }

        // Prefer imagen/gemini-2.5-flash for image generation. Try imagen first, then gemini-2.5-flash.
        val imagenModel = "imagen-1"
        val flashModel = "gemini-2.5-flash"

        // Try imagen (if available) then fallback to gemini-2.5-flash
        val modelsToTry = listOf(imagenModel, flashModel)
        var lastErr: Exception? = null
        for (model in modelsToTry) {
            try {
                val result = callGeminiImageGenerationWithRetries(model, geminiKey, userPhotoBase64, clothingPhotosBase64)
                if (!result.isNullOrEmpty()) return@withContext result
            } catch (e: Exception) {
                lastErr = e
                // try next model
            }
        }
        throw lastErr ?: Exception("Image generation failed for unknown reason")
    }

    suspend fun generateSdxlPrompt(userPhotoBase64: String, clothingPhotosBase64: List<String>): String {
        // Keep a lightweight prompt generator using Gemini text API (gemini-2.5) if available
        val sysEnv = System.getenv("GEMINI_API_KEY")
        val geminiKey = if (!sysEnv.isNullOrEmpty()) sysEnv else BuildConfig.GEMINI_API_KEY
        if (geminiKey.isNullOrEmpty()) return "Professional fashion studio photography, realistic portrait of a person wearing stylish clothing, highly detailed, 8k."

        try {
            // Use Gemini content generate endpoint for text by calling the gemini model with only text part
            val requestJson = JSONObject()
            val contentsArray = org.json.JSONArray()
            val contentObj = org.json.JSONObject()
            val partsArray = org.json.JSONArray()
            val promptText = "Analyze these images. The first image is a person. The others are clothing items. Generate a highly detailed prompt for an image model to show this person wearing ALL these clothing items. Describe the person's features (hair, face, skin) and the clothes (style, color, material). Professional fashion studio photography, photorealistic, 8k. ONLY return the final prompt text."
            val textPart = org.json.JSONObject()
            textPart.put("text", promptText)
            partsArray.put(textPart)
            contentObj.put("parts", partsArray)
            contentsArray.put(contentObj)
            requestJson.put("contents", contentsArray)

            val requestBody = RequestBody.create("application/json".toMediaType(), requestJson.toString())
            val url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=$geminiKey"
            val request = Request.Builder().url(url).post(requestBody).build()
            val resp = client.newCall(request).execute()
            val responseString = resp.body?.string() ?: ""
            if (!resp.isSuccessful) {
                throw IOException("Gemini text API error (${resp.code}): $responseString")
            }
            // Try to extract text from candidates
            val respJson = org.json.JSONObject(responseString)
            val candidates = respJson.optJSONArray("candidates")
            if (candidates != null && candidates.length() > 0) {
                val content = candidates.getJSONObject(0).optJSONObject("content")
                val parts = content?.optJSONArray("parts")
                if (parts != null) {
                    for (i in 0 until parts.length()) {
                        val part = parts.getJSONObject(i)
                        val text = part.optString("text", "").trim()
                        if (text.isNotEmpty()) return text
                    }
                }
            }
        } catch (e: Exception) {
            // ignore and fallback
        }

        return "Professional fashion studio photography, realistic portrait of a person wearing stylish clothing, highly detailed, 8k."
    }

    suspend fun verifyScreenshot(photoBase64: String): retrofit2.Response<ResponseBody>? = null
}
