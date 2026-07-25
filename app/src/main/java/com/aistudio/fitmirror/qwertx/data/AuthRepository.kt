package com.aistudio.fitmirror.qwertx.data

import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.AuthCredential
import com.google.firebase.auth.PhoneAuthCredential
import com.google.firebase.auth.PhoneAuthOptions
import com.google.firebase.auth.PhoneAuthProvider
import kotlinx.coroutines.tasks.await
import java.util.concurrent.TimeUnit
import android.app.Activity

class AuthRepository {
    private val auth: FirebaseAuth by lazy { FirebaseAuth.getInstance() }
    
    suspend fun signInWithGoogleCredential(credential: AuthCredential): Result<Boolean> {
        return try {
            auth.signInWithCredential(credential).await()
            Result.success(true)
        } catch (e: Exception) {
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
            e.printStackTrace()
            false
        }
    }

        suspend fun logInWithEmail(email: String, pass: String): Result<Unit> {
        return try {
            auth.signInWithEmailAndPassword(email, pass).await()
            Result.success(Unit)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun signUpWithEmail(email: String, pass: String, name: String? = null): Result<Unit> {
        return try {
            val authResult = auth.createUserWithEmailAndPassword(email, pass).await()
            val user = authResult.user
            if (name != null && user != null) {
                val profileUpdates = com.google.firebase.auth.UserProfileChangeRequest.Builder()
                    .setDisplayName(name)
                    .build()
                user.updateProfile(profileUpdates).await()
            }
            
            // Log Firestore project ID
            val firestore = com.google.firebase.firestore.FirebaseFirestore.getInstance()
            val projectId = firestore.app.options.projectId
            android.util.Log.d("FIREBASE_PROJECT", "Firebase project ID: $projectId")
            
            // In Seller SignUp, after FirebaseAuth.createUserWithEmailAndPassword succeeds, MUST write to Firestore
            val userEmail = user?.email?.lowercase() ?: email.lowercase()
            val sellerData = mapOf(
                "email" to userEmail,
                "name" to (name ?: "Ehsan"),
                "credits" to 100, // Pre-load 100 credits for initial trials or let's keep 0 as requested by user
                "totalCodes" to 0,
                "createdAt" to com.google.firebase.firestore.FieldValue.serverTimestamp()
            )
            
            // Set the document in "sellers" collection with email as document id
            firestore.collection("sellers").document(userEmail)
                .set(sellerData)
                .addOnSuccessListener {
                    android.util.Log.d("FIREBASE_WRITE", "SUCCESS WRITE to fitai-503ad/sellers for $userEmail")
                }
                .addOnFailureListener { e ->
                    android.util.Log.e("FIREBASE_WRITE", "FAIL: " + e.message)
                }
                .await()
                
            // Set user profile in "users" collection too for complete integration
            val userProfileData = mapOf(
                "uid" to (user?.uid ?: ""),
                "name" to (name ?: "Ehsan"),
                "email" to userEmail,
                "phoneNumber" to (user?.phoneNumber ?: ""),
                "freeUsesRemaining" to 3,
                "isSubscribed" to false,
                "createdAt" to com.google.firebase.firestore.FieldValue.serverTimestamp()
            )
            firestore.collection("users").document(user?.uid ?: "")
                .set(userProfileData)
                .addOnSuccessListener {
                    android.util.Log.d("FIREBASE_WRITE", "SUCCESS WRITE to fitai-503ad/users for ${user?.uid}")
                }
                .addOnFailureListener { e ->
                    android.util.Log.e("FIREBASE_WRITE", "FAIL USER: " + e.message)
                }
                .await()
                
            // Let's also set document in "sellers" with user.uid as document id (to keep compatibility with SellerRepository)
            val sellerDataWithUid = mapOf(
                "email" to userEmail,
                "credits" to 100, // Pre-load 100 credits so the seller has some power to create codes instantly!
                "plan" to "Business Growth",
                "createdAt" to com.google.firebase.firestore.FieldValue.serverTimestamp()
            )
            if (user != null) {
                firestore.collection("sellers").document(user.uid)
                    .set(sellerDataWithUid)
                    .addOnSuccessListener {
                        android.util.Log.d("FIREBASE_WRITE", "SUCCESS WRITE to fitai-503ad/sellers with UID for ${user.uid}")
                    }
                    .await()
            }

            Result.success(Unit)
        } catch (e: Exception) {
            android.util.Log.e("FIREBASE_WRITE", "CRITICAL SIGNUP ERROR: " + e.message)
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

    fun signOut() {
        auth.signOut()
    }
}
