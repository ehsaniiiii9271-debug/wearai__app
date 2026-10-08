package com.aistudio.fitmirror.qwertx.data

import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.SetOptions
import kotlinx.coroutines.tasks.await

data class UserProfile(
    val uid: String = "",
    val name: String = "",
    val email: String = "",
    val phoneNumber: String = "",
    val freeUsesRemaining: Int = 3,
    val isSubscribed: Boolean = false,
    val lastPhotoUrl: String? = null,
    val instagramPageId: String? = null
)

class UserRepository {
    private val firestore by lazy { FirebaseFirestore.getInstance() }
    private val usersCollection by lazy { firestore.collection("users") }

    suspend fun createUserProfile(profile: UserProfile) {
        try {
            usersCollection.document(profile.uid).set(profile, SetOptions.merge()).await()
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    suspend fun getUserProfile(uid: String): UserProfile? {
        return try {
            val document = usersCollection.document(uid).get().await()
            document.toObject(UserProfile::class.java)
        } catch (e: Exception) {
            e.printStackTrace()
            null
        }
    }

    suspend fun decrementFreeUses(uid: String) {
        try {
            val profile = getUserProfile(uid)
            if (profile != null && profile.freeUsesRemaining > 0 && !profile.isSubscribed) {
                usersCollection.document(uid).update("freeUsesRemaining", profile.freeUsesRemaining - 1).await()
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }
    suspend fun updateInstagramPageId(uid: String, pageId: String) {
        try {
            usersCollection.document(uid).update("instagramPageId", pageId).await()
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    suspend fun updateLastPhotoUrl(uid: String, photoUrl: String) {
        try {
            usersCollection.document(uid).update("lastPhotoUrl", photoUrl).await()
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }
}
