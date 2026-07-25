package com.aistudio.fitmirror.qwertx.data

import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.tasks.await

data class SellerProduct(
    val productId: String = "",
    val sellerId: String = "",
    val productImageUrl: String = "",
    val productName: String = "",
    val productPrice: String = ""
)

class SellerProductRepository {
    private val firestore by lazy { FirebaseFirestore.getInstance() }
    private val productsCollection = firestore.collection("seller_products")

    suspend fun getProduct(productId: String): SellerProduct? {
        return try {
            val doc = productsCollection.document(productId).get().await()
            doc.toObject(SellerProduct::class.java)
        } catch (e: Exception) {
            e.printStackTrace()
            null
        }
    }

    suspend fun getProductsBySeller(sellerId: String): List<SellerProduct> {
        return try {
            val snapshot = productsCollection.whereEqualTo("sellerId", sellerId).get().await()
            snapshot.documents.mapNotNull { it.toObject(SellerProduct::class.java) }
        } catch (e: Exception) {
            e.printStackTrace()
            emptyList()
        }
    }

    suspend fun addProduct(product: SellerProduct): Result<Unit> {
        return try {
            productsCollection.document(product.productId).set(product).await()
            Result.success(Unit)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
}
