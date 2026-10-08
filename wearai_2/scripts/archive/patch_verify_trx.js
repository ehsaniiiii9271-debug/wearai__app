const fs = require('fs');
const file = '/app/applet/app/src/main/java/com/example/ui/screens/TryOnViewModel.kt';
let code = fs.readFileSync(file, 'utf8');

const imports = `import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext`;

if (!code.includes('import okhttp3.OkHttpClient')) {
    code = code.replace('import androidx.lifecycle.ViewModel', imports + '\nimport androidx.lifecycle.ViewModel');
}

const oldFunc = `    fun processWalletPayment(walletAddress: String, planName: String) {
        viewModelScope.launch {
            _paymentUiState.value = PaymentUiState.CheckingPayment
            delay(3000)
            
            val uid = auth.currentUser?.uid
            if (uid != null) {
                val profile = userRepository.getUserProfile(uid)
                if (profile != null) {
                    val updatedProfile = profile.copy(
                        isSubscribed = true, 
                        freeUsesRemaining = 9999
                    )
                    userRepository.createUserProfile(updatedProfile)
                    _isSubscribed.value = true
                    _freeUsesRemaining.value = 9999
                }
            }
            _paymentUiState.value = PaymentUiState.PaymentSuccess
        }
    }`;

const newFunc = `    fun processWalletPayment(txHash: String, planName: String) {
        viewModelScope.launch {
            _paymentUiState.value = PaymentUiState.CheckingPayment
            
            val isValid = verifyTronTransaction(txHash, "TFqwmFURTMW6ksMZ6z8cWrpUUE3JbHMV8e")
            
            if (isValid) {
                val uid = auth.currentUser?.uid
                if (uid != null) {
                    val profile = userRepository.getUserProfile(uid)
                    if (profile != null) {
                        val updatedProfile = profile.copy(
                            isSubscribed = true, 
                            freeUsesRemaining = 9999
                        )
                        userRepository.createUserProfile(updatedProfile)
                        _isSubscribed.value = true
                        _freeUsesRemaining.value = 9999
                    }
                }
                _paymentUiState.value = PaymentUiState.PaymentSuccess
            } else {
                _paymentUiState.value = PaymentUiState.Error("Invalid or unconfirmed transaction. Please check the Hash and try again.")
            }
        }
    }

    private suspend fun verifyTronTransaction(txHash: String, expectedWallet: String): Boolean {
        return withContext(Dispatchers.IO) {
            try {
                val client = OkHttpClient()
                val request = Request.Builder()
                    .url("https://api.trongrid.io/v1/transactions/\$txHash/events")
                    .build()
                
                val response = client.newCall(request).execute()
                if (response.isSuccessful) {
                    val responseBody = response.body?.string()
                    if (responseBody != null) {
                        val json = JSONObject(responseBody)
                        val success = json.optBoolean("success", false)
                        if (success) {
                            val dataArray = json.optJSONArray("data")
                            if (dataArray != null && dataArray.length() > 0) {
                                for (i in 0 until dataArray.length()) {
                                    val event = dataArray.getJSONObject(i)
                                    val eventName = event.optString("event_name")
                                    val tokenInfo = event.optJSONObject("token_info")
                                    val result = event.optJSONObject("result")
                                    
                                    if (eventName == "Transfer" && tokenInfo != null && result != null) {
                                        val symbol = tokenInfo.optString("symbol")
                                        val toAddress = result.optString("to")
                                        
                                        // Check if it's USDT and sent to our wallet
                                        if (symbol == "USDT" && toAddress == expectedWallet) {
                                            // Here you could also check the "value" for the amount
                                            return@withContext true
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                false
            } catch (e: Exception) {
                e.printStackTrace()
                false
            }
        }
    }`;

code = code.replace(oldFunc, newFunc);
fs.writeFileSync(file, code);
