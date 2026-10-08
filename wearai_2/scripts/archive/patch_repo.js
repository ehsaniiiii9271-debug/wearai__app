const fs = require('fs');

let repoCode = fs.readFileSync('app/src/main/java/com.aistudio.fitmirror.qwertx/data/repository/PaymentRepository.kt', 'utf8');

const createInvoiceFunc = `
    suspend fun createInvoice(planName: String, planPriceStr: String): Result<String> {
        return withContext(Dispatchers.IO) {
            try {
                val apiKey = com.aistudio.fitmirror.qwertx.BuildConfig.NOWPAYMENTS_API_KEY
                if (apiKey.isEmpty() || apiKey == "YOUR_API_KEY_HERE") {
                    throw Exception("NOWPAYMENTS_API_KEY is missing. Please add it to Secrets.")
                }
                
                val priceAmount = planPriceStr.replace(Regex("[^0-9.]"), "").toDoubleOrNull() ?: 10.0
                
                val jsonObject = org.json.JSONObject()
                jsonObject.put("price_amount", priceAmount)
                jsonObject.put("price_currency", "usd")
                jsonObject.put("order_id", "plan_\${System.currentTimeMillis()}")
                jsonObject.put("order_description", "Upgrade to \$planName")
                jsonObject.put("success_url", "https://nowpayments.io")
                jsonObject.put("cancel_url", "https://nowpayments.io")

                val requestBody = okhttp3.RequestBody.create(
                    okhttp3.MediaType.parse("application/json; charset=utf-8"),
                    jsonObject.toString()
                )

                val request = okhttp3.Request.Builder()
                    .url("https://api.nowpayments.io/v1/invoice")
                    .addHeader("x-api-key", apiKey)
                    .post(requestBody)
                    .build()

                val client = okhttp3.OkHttpClient()
                val response = client.newCall(request).execute()
                
                val responseBody = response.body()?.string() ?: ""
                if (!response.isSuccessful) {
                    throw Exception("Failed to create invoice: \${response.message()} - \$responseBody")
                }
                
                val responseJson = org.json.JSONObject(responseBody)
                val invoiceUrl = responseJson.getString("invoice_url")
                Result.success(invoiceUrl)
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }
`;

repoCode = repoCode.replace(
    'class PaymentRepository {',
    'class PaymentRepository {\n' + createInvoiceFunc
);

fs.writeFileSync('app/src/main/java/com.aistudio.fitmirror.qwertx/data/repository/PaymentRepository.kt', repoCode);
