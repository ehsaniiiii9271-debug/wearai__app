package com.example.data.api

import android.util.Log
import com.google.firebase.auth.FirebaseAuth
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import com.squareup.moshi.Moshi
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import java.util.concurrent.TimeUnit

object ApiClient {
    // آدرس سرور ورسل شما
    private const val BASE_URL = "https://wearai-app.vercel.app/"

    private val authInterceptor = Interceptor { chain ->
        var request = chain.request()
        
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
            }
        }
        
        chain.proceed(request)
    }

    private val okHttpClient = OkHttpClient.Builder()
        .addInterceptor(authInterceptor)
        .connectTimeout(120, TimeUnit.SECONDS)
        .readTimeout(120, TimeUnit.SECONDS)
        .writeTimeout(120, TimeUnit.SECONDS)
        .retryOnConnectionFailure(true)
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
