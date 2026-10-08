package com.aistudio.fitmirror.qwertx.data

import androidx.room.Dao
import androidx.room.Delete
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface SavedTryOnDao {
    @Query("SELECT * FROM saved_try_ons ORDER BY timestamp DESC")
    fun getAllSavedTryOns(): Flow<List<SavedTryOn>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTryOn(savedTryOn: SavedTryOn): Long

    @Delete
    suspend fun deleteTryOn(savedTryOn: SavedTryOn)

    @Query("DELETE FROM saved_try_ons WHERE id = :id")
    suspend fun deleteTryOnById(id: Long)
}
