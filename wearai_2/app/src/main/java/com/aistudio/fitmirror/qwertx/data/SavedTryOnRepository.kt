package com.aistudio.fitmirror.qwertx.data

import kotlinx.coroutines.flow.Flow

class SavedTryOnRepository(private val savedTryOnDao: SavedTryOnDao) {
    val allSavedTryOns: Flow<List<SavedTryOn>> = savedTryOnDao.getAllSavedTryOns()

    suspend fun insert(savedTryOn: SavedTryOn): Long {
        return savedTryOnDao.insertTryOn(savedTryOn)
    }

    suspend fun delete(savedTryOn: SavedTryOn) {
        savedTryOnDao.deleteTryOn(savedTryOn)
    }

    suspend fun deleteById(id: Long) {
        savedTryOnDao.deleteTryOnById(id)
    }
}
