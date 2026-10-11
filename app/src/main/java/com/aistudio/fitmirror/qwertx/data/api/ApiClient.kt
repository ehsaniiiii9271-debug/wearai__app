package com.aistudio.fitmirror.qwertx.data.api

import android.util.Log
import com.google.firebase.auth.FirebaseAuth
import com.squareup.moshi.Moshi
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import java.util.concurrent.TimeUnit

object ApiClient {
    // ورسل جدید خودت که کلید داخله
    private const val BASE_URL = "https://wearai-app.vercel.app/"

    private val authInterceptor = Interceptor { chain ->
        var request = chain.request()
        val user = FirebaseAuth.getInstance().currentUser
        if (user != null) {
            try {
                val token = com.google.android.gms.tasks.Tasks.await(user.getIdToken(false)).token
                if (token != null) {
                    request = request.newBuilder()
                        .addHeader("Authorization", "Bearer $token")
                        .build()
                }
            } catch (e: Exception) {
                Log.e("ApiClient", "Error fetching token: ${e.message}")
            }
        }
        chain.proceed(request)
    }

    private val loggingInterceptor = HttpLoggingInterceptor().apply {
        level = HttpLoggingInterceptor.Level.BODY
    }

    private val okHttpClient = OkHttpClient.Builder()
        .addInterceptor(loggingInterceptor)
        .addInterceptor(authInterceptor)
        .connectTimeout(60, TimeUnit.SECONDS)
        .readTimeout(120, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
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