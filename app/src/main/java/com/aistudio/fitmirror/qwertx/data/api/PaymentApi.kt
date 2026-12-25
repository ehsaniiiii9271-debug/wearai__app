package com.aistudio.fitmirror.qwertx.data.api

import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.POST
import retrofit2.http.Query

interface PaymentApi {
    @POST("/api")
    suspend fun createPayment(@Body request: PaymentRequest): Response<PaymentResponse>

    @GET("/api/check-payment")
    suspend fun checkPayment(@Query("order_id") orderId: String): Response<PaymentStatus>

    @POST("/api/generate-code")
    suspend fun generateCodes(
        @Header("Authorization") authorization: String,
        @Body request: GenerateCodesRequest
    ): Response<GenerateCodesResponse>

    @GET("/api/list-codes")
    suspend fun listCodes(
        @Header("Authorization") authorization: String,
        @Query("uid") uid: String
    ): Response<ListCodesResponse>

    // The public buyer link (/r?pk=...) doubles as the status endpoint when asked
    // for JSON, so the dashboard can show how full the link's batch is.
    @GET("/r")
    suspend fun linkStatus(
        @Query("pk") publicKey: String,
        @Query("format") format: String
    ): Response<LinkStatusResponse>

    @POST("/api/redeem-code")
    suspend fun redeemCode(@Body request: RedeemCodeRequest): Response<RedeemCodeResponse>

    @GET("/api/pending")
    suspend fun getBuyerPending(@Query("token") token: String): Response<BuyerPendingResponse>

    @POST("/api/register")
    suspend fun registerBuyer(@Body request: BuyerRegistrationRequest): Response<BuyerRegistrationResponse>

    @POST("/api/buyer-measurements")
    suspend fun updateBuyerMeasurements(@Header("Authorization") authorization: String, @Body request: BuyerMeasurementsRequest): Response<BuyerMeasurementsResponse>

    @POST("/api/seller-provision")
    suspend fun provisionSeller(@Header("Authorization") authorization: String, @Body request: SellerProvisionRequest): Response<SellerProvisionResponse>

    @POST("/api/match-customers")
    suspend fun matchCustomers(@Header("Authorization") authorization: String, @Body request: MatchCustomersRequest): Response<MatchCustomersResponse>

    @POST("/api/send-campaign")
    suspend fun sendCampaign(@Header("Authorization") authorization: String, @Body request: SendCampaignRequest): Response<SendCampaignResponse>

    @GET("/api/customers")
    suspend fun customers(@Header("Authorization") authorization: String): Response<CustomersResponse>

    @POST("/api/seller-follow")
    suspend fun markSellerFollowed(@Header("Authorization") authorization: String, @Body request: SellerFollowRequest): Response<SellerFollowResponse>

    @POST("/api/seller-social")
    suspend fun saveSellerSocial(@Header("Authorization") authorization: String, @Body request: SellerSocialRequest): Response<SellerSocialResponse>

    // Admin-only test top-up. Goes through the API because Firestore rules no
    // longer let a client raise its own `credits`.
    // Server-side answer to "am I an admin"; the allowlist is a Firestore doc.
    @GET("/api/whoami")
    suspend fun whoAmI(@Header("Authorization") authorization: String): Response<WhoAmIResponse>

    @POST("/api/admin-add-test-credits")
    suspend fun adminAddTestCredits(@Header("Authorization") authorization: String, @Body request: AdminCreditsRequest): Response<AdminCreditsResponse>
}

data class WhoAmIResponse(val isAdmin: Boolean? = null, val error: String? = null)
data class AdminCreditsRequest(val pack_id: String = "")
data class AdminCreditsResponse(val success: Boolean? = null, val credits: Int? = null, val buyerCode: String? = null, val error: String? = null)

data class SellerFollowRequest(val followed: Boolean = true)
data class SellerFollowResponse(val success: Boolean? = null, val followedWearAi: Boolean? = null, val error: String? = null)
data class SellerSocialRequest(val platform: String = "", val handle: String = "")
data class SellerSocialResponse(val success: Boolean? = null, val handle: String? = null, val error: String? = null)

data class CustomersResponse(
    val success: Boolean? = null,
    val count: Int? = null,
    val error: String? = null
)

data class PaymentRequest(
    val price_amount: String,
    val price_currency: String,
    val pay_currency: String,
    val order_id: String,
    val uid: String = "",
    val pack_id: String = ""
)

data class PaymentResponse(
    val payment_url: String?,
    val invoice_url: String?,
    val payment_id: String?,
    val pay_address: String?,
    val pay_amount: Double?,
    val pay_currency: String?,
    val order_id: String?,
    val error: String?
)

data class PaymentStatus(
    val status: String?,
    val paid: Boolean?,
    val credited: Boolean?,
    // Buyer renewal pack: the fresh code minted when the $7 order is settled.
    val code: String? = null
)

data class GenerateCodesRequest(val count: Int = 30)
data class GenerateCodesResponse(
    val success: Boolean? = null,
    val codes: List<String>? = null,
    val count: Int? = null,
    // Balance after the deduction, written in the same transaction server-side.
    val credits: Int? = null,
    val error: String? = null
)

data class ListCodesResponse(val success: Boolean? = null, val codes: List<ReferralCodeDto>? = null, val error: String? = null)

data class LinkStatusResponse(
    val success: Boolean? = null,
    val sellerName: String? = null,
    val openCodes: Int? = null,
    val totalRemaining: Int? = null,
    val batchSize: Int? = null,
    val error: String? = null
)
data class ReferralCodeDto(
    val code: String = "",
    val creatorUid: String = "",
    val isUsed: Boolean = false,
    val usedByUid: String? = null,
    // Set when the buyer redeemed the code, so the seller can see who took it.
    val usedByEmail: String? = null,
    val createdAt: Long = 0L
)

data class RedeemCodeRequest(val code: String, val buyerUid: String)
data class RedeemCodeResponse(
    val success: Boolean? = null,
    val freeUsesAdded: Int? = null,
    val freeUsesRemaining: Int? = null,
    val error: String? = null
)

data class BuyerPendingResponse(
    val success: Boolean? = null,
    val sellerName: String? = null,
    val code: String? = null,
    val expiresAt: String? = null,
    val error: String? = null
)

data class BuyerRegistrationRequest(
    val email: String,
    val password: String,
    val token: String,
    val body_measurements: Map<String, Double> = emptyMap(),
    val consent_email: Boolean = false
)

data class BuyerRegistrationResponse(
    val success: Boolean? = null,
    val buyerId: String? = null,
    val sellerName: String? = null,
    val error: String? = null
)

data class BuyerMeasurementsRequest(val body_measurements: Map<String, Double>)
data class BuyerMeasurementsResponse(val success: Boolean? = null, val stored: Boolean? = null, val error: String? = null)

data class SellerProvisionRequest(val public_key: String, val order_id: String? = null)
data class SellerProvisionResponse(val success: Boolean? = null, val sellerId: String? = null, val codesAdded: Int? = null, val publicKey: String? = null, val error: String? = null)
data class MatchCustomersRequest(val garment_size: Map<String, Double>? = null, val photo_url: String? = null)
data class MatchCustomersResponse(val success: Boolean? = null, val garmentId: String? = null, val matchCount: Int? = null, val error: String? = null)
data class SendCampaignRequest(
    val garment_id: String = "",
    // Set when the app skips the measurement step and sends the uploaded photo
    // straight through. garment_id is kept for older builds still in the wild.
    val photo_url: String? = null,
    val promo_text: String = ""
)
data class SendCampaignResponse(val success: Boolean? = null, val sentCount: Int? = null, val error: String? = null)