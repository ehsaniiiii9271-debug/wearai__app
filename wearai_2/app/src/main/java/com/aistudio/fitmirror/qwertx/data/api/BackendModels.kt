package com.aistudio.fitmirror.qwertx.data.api

import com.squareup.moshi.JsonClass

@JsonClass(generateAdapter = true)
data class CreatePaymentRequest(val plan_id: String)

@JsonClass(generateAdapter = true)
data class CreatePaymentResponse(
    val invoice_id: String,
    val payment_status: String,
    val wallet_address: String,
    val amount: Double,
    val currency: String,
    val network: String,
    val payment_url: String,
    val expiration_time: String
)

@JsonClass(generateAdapter = true)
data class CheckPaymentRequest(val invoice_id: String)

@JsonClass(generateAdapter = true)
data class CheckPaymentResponse(
    val invoice_id: String,
    val status: String
)

@JsonClass(generateAdapter = true)
data class ActivateSubscriptionRequest(
    val invoice_id: String,
    val plan_id: String
)

@JsonClass(generateAdapter = true)
data class OldRedeemCodeRequest(val code: String)

@JsonClass(generateAdapter = true)
data class BaseResponse(
    val success: Boolean,
    val message: String? = null
)

@JsonClass(generateAdapter = true)
data class SubscriptionStatusResponse(
    val status: String,
    val plan: String? = null,
    val expires_at: String? = null
)

@JsonClass(generateAdapter = true)
data class GenerateImageRequest(
    val userPhotoBase64: String,
    val clothingPhotosBase64: List<String>
)

@JsonClass(generateAdapter = true)
data class GenerateImageResponse(
    val success: Boolean,
    val imageBase64: String?,
    val error: String? = null
)
