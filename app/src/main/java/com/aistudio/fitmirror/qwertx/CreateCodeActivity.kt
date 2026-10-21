package com.aistudio.fitmirror.qwertx

import android.content.Intent
import android.os.Bundle
import android.util.Log
import android.widget.Button
import android.widget.EditText
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.IOException

class CreateCodeActivity : AppCompatActivity() {

    private lateinit var editCode: EditText
    private lateinit var btnConfirm: Button
    private var tempToken: String? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_create_code)

        tempToken = intent.getStringExtra("TEMP_TOKEN")
        if (tempToken.isNullOrBlank()) {
            Log.w("WearAI", "TEMP_TOKEN is missing or blank in CreateCodeActivity")
        }

        editCode = findViewById(R.id.editCode)
        btnConfirm = findViewById(R.id.btnConfirm)

        btnConfirm.setOnClickListener {
            val codeValue = editCode.text.toString().trim()
            if (codeValue.isEmpty()) {
                Toast.makeText(this, "Enter a code first", Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }

            sendCodeToSupabase(tempToken ?: "", codeValue)
        }
    }

    private fun sendCodeToSupabase(token: String, codeValue: String) {
        btnConfirm.isEnabled = false
        lifecycleScope.launch(Dispatchers.IO) {
            try {
                val client = OkHttpClient()
                val json = JSONObject().apply {
                    put("temp_token", token)
                    put("code_value", codeValue)
                    put("email", "guest@wearai.com")
                }

                val body = json.toString().toRequestBody("application/json; charset=utf-8".toMediaType())
                val anonKey = BuildConfig.SUPABASE_ANON_KEY

                val request = Request.Builder()
                    .url("https://xxdgdcfiplfgrctllkis.supabase.co/functions/v1/create-code")
                    .addHeader("Authorization", "Bearer $anonKey")
                    .addHeader("apikey", anonKey)
                    .addHeader("Content-Type", "application/json")
                    .post(body)
                    .build()

                val response = client.newCall(request).execute()
                val responseBody = response.body?.string() ?: ""

                withContext(Dispatchers.Main) {
                    btnConfirm.isEnabled = true
                    if (response.isSuccessful) {
                        Log.d("WearAI", "Code created")
                        Toast.makeText(this@CreateCodeActivity, "Code created", Toast.LENGTH_LONG).show()
                        val mainIntent = Intent(this@CreateCodeActivity, MainActivity::class.java).apply {
                            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
                        }
                        startActivity(mainIntent)
                        finish()
                    } else {
                        Log.e("WearAI", "Failed to create code: ${response.code} - $responseBody")
                        Toast.makeText(this@CreateCodeActivity, "Could not create the code: ${response.code}", Toast.LENGTH_LONG).show()
                    }
                }
            } catch (e: Exception) {
                withContext(Dispatchers.Main) {
                    btnConfirm.isEnabled = true
                    Log.e("WearAI", "Exception creating code", e)
                    Toast.makeText(this@CreateCodeActivity, "Error: ${e.localizedMessage}", Toast.LENGTH_LONG).show()
                }
            }
        }
    }
}
