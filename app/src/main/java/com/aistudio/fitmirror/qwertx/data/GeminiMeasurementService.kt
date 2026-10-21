package com.aistudio.fitmirror.qwertx.data

import android.content.Context
import android.graphics.Bitmap
import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.concurrent.TimeUnit

/**
 * نتیجه اندازه‌گیری هوش مصنوعی
 */
data class MeasurementResult(
    val referencePixelLength: Double,
    val scaleFactor: Double,
    val height: Double,
    val shoulder: Double,
    val chest: Double,
    val waist: Double,
    val hip: Double,
    val leg: Double,
    val confidence: String,
    val note: String
)

/**
 * سرویس ارتباط با Gemini API برای محاسبه سایز بدن بر اساس باتری/خط‌کش
 */
class GeminiMeasurementService(private val context: Context) {

    private val client = OkHttpClient.Builder()
        .connectTimeout(60, TimeUnit.SECONDS)
        .readTimeout(120, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .build()

    // خواندن کلید API به صورت امن
    private val apiKey: String by lazy {
        try {
            // 1. تلاش برای خواندن از Environment Variable (برای CI/CD)
            val sysEnv = System.getenv("GEMINI_API_KEY")
            if (!sysEnv.isNullOrEmpty()) return@lazy sysEnv

            // 2. تلاش برای خواندن از BuildConfig (تزریق شده توسط Gradle Secrets)
            val buildConfigKey = try {
                val clazz = Class.forName("com.aistudio.fitmirror.qwertx.BuildConfig")
                val field = clazz.getField("ENV_GEMINI_API_KEY")
                field.get(null) as? String ?: ""
            } catch (e: Exception) { "" }

            if (buildConfigKey.isNotEmpty() && buildConfigKey != "YOUR_GEMINI_API_KEY_HERE") {
                return@lazy buildConfigKey
            }

            // 3. تلاش برای خواندن از SharedPreferences (برای تست دستی در اپ)
            val prefs = context.getSharedPreferences("app_prefs", Context.MODE_PRIVATE)
            prefs.getString("gemini_api_key", "") ?: ""
        } catch (e: Exception) {
            ""
        }
    }

    /**
     * تحلیل تصویر و دریافت اندازه‌ها
     * @param bitmap عکس گرفته شده از دوربین
     * @param referenceType نوع شیء مرجع ("battery_aa" یا "ruler_30cm")
     */
    suspend fun analyzeImageForMeasurements(
        bitmap: Bitmap,
        referenceType: String
    ): Result<MeasurementResult> = analyzeWithPrompt(bitmap, buildPrompt(referenceType))

    suspend fun analyzeGarmentImageForMeasurements(
        bitmap: Bitmap,
        referenceType: String
    ): Result<MeasurementResult> = analyzeWithPrompt(bitmap, buildGarmentPrompt(referenceType))

    private suspend fun analyzeWithPrompt(bitmap: Bitmap, promptText: String): Result<MeasurementResult> = withContext(Dispatchers.IO) {
        try {
            if (apiKey.isEmpty()) {
                return@withContext Result.failure(Exception("Gemini API key is not configured. Add GEMINI_API_KEY to local.properties."))
            }

            val base64Image = bitmapToBase64(bitmap)
            val jsonBody = buildGeminiRequest(promptText, base64Image)

            // استفاده از مدل gemini-2.0-flash برای سرعت و دقت بالا
            val url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=$apiKey"

            val request = Request.Builder()
                .url(url)
                .post(jsonBody.toString().toRequestBody("application/json".toMediaType()))
                .build()

            val response = client.newCall(request).execute()
            val responseBody = response.body?.string()

            if (!response.isSuccessful || responseBody.isNullOrEmpty()) {
                return@withContext Result.failure(Exception("Could not reach the Gemini server: ${response.code} - ${response.message}"))
            }

            val textResponse = extractTextFromGeminiResponse(responseBody)
                ?: return@withContext Result.failure(Exception("Gemini returned an empty or invalid response."))

            val result = parseAiResponse(textResponse)
            Result.success(result)

        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    private fun bitmapToBase64(bitmap: Bitmap): String {
        val stream = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.JPEG, 80, stream)
        return Base64.encodeToString(stream.toByteArray(), Base64.NO_WRAP)
    }

    /**
     * ساخت پرامپت دقیق برای هوش مصنوعی (فقط باتری و خط‌کش)
     */
    private fun buildPrompt(referenceType: String): String {
        val refInfo = when (referenceType) {
            "battery_aa" -> "a standard AA battery (exactly 50.5mm long and 14.5mm wide)"
            "ruler_30cm" -> "a standard 30cm ruler (exactly 300mm long and approximately 30mm wide)"
            else -> "a standard AA battery (exactly 50.5mm long)"
        }

        return """
            You are a precise body measurement assistant. In this image there is a person holding $refInfo as a size reference.
            
            Your tasks:
            1. Find the reference object (battery or ruler) in the image and estimate its pixel length.
            2. Calculate the scale factor (pixels to centimeters) using the known real-world size of the reference object.
            3. Calculate these body measurements for the person in the image (in centimeters):
               - Height
               - Shoulder width
               - Chest circumference
               - Waist circumference
               - Hip circumference
               - Leg length
            
            Return ONLY a valid JSON object with no extra text before or after it:
            {
              "reference_pixel_length": 100.5,
              "scale_factor": 0.05,
              "measurements": {
                "height": 175.0,
                "shoulder": 45.0,
                "chest": 98.0,
                "waist": 82.0,
                "hip": 100.0,
                "leg": 105.0
              },
              "confidence": "high",
              "note": "Measurements calculated successfully using the reference object."
            }
        """.trimIndent()
    }

    private fun buildGarmentPrompt(referenceType: String): String {
        val reference = when (referenceType) {
            "ruler_30cm" -> "a standard 30cm ruler (exactly 300mm long)"
            else -> "a standard AA battery (exactly 50.5mm long)"
        }
        return """
            You are measuring a garment laid flat next to $reference. Use the visible reference object to estimate scale.
            Estimate the garment's chest circumference from the flat chest width (double the width across the garment at the underarm).
            Estimate waist circumference the same way from the garment's waist width. Return centimeters.
            Do not estimate a person's body measurements. If the garment or scale cannot be measured reliably, return 0 for that measurement.
            Return ONLY valid JSON in this format:
            {
              "reference_pixel_length": 100.0,
              "scale_factor": 0.05,
              "measurements": {
                "height": 0,
                "shoulder": 0,
                "chest": 96.0,
                "waist": 84.0,
                "hip": 0,
                "leg": 0
              },
              "confidence": "medium",
              "note": "Garment measurements estimated from the reference object."
            }
        """.trimIndent()
    }

    private fun buildGeminiRequest(prompt: String, base64Image: String): JSONObject {
        val imagePart = JSONObject().apply {
            put("inline_data", JSONObject().apply {
                put("mime_type", "image/jpeg")
                put("data", base64Image)
            })
        }
        val textPart = JSONObject().apply {
            put("text", prompt)
        }
        val parts = JSONArray().apply {
            put(imagePart)
            put(textPart)
        }
        val content = JSONObject().apply {
            put("parts", parts)
        }
        val contents = JSONArray().apply {
            put(content)
        }
        return JSONObject().apply {
            put("contents", contents)
        }
    }

    private fun extractTextFromGeminiResponse(responseBody: String): String? {
        return try {
            val json = JSONObject(responseBody)
            val candidates = json.getJSONArray("candidates")
            if (candidates.length() == 0) return null
            val content = candidates.getJSONObject(0).getJSONObject("content")
            val parts = content.getJSONArray("parts")
            for (i in 0 until parts.length()) {
                val part = parts.getJSONObject(i)
                if (part.has("text")) {
                    return part.getString("text")
                }
            }
            null
        } catch (e: Exception) {
            null
        }
    }

    private fun parseAiResponse(responseText: String): MeasurementResult {
        // تمیز کردن پاسخ (حذف ```json و ```)
        val jsonCleaned = responseText
            .replace("```json", "")
            .replace("```", "")
            .trim()

        try {
            val jsonObject = JSONObject(jsonCleaned)
            val measurementsObj = jsonObject.getJSONObject("measurements")

            return MeasurementResult(
                referencePixelLength = jsonObject.optDouble("reference_pixel_length", 0.0),
                scaleFactor = jsonObject.optDouble("scale_factor", 0.0),
                height = measurementsObj.optDouble("height", 0.0),
                shoulder = measurementsObj.optDouble("shoulder", 0.0),
                chest = measurementsObj.optDouble("chest", 0.0),
                waist = measurementsObj.optDouble("waist", 0.0),
                hip = measurementsObj.optDouble("hip", 0.0),
                leg = measurementsObj.optDouble("leg", 0.0),
                confidence = jsonObject.optString("confidence", "unknown"),
                note = jsonObject.optString("note", "")
            )
        } catch (e: Exception) {
            throw Exception("Could not parse the AI response. Raw reply: $jsonCleaned")
        }
    }
}