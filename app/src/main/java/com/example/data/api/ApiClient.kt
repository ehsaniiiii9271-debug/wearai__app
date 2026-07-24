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

object ApiClient {
    // Replace with your deployed Cloudflare Worker URL
    private const val BASE_URL = "https://plain-art-d7b4.hastamesy.workers.dev/"

    private val authInterceptor = Interceptor { chain ->
        var request = chain.request()
        
        // Fetch the current Firebase user token synchronously
        val user = FirebaseAuth.getInstance().currentUser
        if (user != null) {
            val token = try {
                com.google.android.gms.tasks.Tasks.await(user.getIdToken(false)).token
            } catch (e: Exception) {
                Log.e("ApiClient", "Error fetching token: ${e.message}")
                null
            }

            if (token != null) {
                request = request.newBuilder()
                    .addHeader("Authorization", "Bearer $token")
                    .build()
            } else {
                throw java.io.IOException("Firebase ID token could not be fetched.")
            }
        } else {
            throw java.io.IOException("User is not logged in. currentUser is null.")
        }
        
        chain.proceed(request)
    }

    private val loggingInterceptor = HttpLoggingInterceptor().apply {
        level = HttpLoggingInterceptor.Level.BODY
    }

    private val okHttpClient = OkHttpClient.Builder()
        .addInterceptor(loggingInterceptor)
        .addInterceptor(authInterceptor)
        .connectTimeout(30, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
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
