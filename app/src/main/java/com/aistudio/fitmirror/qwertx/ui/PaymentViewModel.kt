package com.aistudio.fitmirror.qwertx.ui

import com.aistudio.fitmirror.qwertx.data.AdminHelper
import com.aistudio.fitmirror.qwertx.data.SellerProvisioning
import com.google.firebase.auth.FirebaseAuth
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.aistudio.fitmirror.qwertx.data.AppConfig
import com.aistudio.fitmirror.qwertx.data.api.AdminCreditsRequest
import com.aistudio.fitmirror.qwertx.data.api.PaymentRequest
import com.aistudio.fitmirror.qwertx.data.api.RetrofitClient
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

sealed class PaymentFlowState {
    object Idle : PaymentFlowState()
    object Creating : PaymentFlowState()
    data class WaitingForPayment(
        val orderId: String,
        val payAddress: String,
        val payAmount: Double,
        val payCurrency: String,
        val priceAmount: String
    ) : PaymentFlowState()
    data class Success(val code: String? = null) : PaymentFlowState()
    data class Error(val message: String) : PaymentFlowState()
}

class PaymentViewModel : ViewModel() {

    private val _flowState = MutableStateFlow<PaymentFlowState>(PaymentFlowState.Idle)
    val flowState: StateFlow<PaymentFlowState> = _flowState.asStateFlow()

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading.asStateFlow()

    private val _sellerPublicKey = MutableStateFlow<String?>(null)
    val sellerPublicKey: StateFlow<String?> = _sellerPublicKey.asStateFlow()

    private var pollingJob: Job? = null

    fun createPayment(
        context: Context,
        amount: String,
        packId: String = "",
        uid: String = "",
        payCurrency: String = "usdttrc20",
        currency: String = "usd"
    ) {
        pollingJob?.cancel()
        _isLoading.value = true
        _flowState.value = PaymentFlowState.Creating

        // ✅ ادمین: پرداخت شبیه‌سازی + اعتبار واقعی اضافه شود
        if (AdminHelper.isCurrentUserAdmin()) {
            viewModelScope.launch {
                try {
                    delay(1500)
                    val user = FirebaseAuth.getInstance().currentUser
                        ?: throw IllegalStateException("Sign in as an admin to use this option.")
                    val uid = user.uid
                    // Goes through the API: Firestore rules refuse a client-side
                    // credit increase, which is what this transaction used to do.
                    val token = user.getIdToken(false).await().token
                        ?: throw IllegalStateException("Could not verify your account.")
                    val response = RetrofitClient.paymentApi.adminAddTestCredits(
                        "Bearer $token",
                        AdminCreditsRequest(pack_id = packId)
                    )
                    if (!response.isSuccessful || response.body()?.success != true) {
                        throw IllegalStateException(response.body()?.error ?: "Could not add admin credits.")
                    }

                    if (packId == "buyer_code_7") {
                        // Buyer renewal pack: the server minted a fresh code and
                        // added 10 try-ons. No seller profile, no public key.
                        _flowState.value = PaymentFlowState.Success(code = response.body()?.buyerCode)
                    } else {
                        _sellerPublicKey.value = SellerProvisioning.ensurePublicKey(uid, null)
                        _flowState.value = PaymentFlowState.Success()
                    }
                } catch (error: Exception) {
                    _flowState.value = PaymentFlowState.Error(error.localizedMessage ?: "Could not add admin credits.")
                } finally {
                    _isLoading.value = false
                }
            }
            return
        }

        viewModelScope.launch {
            try {
                val orderId = "ORD_" + System.currentTimeMillis()
                Log.d("PAYMENT_DEBUG", "orderId=$orderId  packId=$packId  uid=$uid  payCurrency=$payCurrency")

                val response = RetrofitClient.paymentApi.createPayment(
                    PaymentRequest(
                        price_amount = amount,
                        price_currency = currency,
                        pay_currency = payCurrency,
                        order_id = orderId,
                        uid = uid,
                        pack_id = packId
                    )
                )

                Log.d("PAYMENT_DEBUG", "Code: ${response.code()} Body: ${response.body()}")

                if (response.isSuccessful && response.body() != null) {
                    val body = response.body()!!
                    val payAddress = body.pay_address
                    val payAmount = body.pay_amount
                    val payUrl = body.payment_url ?: body.invoice_url

                    if (payUrl != null) {
                        try {
                            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(payUrl)))
                        } catch (_: Exception) {}
                    }

                    val addressToShow = payAddress ?: payUrl
                    if (addressToShow != null) {
                        _flowState.value = PaymentFlowState.WaitingForPayment(
                            orderId = orderId,
                            payAddress = addressToShow,
                            payAmount = payAmount ?: 0.0,
                            payCurrency = body.pay_currency ?: payCurrency,
                            priceAmount = amount
                        )
                        startPolling(orderId, packId)
                    } else {
                        _flowState.value = PaymentFlowState.Error("Payment info not received")
                    }
                } else {
                    val err = response.errorBody()?.string() ?: response.message()
                    _flowState.value = PaymentFlowState.Error(err)
                }
            } catch (e: Exception) {
                Log.e("PAYMENT_DEBUG", "Exception", e)
                _flowState.value = PaymentFlowState.Error(e.message ?: "Network error")
            } finally {
                _isLoading.value = false
            }
        }
    }

    private fun startPolling(orderId: String, packId: String = "") {
        pollingJob?.cancel()
        pollingJob = viewModelScope.launch {
            val maxAttempts = 120
            var attempts = 0
            while (attempts < maxAttempts) {
                delay(5000)
                attempts++
                try {
                    val resp = RetrofitClient.paymentApi.checkPayment(orderId)
                    if (resp.isSuccessful && resp.body() != null) {
                        if (resp.body()!!.paid == true) {
                            val body = resp.body()!!
                            if (packId == "buyer_code_7") {
                                // Buyer renewal pack: the fresh code comes back in
                                // the payment status; no seller provisioning.
                                _flowState.value = PaymentFlowState.Success(code = body.code)
                            } else {
                                val uid = FirebaseAuth.getInstance().currentUser?.uid
                                _sellerPublicKey.value = uid?.let { SellerProvisioning.ensurePublicKey(it, orderId) }
                                _flowState.value = PaymentFlowState.Success()
                            }
                            return@launch
                        }
                    }
                } catch (e: Exception) {
                    Log.e("PAYMENT_DEBUG", "poll error", e)
                }
            }
            _flowState.value = PaymentFlowState.Error("Payment timeout. Contact support if you paid.")
        }
    }

    fun reset() {
        pollingJob?.cancel()
        _sellerPublicKey.value = null
        _flowState.value = PaymentFlowState.Idle
    }

    override fun onCleared() {
        super.onCleared()
        pollingJob?.cancel()
    }
}