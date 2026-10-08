package com.aistudio.fitmirror.qwertx.data.repository

import com.aistudio.fitmirror.qwertx.data.api.ApiClient
import com.aistudio.fitmirror.qwertx.data.api.OldRedeemCodeRequest
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class BusinessRepository {
    private val api = ApiClient.api

    suspend fun redeemBusinessCode(code: String): Result<Boolean> {
        return withContext(Dispatchers.IO) {
            try {
                val response = api.redeemBusinessCode(OldRedeemCodeRequest(code))
                Result.success(response.success)
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }
}
