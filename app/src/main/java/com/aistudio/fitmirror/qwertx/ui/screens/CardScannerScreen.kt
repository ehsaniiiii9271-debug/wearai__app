package com.aistudio.fitmirror.qwertx.ui.screens

import android.Manifest
import android.content.ContentValues
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Paint
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.FocusMeteringAction
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.Preview
import androidx.camera.core.SurfaceOrientedMeteringPointFactory
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.HelpOutline
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.aistudio.fitmirror.qwertx.ui.theme.ErrorRed
import com.aistudio.fitmirror.qwertx.ui.theme.LuxuryBackground
import com.aistudio.fitmirror.qwertx.ui.theme.LuxurySurfaceVariant
import com.aistudio.fitmirror.qwertx.ui.theme.ScannerAccent
import com.aistudio.fitmirror.qwertx.ui.theme.TextDisabled
import com.aistudio.fitmirror.qwertx.ui.theme.TextPrimary
import com.aistudio.fitmirror.qwertx.ui.theme.TextSecondary
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import com.aistudio.fitmirror.qwertx.R
import com.aistudio.fitmirror.qwertx.data.GeminiMeasurementService
import com.aistudio.fitmirror.qwertx.data.ImageStorageRepository
import com.aistudio.fitmirror.qwertx.data.MeasurementResult
import com.aistudio.fitmirror.qwertx.data.api.MatchCustomersRequest
import com.aistudio.fitmirror.qwertx.data.api.RetrofitClient
import com.aistudio.fitmirror.qwertx.data.api.SendCampaignRequest
import com.google.firebase.auth.FirebaseAuth
import com.google.zxing.BarcodeFormat
import com.google.zxing.qrcode.QRCodeWriter
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import java.util.UUID
import java.util.concurrent.Executors
import kotlin.coroutines.resume
import kotlin.coroutines.suspendCoroutine

// ✅ نسبت عرض به ارتفاع (افقی) — شکل واقعی شیء
private const val BATTERY_RATIO = 50.5f / 14.5f
private const val RULER_RATIO = 300f / 30f

@Composable
fun CardScannerScreen(
    onBack: () -> Unit = {},
    onPhotoSaved: (String) -> Unit = {},
    campaignMode: Boolean = false
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val measurementService = remember { GeminiMeasurementService(context) }
    val scope = rememberCoroutineScope()

    var hasCameraPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                    PackageManager.PERMISSION_GRANTED
        )
    }
    val permissionLauncher =
        rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            hasCameraPermission = granted
            if (!granted) Toast.makeText(context, "Camera permission is required", Toast.LENGTH_LONG).show()
        }
    LaunchedEffect(Unit) {
        if (!hasCameraPermission) permissionLauncher.launch(Manifest.permission.CAMERA)
    }

    var scannerMode by remember { mutableStateOf(0) } // 0: Battery, 1: Ruler, 2: A4
    val ratio = when (scannerMode) {
        1 -> RULER_RATIO
        2 -> 210f / 297f
        else -> BATTERY_RATIO
    }
    val referenceType = when (scannerMode) {
        1 -> "ruler_30cm"
        2 -> "a4_paper"
        else -> "battery_aa"
    }

    var imageCapture by remember { mutableStateOf<ImageCapture?>(null) }
    var previewView by remember { mutableStateOf<PreviewView?>(null) }

    var boxOffset by remember { mutableStateOf(Offset.Zero) }
    var boxWidth by remember { mutableStateOf(0f) }
    var initialized by remember { mutableStateOf(false) }

    var showHelp by remember { mutableStateOf(true) }
    var helpStep by remember { mutableStateOf(0) }

    // ✅ وضعیت پردازش هوش مصنوعی
    var isAnalyzing by remember { mutableStateOf(false) }
    var measurementResult by remember { mutableStateOf<MeasurementResult?>(null) }
    var analysisError by remember { mutableStateOf<String?>(null) }
    var savedPhotoUri by remember { mutableStateOf<String?>(null) }
    var campaignBusy by remember { mutableStateOf(false) }
    var campaignGarmentId by remember { mutableStateOf<String?>(null) }
    var campaignMatchCount by remember { mutableStateOf<Int?>(null) }
    var campaignMessage by remember { mutableStateOf<String?>(null) }
    var campaignSent by remember { mutableStateOf(false) }
    var showCampaignConfirmation by remember { mutableStateOf(false) }

    val saveExecutor = remember { Executors.newSingleThreadExecutor() }
    DisposableEffect(Unit) { onDispose { saveExecutor.shutdown() } }

    LaunchedEffect(hasCameraPermission, previewView) {
        if (!hasCameraPermission) return@LaunchedEffect
        val pv = previewView ?: return@LaunchedEffect

        val provider = suspendCoroutine<ProcessCameraProvider> { cont ->
            val future = ProcessCameraProvider.getInstance(context)
            future.addListener({ cont.resume(future.get()) }, ContextCompat.getMainExecutor(context))
        }

        provider.unbindAll()

        val preview = Preview.Builder().build()
        preview.setSurfaceProvider(pv.surfaceProvider)

        val capture = ImageCapture.Builder()
            .setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY)
            .build()

        try {
            val camera = provider.bindToLifecycle(
                lifecycleOwner,
                CameraSelector.DEFAULT_BACK_CAMERA,
                preview, capture
            )
            imageCapture = capture

            launch {
                while (true) {
                    delay(4000)
                    try {
                        val factory = SurfaceOrientedMeteringPointFactory(1f, 1f)
                        val point = factory.createPoint(0.5f, 0.5f)
                        val action = FocusMeteringAction.Builder(point).build()
                        camera.cameraControl.startFocusAndMetering(action)
                    } catch (_: Exception) {}
                }
            }
        } catch (e: Exception) {
            Toast.makeText(context, "Camera error: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    val green = ScannerAccent

    Box(modifier = Modifier.fillMaxSize().background(LuxuryBackground)) {

        AndroidView(
            factory = { ctx ->
                PreviewView(ctx).apply { scaleType = PreviewView.ScaleType.FILL_CENTER }
                    .also { previewView = it }
            },
            modifier = Modifier.fillMaxSize()
        )

        Canvas(
            modifier = Modifier
                .fillMaxSize()
                .pointerInput(ratio) {
                    detectTransformGestures { _, pan, zoom, _ ->
                        if (!initialized && size.width > 0f) {
                            boxWidth = when (scannerMode) {
                                1 -> size.width * 0.9f
                                2 -> size.width * 0.6f
                                else -> size.width * 0.7f
                            }
                            val h = boxWidth / ratio
                            boxOffset = Offset((size.width - boxWidth) / 2, (size.height - h) / 2)
                            initialized = true
                        }
                        if (initialized) {
                            var newW = boxWidth * zoom
                            var newH = newW / ratio
                            if (newW > size.width * 0.95f) { newW = size.width * 0.95f; newH = newW / ratio }
                            if (newH > size.height * 0.9f) { newH = size.height * 0.9f; newW = newH * ratio }
                            if (newW < size.width * 0.1f) { newW = size.width * 0.1f; newH = newW / ratio }
                            val left = (boxOffset.x + pan.x).coerceIn(0f, size.width - newW)
                            val top = (boxOffset.y + pan.y).coerceIn(0f, size.height - newH)
                            boxWidth = newW
                            boxOffset = Offset(left, top)
                        }
                    }
                }
        ) {
            if (!initialized) {
                boxWidth = when (scannerMode) {
                    1 -> size.width * 0.9f
                    2 -> size.width * 0.6f
                    else -> size.width * 0.7f
                }
                val h = boxWidth / ratio
                boxOffset = Offset((size.width - boxWidth) / 2, (size.height - h) / 2)
                initialized = true
            }
            val w = boxWidth
            val h = w / ratio

            if (scannerMode == 2) {
                // Thick black outer border (8dp -> stroke 16f)
                drawRoundRect(
                    color = Color.Black,
                    topLeft = Offset(boxOffset.x - 8f, boxOffset.y - 8f),
                    size = Size(w + 16f, h + 16f),
                    cornerRadius = CornerRadius(12f),
                    style = Stroke(width = 16f)
                )
            }

            drawRoundRect(
                color = green,
                topLeft = boxOffset,
                size = Size(w, h),
                cornerRadius = CornerRadius(8f),
                style = Stroke(width = 6f)
            )

            if (scannerMode == 2) {
                // 4x6 grid inside A4
                for (i in 1..4) {
                    val x = boxOffset.x + w * i / 5f
                    drawLine(green.copy(alpha = 0.45f), Offset(x, boxOffset.y), Offset(x, boxOffset.y + h), strokeWidth = 2f)
                }
                for (j in 1..6) {
                    val y = boxOffset.y + h * j / 7f
                    drawLine(green.copy(alpha = 0.45f), Offset(boxOffset.x, y), Offset(boxOffset.x + w, y), strokeWidth = 2f)
                }
            } else {
                for (i in 1..4) {
                    val x = boxOffset.x + w * i / 5f
                    drawLine(green.copy(alpha = 0.45f), Offset(x, boxOffset.y), Offset(x, boxOffset.y + h), strokeWidth = 2f)
                }
                for (i in 1..4) {
                    val y = boxOffset.y + h * i / 5f
                    drawLine(green.copy(alpha = 0.45f), Offset(boxOffset.x, y), Offset(boxOffset.x + w, y), strokeWidth = 2f)
                }
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .align(Alignment.TopStart)
                .padding(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.Default.ArrowBack, "Back", tint = Color.White)
            }
            Text(
                "Size Scanner",
                color = Color.White,
                fontSize = 20.sp,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.weight(1f)
            )
        }

        if (scannerMode == 2) {
            Text(
                "Position A4 paper within the frame",
                color = Color.Yellow,
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold,
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .padding(top = 56.dp)
            )
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .align(Alignment.BottomCenter)
                .padding(bottom = 140.dp),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Button(
                onClick = { scannerMode = 0; initialized = false },
                colors = ButtonDefaults.buttonColors(containerColor = if (scannerMode == 0) green else LuxurySurfaceVariant)
            ) {
                Text("AA Battery", color = TextPrimary, fontSize = 11.sp)
            }
            Spacer(modifier = Modifier.size(6.dp))
            Button(
                onClick = { scannerMode = 1; initialized = false },
                colors = ButtonDefaults.buttonColors(containerColor = if (scannerMode == 1) green else LuxurySurfaceVariant)
            ) {
                Text("30cm Ruler", color = TextPrimary, fontSize = 11.sp)
            }
            Spacer(modifier = Modifier.size(6.dp))
            Button(
                onClick = { scannerMode = 2; initialized = false },
                colors = ButtonDefaults.buttonColors(containerColor = if (scannerMode == 2) green else LuxurySurfaceVariant)
            ) {
                Text("A4 Paper", color = TextPrimary, fontSize = 11.sp)
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .align(Alignment.BottomCenter)
                .padding(bottom = 32.dp),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(
                onClick = {
                    if (imageCapture != null && !isAnalyzing) {
                        takePhotoAndAnalyze(
                            context = context,
                            capture = imageCapture,
                            executor = saveExecutor,
                            referenceType = referenceType,
                            service = measurementService,
                            campaignMode = campaignMode,
                            onAnalyzingStart = { isAnalyzing = true },
                            onAnalyzingEnd = { isAnalyzing = false },
                            onSuccess = { result -> measurementResult = result },
                            onError = { msg -> analysisError = msg },
                            onPhotoSaved = { uri ->
                                savedPhotoUri = uri
                                onPhotoSaved(uri)
                            }
                        )
                    }
                },
                enabled = imageCapture != null && !isAnalyzing,
                modifier = Modifier
                    .size(84.dp)
                    .background(
                        color = if (imageCapture != null && !isAnalyzing) green else TextDisabled,
                        shape = CircleShape
                    )
            ) {
                if (isAnalyzing) {
                    CircularProgressIndicator(color = TextPrimary, modifier = Modifier.size(40.dp))
                } else {
                    Icon(Icons.Default.CameraAlt, "Capture", tint = Color.White, modifier = Modifier.size(40.dp))
                }
            }

            Spacer(modifier = Modifier.size(24.dp))

            IconButton(
                onClick = { showHelp = true; helpStep = 0 },
                modifier = Modifier
                    .size(56.dp)
                    .background(Color.White.copy(alpha = 0.2f), CircleShape)
            ) {
                Icon(Icons.Default.HelpOutline, "Help", tint = Color.White, modifier = Modifier.size(28.dp))
            }
        }
    }

    // ✅ دیالوگ راهنما
    if (showHelp) {
        AlertDialog(
            onDismissRequest = { showHelp = false; helpStep = 0 },
            title = {
                Text(
                    if (campaignMode) "Garment measurement guide"
                    else if (helpStep == 0) stringResource(R.string.scanner_help_title)
                    else stringResource(R.string.scanner_why_title)
                )
            },
            text = {
                Column {
                    if (campaignMode) {
                        Text("Lay the garment flat and place the AA battery or 30 cm ruler beside it, fully visible in the camera frame. The estimate is most useful when the garment is not folded.")
                    } else if (helpStep == 0) {
                        BatteryRulerGuide()
                        Spacer(modifier = Modifier.height(12.dp))
                        Text(stringResource(R.string.scanner_guide))
                    } else {
                        Text(stringResource(R.string.scanner_why_text))
                    }
                }
            },
            confirmButton = {
                if (campaignMode) {
                    TextButton(onClick = { showHelp = false; helpStep = 0 }) { Text("OK") }
                } else if (helpStep == 0) {
                    TextButton(onClick = { helpStep = 1 }) { Text("Next") }
                } else {
                    TextButton(onClick = { showHelp = false; helpStep = 0 }) { Text("OK") }
                }
            }
        )
    }

    // ✅ دیالوگ نمایش نتیجه اندازه‌گیری
    if (measurementResult != null) {
        val res = measurementResult!!
        AlertDialog(
            onDismissRequest = { measurementResult = null },
            title = { Text(if (campaignMode) "Garment Measurements" else "Body Measurements", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (!campaignMode) {
                        MeasurementRow("Height", "${res.height.toInt()} cm")
                        MeasurementRow("Shoulder", "${res.shoulder.toInt()} cm")
                    }
                    MeasurementRow("Chest", "${res.chest.toInt()} cm")
                    MeasurementRow("Waist", "${res.waist.toInt()} cm")
                    if (!campaignMode) {
                        MeasurementRow("Hip", "${res.hip.toInt()} cm")
                        MeasurementRow("Leg", "${res.leg.toInt()} cm")
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                    Text("Confidence: ${res.confidence}", style = androidx.compose.material3.MaterialTheme.typography.bodySmall, color = TextSecondary)
                    if (res.note.isNotEmpty()) {
                        Text(res.note, style = androidx.compose.material3.MaterialTheme.typography.bodySmall, color = TextSecondary)
                    }
                    if (campaignMode && campaignMatchCount != null) {
                        Text("$campaignMatchCount customers match", fontWeight = FontWeight.Bold, color = Color(0xFFFFC107))
                    }
                    if (campaignMode && savedPhotoUri.isNullOrBlank()) {
                        Text("Saving garment photo...", color = TextSecondary, style = androidx.compose.material3.MaterialTheme.typography.bodySmall)
                    }
                    campaignMessage?.let { Text(it, color = TextSecondary, style = androidx.compose.material3.MaterialTheme.typography.bodySmall) }
                }
            },
            confirmButton = {
                if (campaignMode) {
                    Column(horizontalAlignment = Alignment.End) {
                        if (campaignGarmentId == null) {
                            TextButton(
                                enabled = !campaignBusy && res.chest > 0 && !savedPhotoUri.isNullOrBlank(),
                                onClick = {
                                    scope.launch {
                                        campaignBusy = true
                                        campaignMessage = null
                                        try {
                                            val user = FirebaseAuth.getInstance().currentUser
                                                ?: throw IllegalStateException("Sign in as a seller to use campaigns")
                                            val token = user.getIdToken(false).await().token
                                                ?: throw IllegalStateException("Could not verify seller account")
                                            val photoUri = savedPhotoUri
                                            val photoUrl = if (photoUri != null) {
                                                ImageStorageRepository().uploadSellerProductPhoto(user.uid, android.net.Uri.parse(photoUri))
                                            } else null
                                            if (photoUrl.isNullOrBlank()) {
                                                throw IllegalStateException("Could not upload the garment photo")
                                            }
                                            val response = RetrofitClient.paymentApi.matchCustomers(
                                                "Bearer $token",
                                                MatchCustomersRequest(
                                                    garment_size = mapOf("chest" to res.chest, "waist" to res.waist),
                                                    photo_url = photoUrl
                                                )
                                            )
                                            val body = response.body()
                                            if (!response.isSuccessful || body?.success != true || body.garmentId.isNullOrBlank()) {
                                                throw IllegalStateException(body?.error ?: "Could not find matching customers")
                                            }
                                            campaignGarmentId = body.garmentId
                                            campaignMatchCount = body.matchCount ?: 0
                                            campaignMessage = "Garment saved."
                                        } catch (e: Exception) {
                                            campaignMessage = e.localizedMessage ?: "Customer matching failed"
                                        } finally {
                                            campaignBusy = false
                                        }
                                    }
                                }
                            ) { Text(if (campaignBusy) "Matching..." else "Find Matching Customers") }
                        } else {
                            TextButton(
                                enabled = !campaignBusy && !campaignSent,
                                onClick = { showCampaignConfirmation = true }
                            ) { Text(if (campaignBusy) "Sending..." else if (campaignSent) "Campaign Sent" else "Send Email Campaign") }
                        }
                        TextButton(onClick = { measurementResult = null }) { Text("Close") }
                    }
                } else {
                    TextButton(onClick = { measurementResult = null }) { Text("OK") }
                }
            }
        )
    }

    if (showCampaignConfirmation) {
        AlertDialog(
            onDismissRequest = { showCampaignConfirmation = false },
            title = { Text("Send email campaign?") },
            text = {
                Text("The garment photo and size will be emailed to $campaignMatchCount matched customers who opted in.")
            },
            confirmButton = {
                TextButton(
                    enabled = !campaignBusy,
                    onClick = {
                        showCampaignConfirmation = false
                        scope.launch {
                            campaignBusy = true
                            campaignMessage = null
                            try {
                                val token = FirebaseAuth.getInstance().currentUser?.getIdToken(false)?.await()?.token
                                    ?: throw IllegalStateException("Could not verify seller account")
                                val response = RetrofitClient.paymentApi.sendCampaign(
                                    "Bearer $token",
                                    SendCampaignRequest(campaignGarmentId!!)
                                )
                                val body = response.body()
                                if (!response.isSuccessful || body?.success != true) {
                                    throw IllegalStateException(body?.error ?: "Email campaign failed")
                                }
                                campaignMessage = "Campaign sent to ${body.sentCount ?: 0} customers."
                                campaignSent = true
                            } catch (e: Exception) {
                                campaignMessage = e.localizedMessage ?: "Email campaign failed"
                            } finally {
                                campaignBusy = false
                            }
                        }
                    }
                ) { Text("OK, Send") }
            },
            dismissButton = {
                TextButton(onClick = { showCampaignConfirmation = false }) { Text("Cancel") }
            }
        )
    }

    // ✅ دیالوگ خطا
    if (analysisError != null) {
        AlertDialog(
            onDismissRequest = { analysisError = null },
            title = { Text("⚠️ Analysis Failed", color = ErrorRed) },
            text = { Text(analysisError!!) },
            confirmButton = {
                TextButton(onClick = { analysisError = null }) { Text("Try Again") }
            }
        )
    }
}

@Composable
fun MeasurementRow(label: String, value: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(label, fontWeight = FontWeight.Medium)
        Text(value, fontWeight = FontWeight.Bold, color = Color(0xFF00E676))
    }
}

// ✅ راهنمای تصویری: ردیف اول باطری، ردیف دوم خط‌کش (درست ✅ / غلط ❌)
@Composable
fun BatteryRulerGuide() {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            GuideBox(correct = true, isRuler = false, modifier = Modifier.weight(1f))
            GuideBox(correct = false, isRuler = false, modifier = Modifier.weight(1f))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            GuideBox(correct = true, isRuler = true, modifier = Modifier.weight(1f))
            GuideBox(correct = false, isRuler = true, modifier = Modifier.weight(1f))
        }
    }
}

@Composable
fun GuideBox(correct: Boolean, isRuler: Boolean, modifier: Modifier = Modifier) {
    val green = Color(0xFF00E676)
    val red = ErrorRed
    val blue = Color(0xFF29B6F6)
    Canvas(
        modifier = modifier
            .height(90.dp)
            .background(Color.White, RoundedCornerShape(8.dp))
    ) {
        val w = size.width
        val h = size.height
        drawRoundRect(
            color = green,
            topLeft = Offset(w * 0.08f, h * 0.18f),
            size = Size(w * 0.84f, h * 0.64f),
            cornerRadius = CornerRadius(6f),
            style = Stroke(3f)
        )
        val objW = if (isRuler) w * 0.68f else w * 0.46f
        val objH = if (isRuler) h * 0.14f else h * 0.20f
        val cx = w / 2
        val cy = h / 2

        // ✅ چرخش دستی با Path (بدون withTransform)
        val angleRad = if (correct) 0.0 else Math.toRadians(25.0)
        val cos = Math.cos(angleRad).toFloat()
        val sin = Math.sin(angleRad).toFloat()
        val hw = objW / 2
        val hh = objH / 2
        val p1 = Offset(cx + (-hw) * cos - (-hh) * sin, cy + (-hw) * sin + (-hh) * cos)
        val p2 = Offset(cx + (hw) * cos - (-hh) * sin, cy + (hw) * sin + (-hh) * cos)
        val p3 = Offset(cx + (hw) * cos - (hh) * sin, cy + (hw) * sin + (hh) * cos)
        val p4 = Offset(cx + (-hw) * cos - (hh) * sin, cy + (-hw) * sin + (hh) * cos)
        val path = Path().apply {
            moveTo(p1.x, p1.y)
            lineTo(p2.x, p2.y)
            lineTo(p3.x, p3.y)
            lineTo(p4.x, p4.y)
            close()
        }
        drawPath(path, color = blue)

        if (correct) {
            if (!isRuler) {
                drawRect(
                    color = blue.copy(alpha = 0.7f),
                    topLeft = Offset(cx + hw, cy - objH * 0.25f),
                    size = Size(objW * 0.10f, objH * 0.5f)
                )
            } else {
                for (i in 1..6) {
                    val x = cx - hw + objW * i / 7f
                    drawLine(Color.White, Offset(x, cy - hh), Offset(x, cy), strokeWidth = 2f)
                }
            }
        }

        val mx = w * 0.86f
        val my = h * 0.16f
        if (correct) {
            drawLine(green, Offset(mx - 8f, my), Offset(mx - 2f, my + 8f), strokeWidth = 4f)
            drawLine(green, Offset(mx - 2f, my + 8f), Offset(mx + 8f, my - 6f), strokeWidth = 4f)
        } else {
            drawLine(red, Offset(mx - 7f, my - 7f), Offset(mx + 7f, my + 7f), strokeWidth = 4f)
            drawLine(red, Offset(mx + 7f, my - 7f), Offset(mx - 7f, my + 7f), strokeWidth = 4f)
        }
    }
}

// ✅ تابع گرفتن عکس + تحلیل هوش مصنوعی
private fun takePhotoAndAnalyze(
    context: Context,
    capture: ImageCapture?,
    executor: java.util.concurrent.ExecutorService,
    referenceType: String,
    service: GeminiMeasurementService,
    campaignMode: Boolean,
    onAnalyzingStart: () -> Unit,
    onAnalyzingEnd: () -> Unit,
    onSuccess: (MeasurementResult) -> Unit,
    onError: (String) -> Unit,
    onPhotoSaved: (String) -> Unit
) {
    if (capture == null) return

    // 1. گرفتن عکس در حافظه موقت
    val tempFile = java.io.File(context.cacheDir, "scan_${System.currentTimeMillis()}.jpg")
    val outputOptions = ImageCapture.OutputFileOptions.Builder(tempFile).build()

    onAnalyzingStart()

    capture.takePicture(outputOptions, executor, object : ImageCapture.OnImageSavedCallback {
        override fun onImageSaved(outputFileResults: ImageCapture.OutputFileResults) {
            // 2. تبدیل به Bitmap و ارسال به AI
            val bitmap = android.graphics.BitmapFactory.decodeFile(tempFile.absolutePath)

            kotlinx.coroutines.GlobalScope.launch(kotlinx.coroutines.Dispatchers.Main) {
                val result = if (campaignMode) service.analyzeGarmentImageForMeasurements(bitmap, referenceType)
                else service.analyzeImageForMeasurements(bitmap, referenceType)
                onAnalyzingEnd()

                result.onSuccess { measurement ->
                    onSuccess(measurement)
                    // ذخیره در گالری هم انجام شود
                    saveToGallery(context, bitmap, referenceType, onPhotoSaved)
                }.onFailure { exception ->
                    onError(exception.message ?: "Unknown error occurred during analysis.")
                }

                // پاک کردن فایل موقت
                tempFile.delete()
            }
        }

        override fun onError(e: ImageCaptureException) {
            Handler(Looper.getMainLooper()).post {
                onAnalyzingEnd()
                onError("Failed to take photo: ${e.message}")
            }
        }
    })
}

private fun generateQRCodeBitmap(text: String, size: Int): Bitmap? {
    try {
        val writer = QRCodeWriter()
        val bitMatrix = writer.encode(text, BarcodeFormat.QR_CODE, size, size)
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        for (x in 0 until size) {
            for (y in 0 until size) {
                bmp.setPixel(x, y, if (bitMatrix[x, y]) android.graphics.Color.BLACK else android.graphics.Color.WHITE)
            }
        }
        return bmp
    } catch (e: Exception) {
        return null
    }
}

private fun saveToGallery(context: Context, bitmap: Bitmap, referenceType: String, onSaved: (String) -> Unit) {
    val finalBitmap = if (referenceType == "a4_paper") {
        val qr = generateQRCodeBitmap("https://wearai.app/m/${UUID.randomUUID()}", 250)
        if (qr != null) {
            val mutableBmp = bitmap.copy(Bitmap.Config.ARGB_8888, true)
            val canvas = android.graphics.Canvas(mutableBmp)
            val paint = Paint().apply { isAntiAlias = true }
            canvas.drawBitmap(qr, (mutableBmp.width - 270).toFloat(), (mutableBmp.height - 270).toFloat(), paint)
            mutableBmp
        } else bitmap
    } else bitmap

    val name = "WearAI_Size_${System.currentTimeMillis()}"
    val values = ContentValues().apply {
        put(MediaStore.Images.Media.DISPLAY_NAME, name)
        put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/WearAI")
        }
    }
    val uri = context.contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
    uri?.let {
        context.contentResolver.openOutputStream(it)?.use { out ->
            finalBitmap.compress(Bitmap.CompressFormat.JPEG, 90, out)
        }
        Handler(Looper.getMainLooper()).post {
            Toast.makeText(context, "Saved & Analyzed ✔", Toast.LENGTH_SHORT).show()
            onSaved(it.toString())
        }
    }
}