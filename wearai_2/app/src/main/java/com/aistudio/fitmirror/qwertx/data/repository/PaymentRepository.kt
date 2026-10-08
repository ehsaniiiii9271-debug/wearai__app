package com.aistudio.fitmirror.qwertx.data.repository

import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody

class PaymentRepository {

    suspend fun createInvoice(planName: String, planPriceStr: String): Result<String> {
        return withContext(Dispatchers.IO) {
            try {
                val apiKey = try { com.aistudio.fitmirror.qwertx.BuildConfig::class.java.getField("NOWPAYMENTS_API_KEY").get(null) as String } catch(e: Exception) { "" }
                if (apiKey.isEmpty() || apiKey == "YOUR_API_KEY_HERE") {
                    throw Exception("NOWPAYMENTS_API_KEY is missing. Please add it to Secrets.")
                }
                
                val priceAmount = planPriceStr.replace(Regex("[^0-9.]"), "").toDoubleOrNull() ?: 10.0
                
                val jsonObject = org.json.JSONObject()
                jsonObject.put("price_amount", priceAmount)
                jsonObject.put("price_currency", "usd")
                jsonObject.put("order_id", "plan_${System.currentTimeMillis()}")
                jsonObject.put("order_description", "Upgrade to $planName")
                jsonObject.put("success_url", "https://nowpayments.io")
                jsonObject.put("cancel_url", "https://nowpayments.io")

                val requestBody = jsonObject.toString().toRequestBody("application/json; charset=utf-8".toMediaType())

                val request = okhttp3.Request.Builder()
                    .url("https://api.nowpayments.io/v1/invoice")
                    .addHeader("x-api-key", apiKey)
                    .post(requestBody)
                    .build()

                val client = okhttp3.OkHttpClient()
                val response = client.newCall(request).execute()
                
                val responseBody = response.body?.string() ?: ""
                if (!response.isSuccessful) {
                    throw Exception("Failed to create invoice: ${response.message} - $responseBody")
                }
                
                val responseJson = org.json.JSONObject(responseBody)
                val invoiceUrl = responseJson.getString("invoice_url")
                Result.success(invoiceUrl)
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }

    private val firestore by lazy { FirebaseFirestore.getInstance() }
    private val auth by lazy { FirebaseAuth.getInstance() }
    
    suspend fun submitPaymentClaim(planName: String, planPrice: String, txHash: String): Result<Boolean> {
        return withContext(Dispatchers.IO) {
            try {
                val user = auth.currentUser ?: throw Exception("Please log in first to confirm payment.")
                val uid = user.uid
                val email = user.email ?: "Unknown Email"
                
                val claimData = hashMapOf(
                    "email" to email,
                    "uid" to uid,
                    "plan_name" to planName,
                    "plan_price" to planPrice,
                    "tx_hash" to txHash,
                    "timestamp" to System.currentTimeMillis(),
                    "status" to "pending"
                )
                
                kotlinx.coroutines.withTimeout(10000) {
                    firestore.collection("payment_claims").add(claimData).await()
                }
                Result.success(true)
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }
}
