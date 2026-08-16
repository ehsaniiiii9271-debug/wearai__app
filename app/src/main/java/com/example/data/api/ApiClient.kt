package com.example.data.api

import okhttp3.logging.HttpLoggingInterceptor
import android.util.Log
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.tasks.await
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import com.squareup.moshi.Moshi
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import java.util.concurrent.TimeUnit
import java.io.IOException

object ApiClient {
    // Replace with your deployed Cloudflare Worker URL
    private const val BASE_URL = "https://plain-art-d7b4.hastamesy.workers.dev/"

    // Interceptor that adds Firebase token if available. If token can't be fetched, proceed without Authorization header
    private val authInterceptor = Interceptor { chain ->
        var request = chain.request()

        try {
            val user = FirebaseAuth.getInstance().currentUser
            if (user != null) {
                val token = try {
                    // fetch token synchronously
                    com.google.android.gms.tasks.Tasks.await(user.getIdToken(false)).token
                } catch (e: Exception) {
                    Log.e("ApiClient", "Error fetching token: ${e.message}")
                    null
                }

                if (!token.isNullOrEmpty()) {
                    request = request.newBuilder()
                        .addHeader("Authorization", "Bearer $token")
                        .build()
                } else {
                    // No token available, proceed without auth header
                    Log.w("ApiClient", "Proceeding without Authorization header (token unavailable)")
                }
            } else {
                Log.w("ApiClient", "User is not logged in. Proceeding without Authorization header.")
            }
        } catch (e: Exception) {
            // Catch any unexpected error in the interceptor and proceed without breaking the request
            Log.e("ApiClient", "Auth interceptor error: ${e.message}")
        }

        chain.proceed(request)
    }

    // Retry interceptor: retries on network IOExceptions or 5xx server errors
    private class RetryInterceptor(private val maxRetries: Int = 3, private val retryDelayMillis: Long = 1000L) : Interceptor {
        override fun intercept(chain: Interceptor.Chain): okhttp3.Response {
            var attempt = 0
            var lastEx: IOException? = null
            var request = chain.request()
            while (attempt < maxRetries) {
                try {
                    val response = chain.proceed(request)
                    if (response.isSuccessful) return response
                    val code = response.code
                    if (code >= 500) {
                        response.close()
                        attempt++
                        try {
                            Thread.sleep(retryDelayMillis * attempt)
                        } catch (ie: InterruptedException) { /* ignore */ }
                        continue
                    }
                    return response
                } catch (e: IOException) {
                    lastEx = e
                    if (e.message?.contains("Connection closed by peer") == true && attempt < maxRetries - 1) {
                        attempt++
                        try {
                            Thread.sleep(retryDelayMillis * attempt)
                        } catch (ie: InterruptedException) { /* ignore */ }
                        continue
                    }
                    throw e
                }
            }
            throw lastEx ?: IOException("Unknown network error in RetryInterceptor")
        }
    }

    private val loggingInterceptor = HttpLoggingInterceptor().apply {
        level = HttpLoggingInterceptor.Level.BODY
    }

    private val okHttpClient = OkHttpClient.Builder()
        .addInterceptor(loggingInterceptor)
        .addInterceptor(authInterceptor)
        .addInterceptor(RetryInterceptor())
        .connectTimeout(120, TimeUnit.SECONDS)
        .readTimeout(120, TimeUnit.SECONDS)
        .writeTimeout(120, TimeUnit.SECONDS)
        .build()

    private val moshi = Moshi.Builder()
        .add(KotlinJsonAdapterFactory())
        .build()

    private val retrofit = Retrofit.Builder()
        .baseUrl(BASE_URL)
        .client(okHttpClient)
        .addConverterFactory(MoshiConverterFactory.create(moshi))
        .build()

    val api: BackendApi = retrofit.create(BackendApi::class.java)
}
