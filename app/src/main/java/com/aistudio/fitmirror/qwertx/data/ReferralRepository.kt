package com.aistudio.fitmirror.qwertx.data

import com.aistudio.fitmirror.qwertx.data.api.GenerateCodesRequest
import com.aistudio.fitmirror.qwertx.data.api.RedeemCodeRequest
import com.aistudio.fitmirror.qwertx.data.api.RetrofitClient
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.tasks.await

data class ReferralCode(
    val code: String = "",
    val creatorUid: String = "",
    val isUsed: Boolean = false,
    val usedByUid: String? = null,
    val usedByEmail: String? = null,
    val createdAt: Long = System.currentTimeMillis()
)

class ReferralRepository {

    data class GeneratedBatch(val codes: List<String>, val credits: Int?)

    suspend fun generateCodes(creatorUid: String, count: Int = 30): Result<GeneratedBatch> {
        return try {
            val user = FirebaseAuth.getInstance().currentUser
                ?: return Result.failure(Exception("Sign in as a seller to generate codes."))
            if (user.uid != creatorUid) return Result.failure(Exception("Seller account changed. Sign in again."))
            val token = user.getIdToken(false).await().token
                ?: return Result.failure(Exception("Could not verify seller account."))
            val resp = RetrofitClient.paymentApi.generateCodes(
                authorization = "Bearer $token",
                request = GenerateCodesRequest(count = count)
            )
            val body = resp.body()
            val codes = body?.codes.orEmpty()
            if (resp.isSuccessful && body?.success == true && codes.isNotEmpty()) {
                Result.success(GeneratedBatch(codes, body.credits))
            }
            else Result.failure(Exception(body?.error ?: resp.errorBody()?.string() ?: "Failed to generate codes."))
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun getGeneratedCodes(creatorUid: String): List<ReferralCode> {
        return try {
            val user = FirebaseAuth.getInstance().currentUser ?: return emptyList()
            if (user.uid != creatorUid) return emptyList()
            val token = user.getIdToken(false).await().token ?: return emptyList()
            val resp = RetrofitClient.paymentApi.listCodes("Bearer $token", creatorUid)
            val body = resp.body()
            if (resp.isSuccessful && body != null && body.success == true && body.codes != null) {
                body.codes.map { dto -> ReferralCode(code = dto.code, creatorUid = dto.creatorUid, isUsed = dto.isUsed, usedByUid = dto.usedByUid, usedByEmail = dto.usedByEmail, createdAt = dto.createdAt) }
            } else emptyList()
        } catch (e: Exception) {
            emptyList()
        }
    }

    suspend fun redeemCode(uid: String, code: String): Result<Boolean> {
        return try {
            val resp = RetrofitClient.paymentApi.redeemCode(RedeemCodeRequest(code = code, buyerUid = uid))
            val body = resp.body()
            if (resp.isSuccessful && body != null && body.success == true) Result.success(true)
            else Result.failure(Exception(body?.error ?: resp.errorBody()?.string() ?: "Failed to redeem code."))
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
}