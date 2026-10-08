package com.aistudio.fitmirror.qwertx.data

import com.aistudio.fitmirror.qwertx.data.api.BuyerMeasurementsRequest
import com.aistudio.fitmirror.qwertx.data.api.RetrofitClient
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.tasks.await

class BuyerMeasurementsRepository {
    suspend fun save(measurements: Map<String, Double>): Boolean {
        if (measurements.isEmpty()) return true
        return try {
            val user = FirebaseAuth.getInstance().currentUser ?: return false
            val token = user.getIdToken(false).await().token ?: return false
            val response = RetrofitClient.paymentApi.updateBuyerMeasurements(
                authorization = "Bearer $token",
                request = BuyerMeasurementsRequest(measurements)
            )
            response.isSuccessful && response.body()?.success == true
        } catch (_: Exception) {
            false
        }
    }
}