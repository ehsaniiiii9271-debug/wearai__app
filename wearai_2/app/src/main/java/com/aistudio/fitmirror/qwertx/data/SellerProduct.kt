package com.aistudio.fitmirror.qwertx.data

data class SellerProduct(
    val productId: String = "",
    val sellerId: String = "",
    val productImageUrl: String = "",
    val productName: String = "",
    val productPrice: String = "",
    val description: String = "",
    val createdAt: Long = System.currentTimeMillis()
)