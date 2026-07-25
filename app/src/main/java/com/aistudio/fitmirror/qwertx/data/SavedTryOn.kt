package com.aistudio.fitmirror.qwertx.data

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "saved_try_ons")
data class SavedTryOn(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val base64Image: String,
    val timestamp: Long = System.currentTimeMillis()
)
