package com.aistudio.fitmirror.qwertx.data

import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.tasks.await

class SellerProductRepository {
    private val firestore by lazy { FirebaseFirestore.getInstance() }
    private val productsCollection by lazy { firestore.collection("seller_products") }

    suspend fun getProduct(productId: String): SellerProduct? {
        return try {
            val doc = productsCollection.document(productId).get().await()
            if (doc.exists()) {
                val data = doc.data ?: return null
                SellerProduct(
                    productId = data["productId"] as? String ?: doc.id,
                    sellerId = data["sellerId"] as? String ?: "",
                    productImageUrl = data["productImageUrl"] as? String ?: "",
                    productName = data["productName"] as? String ?: "",
                    productPrice = data["productPrice"] as? String ?: ""
                )
            } else null
        } catch (e: Exception) { null }
    }

    suspend fun getProductsBySeller(sellerId: String): List<SellerProduct> {
        return try {
            val snapshot = productsCollection.whereEqualTo("sellerId", sellerId).get().await()
            snapshot.documents.mapNotNull { doc ->
                val data = doc.data ?: return@mapNotNull null
                SellerProduct(
                    productId = data["productId"] as? String ?: doc.id,
                    sellerId = data["sellerId"] as? String ?: "",
                    productImageUrl = data["productImageUrl"] as? String ?: "",
                    productName = data["productName"] as? String ?: "",
                    productPrice = data["productPrice"] as? String ?: ""
                )
            }
        } catch (e: Exception) { emptyList() }
    }

    suspend fun addProduct(product: SellerProduct) {
        try { productsCollection.document(product.productId).set(product).await() } catch (e: Exception) {}
    }
}