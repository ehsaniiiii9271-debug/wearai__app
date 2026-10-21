package com.aistudio.fitmirror.qwertx.data.api

import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST

interface BackendApi {
    @POST("create-payment")
    suspend fun createPayment(@Body request: CreatePaymentRequest): CreatePaymentResponse

    @POST("check-payment")
    suspend fun checkPayment(@Body request: CheckPaymentRequest): CheckPaymentResponse

    @POST("activate-subscription")
    suspend fun activateSubscription(@Body request: ActivateSubscriptionRequest): BaseResponse

    @POST("redeem-business-code")
    suspend fun redeemBusinessCode(@Body request: OldRedeemCodeRequest): BaseResponse

    @GET("subscription-status")
    suspend fun getSubscriptionStatus(): SubscriptionStatusResponse

    @POST("api/tryon-free")
    suspend fun generateImage(@Body request: GenerateImageRequest): GenerateImageResponse
}