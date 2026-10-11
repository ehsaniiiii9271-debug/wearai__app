package com.aistudio.fitmirror.qwertx.data

import android.net.Uri
import com.google.firebase.storage.FirebaseStorage
import kotlinx.coroutines.tasks.await
import java.util.UUID

class ImageStorageRepository {
    private val storage by lazy { FirebaseStorage.getInstance() }

    suspend fun uploadUserPhoto(uid: String, uri: Uri): String? {
        return try {
            val ref = storage.reference.child("users/$uid/last_photo.jpg")
            ref.putFile(uri).await()
            ref.downloadUrl.await().toString()
        } catch (e: Exception) {
            e.printStackTrace()
            null
        }
    }

    suspend fun uploadSellerProductPhoto(sellerId: String, uri: Uri): String? {
        return try {
            val photoId = UUID.randomUUID().toString()
            val ref = storage.reference.child("seller_products/$sellerId/$photoId.jpg")
            ref.putFile(uri).await()
            ref.downloadUrl.await().toString()
        } catch (e: Exception) {
            e.printStackTrace()
            null
        }
    }
}
