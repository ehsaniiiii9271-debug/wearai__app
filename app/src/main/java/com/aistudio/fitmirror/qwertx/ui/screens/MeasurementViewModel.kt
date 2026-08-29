package com.aistudio.fitmirror.qwertx.ui.screens

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.aistudio.fitmirror.qwertx.data.GeminiService
import com.aistudio.fitmirror.qwertx.data.MeasurementResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream

sealed interface MeasurementUiState {
    object Idle : MeasurementUiState
    object Analyzing : MeasurementUiState
    data class Success(val result: MeasurementResult) : MeasurementUiState
    data class Error(val message: String) : MeasurementUiState
}

class MeasurementViewModel : ViewModel() {
    private val geminiService = GeminiService()

    private val _uiState = MutableStateFlow<MeasurementUiState>(MeasurementUiState.Idle)
    val uiState: StateFlow<MeasurementUiState> = _uiState.asStateFlow()

    private val _selectedReferenceObject = MutableStateFlow<ReferenceObject?>(null)
    val selectedReferenceObject: StateFlow<ReferenceObject?> = _selectedReferenceObject.asStateFlow()

    private val _photoUri = MutableStateFlow<Uri?>(null)
    val photoUri: StateFlow<Uri?> = _photoUri.asStateFlow()

    fun setPhotoUri(uri: Uri?) {
        _photoUri.value = uri
    }

    fun setSelectedReferenceObject(refObj: ReferenceObject?) {
        _selectedReferenceObject.value = refObj
    }

    fun analyzeMeasurements(context: Context) {
        val uri = _photoUri.value
        val refObj = _selectedReferenceObject.value

        if (uri == null) {
            _uiState.value = MeasurementUiState.Error("Please select a photo first")
            return
        }

        if (refObj == null) {
            _uiState.value = MeasurementUiState.Error("Please select a reference object (battery or ruler)")
            return
        }

        _uiState.value = MeasurementUiState.Analyzing

        viewModelScope.launch {
            try {
                val base64 = compressAndEncodeImage(context, uri)
                if (base64 == null) {
                    _uiState.value = MeasurementUiState.Error("Error processing image")
                    return@launch
                }

                val result = withContext(Dispatchers.IO) {
                    geminiService.analyzeReferenceObjectAndMeasurements(
                        photoBase64 = base64,
                        referenceObjectName = refObj.name,
                        referenceObjectLengthCm = refObj.lengthCm
                    )
                }

                if (result != null) {
                    _uiState.value = MeasurementUiState.Success(result)
                } else {
                    _uiState.value = MeasurementUiState.Error("Failed to get measurements from AI")
                }
            } catch (e: Exception) {
                _uiState.value = MeasurementUiState.Error(e.localizedMessage ?: "Analysis failed")
            }
        }
    }

    fun reset() {
        _uiState.value = MeasurementUiState.Idle
        _photoUri.value = null
        _selectedReferenceObject.value = null
    }

    private suspend fun compressAndEncodeImage(context: Context, uri: Uri): String? {
        return withContext(Dispatchers.IO) {
            try {
                val inputStream = context.contentResolver.openInputStream(uri)
                val bitmap = BitmapFactory.decodeStream(inputStream)
                inputStream?.close()

                val byteArrayOutputStream = ByteArrayOutputStream()
                bitmap.compress(Bitmap.CompressFormat.JPEG, 80, byteArrayOutputStream)
                val byteArray = byteArrayOutputStream.toByteArray()
                Base64.encodeToString(byteArray, Base64.NO_WRAP)
            } catch (e: Exception) {
                e.printStackTrace()
                null
            }
        }
    }
}

data class ReferenceObject(
    val id: String,
    val name: String,
    val lengthCm: Float,
    val description: String
)

object CommonReferenceObjects {
    val AA_BATTERY = ReferenceObject(
        id = "aa_battery",
        name = "AA Battery",
        lengthCm = 5.05f,
        description = "Standard AA battery (50.5mm)"
    )

    val AAA_BATTERY = ReferenceObject(
        id = "aaa_battery",
        name = "AAA Battery",
        lengthCm = 4.45f,
        description = "Standard AAA battery (44.5mm)"
    )

    val USB_CABLE_CONNECTOR = ReferenceObject(
        id = "usb_connector",
        name = "USB-A Connector",
        lengthCm = 1.2f,
        description = "USB-A connector width (12mm)"
    )

    val CREDIT_CARD_WIDTH = ReferenceObject(
        id = "credit_card",
        name = "Credit Card Width",
        lengthCm = 8.56f,
        description = "Standard credit card width (85.6mm)"
    )

    val RULER_10CM = ReferenceObject(
        id = "ruler_10cm",
        name = "10cm Ruler Segment",
        lengthCm = 10.0f,
        description = "10 centimeter segment from a ruler"
    )

    val RULER_15CM = ReferenceObject(
        id = "ruler_15cm",
        name = "15cm Ruler Segment",
        lengthCm = 15.0f,
        description = "15 centimeter segment from a ruler"
    )

    val ALL = listOf(
        AA_BATTERY,
        AAA_BATTERY,
        USB_CABLE_CONNECTOR,
        CREDIT_CARD_WIDTH,
        RULER_10CM,
        RULER_15CM
    )
}
