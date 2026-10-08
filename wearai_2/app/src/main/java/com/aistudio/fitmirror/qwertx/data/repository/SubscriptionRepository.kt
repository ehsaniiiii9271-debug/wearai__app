package com.aistudio.fitmirror.qwertx.data.repository

import com.aistudio.fitmirror.qwertx.data.api.ActivateSubscriptionRequest
import com.aistudio.fitmirror.qwertx.data.api.ApiClient
import com.aistudio.fitmirror.qwertx.data.api.SubscriptionStatusResponse
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class SubscriptionRepository {
    private val api = ApiClient.api

    suspend fun getSubscriptionStatus(): Result<SubscriptionStatusResponse> {
        return withContext(Dispatchers.IO) {
            try {
                val response = api.getSubscriptionStatus()
                Result.success(response)
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }

    suspend fun activateSubscription(invoiceId: String, planId: String): Result<Boolean> {
        return withContext(Dispatchers.IO) {
            try {
                val response = api.activateSubscription(ActivateSubscriptionRequest(invoiceId, planId))
                Result.success(response.success)
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }
}
