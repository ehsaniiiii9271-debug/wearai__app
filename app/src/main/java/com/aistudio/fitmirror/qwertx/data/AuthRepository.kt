package com.aistudio.fitmirror.qwertx.data

import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.AuthCredential
import com.google.firebase.auth.PhoneAuthCredential
import com.google.firebase.auth.PhoneAuthOptions
import com.google.firebase.auth.PhoneAuthProvider
import kotlinx.coroutines.tasks.await
import java.util.concurrent.TimeUnit
import android.app.Activity
import android.util.Log

class AuthRepository {
    private val auth: FirebaseAuth by lazy { FirebaseAuth.getInstance() }

    suspend fun signInWithGoogleCredential(credential: AuthCredential): Result<Boolean> {
        return try {
            auth.signInWithCredential(credential).await()
            Result.success(true)
        } catch (e: Exception) {
            Log.e("AUTH_ERROR", "Google Sign-In failed: ${e.message}")
            Result.failure(e)
        }
    }

    fun sendVerificationCode(
        phoneNumber: String,
        activity: Activity,
        callbacks: PhoneAuthProvider.OnVerificationStateChangedCallbacks
    ) {
        val options = PhoneAuthOptions.newBuilder(auth)
            .setPhoneNumber(phoneNumber)
            .setTimeout(60L, TimeUnit.SECONDS)
            .setActivity(activity)
            .setCallbacks(callbacks)
            .build()
        PhoneAuthProvider.verifyPhoneNumber(options)
    }

    suspend fun signInWithCredential(credential: PhoneAuthCredential): Boolean {
        return try {
            auth.signInWithCredential(credential).await()
            true
        } catch (e: Exception) {
            Log.e("AUTH_ERROR", "Phone Sign-In failed: ${e.message}")
            false
        }
    }

    suspend fun logInWithEmail(email: String, pass: String): Result<Unit> {
        return try {
            auth.signInWithEmailAndPassword(email, pass).await()
            Log.d("AUTH_SUCCESS", "Logged in successfully: $email")
            Result.success(Unit)
        } catch (e: Exception) {
            Log.e("AUTH_ERROR", "Log In FAILED for $email. Reason: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun signUpWithEmail(email: String, pass: String, name: String? = null): Result<Unit> {
        val trimmedEmail = email.trim().lowercase()
        return try {
            Log.d("DEBUG_SIGNUP", "Starting signup for: $trimmedEmail")
            
            // 🔍 1. اول چک می‌کنیم آیا این ایمیل از قبل وجود دارد (Manual Check)
            val methods = auth.fetchSignInMethodsForEmail(trimmedEmail).await()
            if (methods.signInMethods != null && methods.signInMethods!!.isNotEmpty()) {
                Log.w("DEBUG_SIGNUP", "Email already registered (Manual Check): $trimmedEmail")
                return Result.failure(Exception("This email is already registered. Please use the Log In tab with your password."))
            }

            // 🚀 2. تلاش برای ساخت کاربر جدید
            val authResult = auth.createUserWithEmailAndPassword(trimmedEmail, pass).await()
            val user = authResult.user

            if (name != null && user != null) {
                try {
                    val profileUpdates = com.google.firebase.auth.UserProfileChangeRequest.Builder()
                        .setDisplayName(name).build()
                    user.updateProfile(profileUpdates).await()
                } catch (e: Exception) {
                    Log.w("DEBUG_SIGNUP", "Profile update failed: ${e.message}")
                }
            }

            try {
                val firestore = com.google.firebase.firestore.FirebaseFirestore.getInstance()
                val uid = user?.uid ?: ""

                firestore.collection("sellers").document(trimmedEmail).set(mapOf(
                    "email" to trimmedEmail, "name" to (name ?: "User"), "credits" to 100, "totalCodes" to 0,
                    "createdAt" to com.google.firebase.firestore.FieldValue.serverTimestamp()
                )).await()

                firestore.collection("users").document(uid).set(mapOf(
                    "uid" to uid, "name" to (name ?: ""), "email" to trimmedEmail, "phoneNumber" to (user?.phoneNumber ?: ""),
                    "freeUsesRemaining" to 3, "isSubscribed" to false,
                    "createdAt" to com.google.firebase.firestore.FieldValue.serverTimestamp()
                )).await()

                Log.d("DEBUG_SIGNUP", "Signup and Firestore write completed for: $trimmedEmail")
            } catch (writeErr: Exception) {
                Log.e("DEBUG_SIGNUP", "Firestore write failed, but Auth is OK: ${writeErr.message}")
            }

            Result.success(Unit)

        } catch (e: com.google.firebase.auth.FirebaseAuthUserCollisionException) {
            Log.w("DEBUG_SIGNUP", "Email already registered (Collision Exception): $trimmedEmail")
            Result.failure(Exception("This email is already registered. Please use the Log In tab with your password."))
        } catch (e: Exception) {
            Log.e("DEBUG_SIGNUP", "CRITICAL SIGNUP ERROR: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun signInAnonymously(): Result<Unit> {
        return try {
            auth.signInAnonymously().await()
            Result.success(Unit)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    fun isUserSignedIn(): Boolean = auth.currentUser != null
    fun getUserId(): String? = auth.currentUser?.uid
    fun signOut() { auth.signOut() }
}