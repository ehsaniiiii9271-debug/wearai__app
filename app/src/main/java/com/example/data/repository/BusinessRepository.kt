package com.example.data.repository

import com.example.data.api.ApiClient
import com.example.data.api.RedeemCodeRequest
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class BusinessRepository {
    private val api = ApiClient.api

    suspend fun redeemBusinessCode(code: String): Result<Boolean> {
        return withContext(Dispatchers.IO) {
            try {
                val response = api.redeemBusinessCode(RedeemCodeRequest(code))
                Result.success(response.success)
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }
}
