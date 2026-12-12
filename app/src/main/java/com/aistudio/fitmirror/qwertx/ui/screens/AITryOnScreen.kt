package com.aistudio.fitmirror.qwertx.ui.screens

import android.content.ContentValues
import android.content.Intent
import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.provider.MediaStore
import android.net.Uri
import android.widget.Toast
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import java.io.File
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.HelpOutline
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.aistudio.fitmirror.qwertx.ui.theme.LuxurySurfaceVariant
import com.aistudio.fitmirror.qwertx.ui.theme.SuccessGreen
import com.aistudio.fitmirror.qwertx.FreeTrialPolicy
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.ContextCompat
import coil.compose.rememberAsyncImagePainter
import coil.request.ImageRequest
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.InputStream
import com.aistudio.fitmirror.qwertx.R
import com.aistudio.fitmirror.qwertx.data.BuyerMeasurementsRepository
import com.aistudio.fitmirror.qwertx.data.api.ApiClient
import com.aistudio.fitmirror.qwertx.data.api.GenerateImageRequest

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AITryOnScreen(viewModel: TryOnViewModel, onBack: () -> Unit) {
    val context = LocalContext.current

    // Saving needs WRITE_EXTERNAL_STORAGE only below Android 10; the launcher is
    // declared here so the button deep in the result block can reach it.
    var pendingSaveBase64 by remember { mutableStateOf<String?>(null) }
    val savePermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val data = pendingSaveBase64
        pendingSaveBase64 = null
        if (granted && data != null) {
            val ok = saveTryOnToGallery(context, data)
            Toast.makeText(context, if (ok) "Saved to your gallery" else "Could not save the image", Toast.LENGTH_SHORT).show()
        } else if (!granted) {
            Toast.makeText(context, "Storage permission is needed to save", Toast.LENGTH_LONG).show()
        }
    }
    var fullBodyPhotoUri by remember { mutableStateOf<Uri?>(null) }
    var clothingPhotoUris by remember { mutableStateOf<List<Uri>>(emptyList()) }
    var isGenerating by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    val maxClothingPhotos = if (viewModel.isSellerTestMode) FreeTrialPolicy.maxClothingPhotosForFreeTrial() else 5

    // ✅ State جدید برای تصویر تولید شده
    var generatedImageBase64 by remember { mutableStateOf<String?>(null) }

    var waist by remember { mutableStateOf("") }
    var arm by remember { mutableStateOf("") }
    var chest by remember { mutableStateOf("") }
    var thigh by remember { mutableStateOf("") }
    var calf by remember { mutableStateOf("") }
    var showMeasurementHelp by remember { mutableStateOf(false) }
    var showCameraHelp by remember { mutableStateOf(false) }

    var pendingImageUri by remember { mutableStateOf<Uri?>(null) }
    var showImagePreviewDialog by remember { mutableStateOf(false) }
    var lassoSourceUri by remember { mutableStateOf<Uri?>(null) }
    var showLassoDialog by remember { mutableStateOf(false) }
    // Shown when someone taps Generate while still in the preview walkthrough.
    var showPreviewLockedDialog by remember { mutableStateOf(false) }

    val scope = rememberCoroutineScope()

    // ✅ مجوز دوربین — فقط هنگام نیاز درخواست شود
    val cameraPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (!granted) {
            errorMessage = "Camera permission is required to take photos"
        }
    }

    val fullBodyGalleryLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri: Uri? -> fullBodyPhotoUri = uri; errorMessage = null }

    var cameraPhotoUri by remember { mutableStateOf<Uri?>(null) }
    val fullBodyCameraLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.TakePicture()
    ) { success ->
        if (success && cameraPhotoUri != null) {
            fullBodyPhotoUri = cameraPhotoUri
            errorMessage = null
        }
    }

    val clothingLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri: Uri? ->
        if (uri != null) {
            pendingImageUri = uri
            showImagePreviewDialog = true
        }
    }

    if (showImagePreviewDialog && pendingImageUri != null) {
        ImagePreviewDialog(
            imageUri = pendingImageUri!!,
            context = context,
            onOk = {
                if (clothingPhotoUris.size < maxClothingPhotos) clothingPhotoUris = clothingPhotoUris + pendingImageUri!!
                showImagePreviewDialog = false
                pendingImageUri = null
            },
            onSelect = {
                lassoSourceUri = pendingImageUri
                showImagePreviewDialog = false
                showLassoDialog = true
            },
            onDismiss = {
                showImagePreviewDialog = false
                pendingImageUri = null
            }
        )
    }

    if (showLassoDialog && lassoSourceUri != null) {
        LassoSelectionDialog(
            imageUri = lassoSourceUri!!,
            context = context,
            onConfirm = { croppedBitmap ->
                val uri = saveBitmapToCache(context, croppedBitmap)
                if (uri != null && clothingPhotoUris.size < maxClothingPhotos) clothingPhotoUris = clothingPhotoUris + uri
                showLassoDialog = false
                lassoSourceUri = null
                pendingImageUri = null
            },
            onDismiss = {
                showLassoDialog = false
                lassoSourceUri = null
                pendingImageUri = null
            }
        )
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("AI Try-On", fontWeight = FontWeight.Bold) },
                navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.Default.ArrowBack, contentDescription = "Back") } },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.surface)
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier.fillMaxSize().padding(padding).verticalScroll(rememberScrollState()).padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text("👗 AI Virtual Try-On", fontSize = 28.sp, fontWeight = FontWeight.ExtraBold, color = MaterialTheme.colorScheme.primary)
            Spacer(modifier = Modifier.height(8.dp))
            Text("Upload your photos and let AI do the magic!", fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
            Spacer(modifier = Modifier.height(32.dp))

            // بخش ۱: عکس قدی
            Card(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.3f))) {
                Column(modifier = Modifier.padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("1️⃣ Your Full Body Photo", fontSize = 16.sp, fontWeight = FontWeight.Bold)
                    Spacer(modifier = Modifier.height(8.dp))
                    Text("Upload a clear full-body photo of yourself", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
                    Spacer(modifier = Modifier.height(16.dp))
                    if (fullBodyPhotoUri == null) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Button(
                                onClick = { fullBodyGalleryLauncher.launch("image/*") },
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp)
                            ) {
                                Icon(Icons.Default.PhotoLibrary, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(stringResource(R.string.tryon_select_gallery), fontSize = 14.sp)
                            }

                            // ✅ Take Photo — فقط اینجا مجوز دوربین درخواست شود
                            Button(
                                onClick = {
                                    val hasPermission = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
                                    if (!hasPermission) {
                                        cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                                    } else {
                                        try {
                                            val file = java.io.File(context.cacheDir, "camera_${System.currentTimeMillis()}.jpg")
                                            cameraPhotoUri = androidx.core.content.FileProvider.getUriForFile(
                                                context,
                                                "${context.packageName}.fileprovider",
                                                file
                                            )
                                            cameraPhotoUri?.let { fullBodyCameraLauncher.launch(it) }
                                        } catch (e: Exception) {
                                            errorMessage = "Camera error: ${e.message}"
                                        }
                                    }
                                },
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.secondary)
                            ) {
                                Icon(Icons.Default.CameraAlt, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(stringResource(R.string.take_photo), fontSize = 14.sp)
                            }
                        }

                        Spacer(modifier = Modifier.height(8.dp))
                        Text(
                            text = stringResource(R.string.for_more_accurate_selection),
                            fontSize = 12.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )

                        Spacer(modifier = Modifier.height(12.dp))

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.End
                        ) {
                            OutlinedButton(
                                onClick = { showCameraHelp = true },
                                shape = RoundedCornerShape(12.dp)
                            ) {
                                Icon(Icons.Default.HelpOutline, null, modifier = Modifier.size(18.dp))
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(stringResource(R.string.important), fontSize = 14.sp)
                            }
                        }
                    } else {
                        Box(modifier = Modifier.fillMaxWidth().height(300.dp).clip(RoundedCornerShape(12.dp)).border(2.dp, MaterialTheme.colorScheme.primary, RoundedCornerShape(12.dp))) {
                            androidx.compose.foundation.Image(
                                painter = rememberAsyncImagePainter(ImageRequest.Builder(context).data(fullBodyPhotoUri).build()),
                                contentDescription = null, modifier = Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                            IconButton(onClick = { fullBodyPhotoUri = null },
                                modifier = Modifier.align(Alignment.TopEnd).padding(8.dp).background(MaterialTheme.colorScheme.error, RoundedCornerShape(20.dp))) {
                                Icon(Icons.Default.Close, contentDescription = "Remove", tint = Color.White, modifier = Modifier.size(20.dp))
                            }
                            Icon(Icons.Default.CheckCircle, contentDescription = null, tint = SuccessGreen, modifier = Modifier.align(Alignment.TopStart).padding(8.dp).size(32.dp))
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(24.dp))

            // بخش ۲: عکس‌های لباس
            Card(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.3f))) {
                Column(modifier = Modifier.padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("2️⃣ Clothing Photos (up to $maxClothingPhotos)", fontSize = 16.sp, fontWeight = FontWeight.Bold)
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(if (viewModel.isSellerTestMode) "Free trial allows up to 3 clothing photos. After that, you must buy a pack." else "Add multiple items: shirt, hat, pants...", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
                    Spacer(modifier = Modifier.height(16.dp))
                    if (clothingPhotoUris.isNotEmpty()) {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
                            items(clothingPhotoUris) { uri ->
                                Box(modifier = Modifier.size(80.dp).clip(RoundedCornerShape(10.dp)).border(2.dp, MaterialTheme.colorScheme.primary, RoundedCornerShape(10.dp))) {
                                    androidx.compose.foundation.Image(
                                        painter = rememberAsyncImagePainter(ImageRequest.Builder(context).data(uri).build()),
                                        contentDescription = null, modifier = Modifier.fillMaxSize(), contentScale = ContentScale.Fit)
                                    IconButton(onClick = { clothingPhotoUris = clothingPhotoUris - uri },
                                        modifier = Modifier.align(Alignment.TopEnd).size(24.dp).background(MaterialTheme.colorScheme.error, RoundedCornerShape(12.dp))) {
                                        Icon(Icons.Default.Close, contentDescription = "Remove", tint = Color.White, modifier = Modifier.size(12.dp))
                                    }
                                }
                            }
                        }
                        Spacer(modifier = Modifier.height(12.dp))
                    }
                    if (clothingPhotoUris.size < maxClothingPhotos) {
                        Button(onClick = { clothingLauncher.launch("image/*") }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) {
                            Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("Add Clothing Photo", fontSize = 14.sp)
                        }
                    } else {
                        Text("Maximum $maxClothingPhotos clothing photos added", fontSize = 12.sp, color = MaterialTheme.colorScheme.primary)
                    }
                }
            }

            Spacer(modifier = Modifier.height(24.dp))

            // بخش ۳: فیلدهای اندازه دلخواه (پایین صفحه)
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.3f))
            ) {
                Column(modifier = Modifier.padding(20.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = stringResource(R.string.optional_body_measurements),
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold
                        )
                        IconButton(onClick = { showMeasurementHelp = true }) {
                            Icon(Icons.Default.HelpOutline, "Help", tint = MaterialTheme.colorScheme.primary)
                        }
                    }
                    Spacer(modifier = Modifier.height(16.dp))

                    OutlinedTextField(
                        value = waist,
                        onValueChange = { if (it.all { c -> c.isDigit() || c == '.' }) waist = it },
                        label = { Text("${stringResource(R.string.waist_circumference)} (cm)") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(modifier = Modifier.height(12.dp))

                    OutlinedTextField(
                        value = arm,
                        onValueChange = { if (it.all { c -> c.isDigit() || c == '.' }) arm = it },
                        label = { Text("${stringResource(R.string.arm_circumference)} (cm)") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(modifier = Modifier.height(12.dp))

                    OutlinedTextField(
                        value = chest,
                        onValueChange = { if (it.all { c -> c.isDigit() || c == '.' }) chest = it },
                        label = { Text("${stringResource(R.string.chest_circumference)} (cm)") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(modifier = Modifier.height(12.dp))

                    OutlinedTextField(
                        value = thigh,
                        onValueChange = { if (it.all { c -> c.isDigit() || c == '.' }) thigh = it },
                        label = { Text("${stringResource(R.string.thigh_circumference)} (cm)") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(modifier = Modifier.height(12.dp))

                    OutlinedTextField(
                        value = calf,
                        onValueChange = { if (it.all { c -> c.isDigit() || c == '.' }) calf = it },
                        label = { Text("${stringResource(R.string.calf_circumference)} (cm)") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }

            Spacer(modifier = Modifier.height(32.dp))

            if (errorMessage != null) {
                Card(modifier = Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer)) {
                    Text(text = errorMessage!!, color = MaterialTheme.colorScheme.onErrorContainer, modifier = Modifier.padding(16.dp), style = MaterialTheme.typography.bodySmall)
                }
                Spacer(modifier = Modifier.height(16.dp))
            }

            // ✅ دکمه Generate — بدون پارامتر تکراری + API واقعی
            Button(
                onClick = {
                    if (fullBodyPhotoUri == null) { errorMessage = "Please upload your full body photo!"; return@Button }
                    if (clothingPhotoUris.isEmpty()) { errorMessage = "Please add at least one clothing photo!"; return@Button }
                    // Preview mode walks through the whole flow without rendering.
                    // Nothing reaches the backend, so a preview costs no credit and
                    // needs no API key. The buyer is told when the render unlocks.
                    if (viewModel.isSellerTestMode) { showPreviewLockedDialog = true; return@Button }
                    scope.launch {
                        isGenerating = true
                        errorMessage = null
                        try {
                            val bodyMeasurements = mapOf(
                                "chest" to chest.toDoubleOrNull(),
                                "waist" to waist.toDoubleOrNull(),
                                "arm" to arm.toDoubleOrNull(),
                                "thigh" to thigh.toDoubleOrNull(),
                                "calf" to calf.toDoubleOrNull()
                            ).mapNotNull { (key, value) -> value?.let { key to it } }.toMap()
                            // Best effort, and deliberately quiet: the measurements already
                            // go to the model in the prompt above. Failing to store them only
                            // affects the seller's size-match emails, so it must not look
                            // like the generation failed.
                            if (bodyMeasurements.isNotEmpty() && !BuyerMeasurementsRepository().save(bodyMeasurements)) {
                                android.util.Log.w("AITryOn", "measurements not stored")
                            }
                            val fullBodyBase64 = uriToBase64(context, fullBodyPhotoUri!!)
                            val clothingBase64List = clothingPhotoUris.map { uriToBase64(context, it) }

                            // Measurements and pose go to the model as text. They used
                            // to be saved for the seller's size-match emails and then
                            // ignored here, so filling them changed nothing about the
                            // picture -- which is what a seller expects it to do.
                            val fitLines = bodyMeasurements.entries.joinToString(", ") { (key, value) ->
                                "$key ${value.toInt()} cm"
                            }
                            val promptParts = mutableListOf(
                                "Dress the person in the garment exactly as shown, at its real length — full-length sleeves and full-length trousers down to the ankles. Never shorten, crop or turn trousers into shorts.",
                                "Keep the person's face, hair, body position, pose, hands, background and camera angle exactly as in the original photo. Only the clothing changes."
                            )
                            if (fitLines.isNotEmpty()) {
                                promptParts.add("Fit the garment to these body measurements: $fitLines.")
                            }
                            // A heavy body in a garment cut for a smaller one has to
                            // look tight, not be quietly resized to fit. That is the
                            // whole point of typing the measurements in.
                            val chestCm = chest.toDoubleOrNull() ?: 0.0
                            val waistCm = waist.toDoubleOrNull() ?: 0.0
                            if (chestCm >= 110 || waistCm >= 95) {
                                promptParts.add(
                                    "The body is larger than the garment. Render the garment TIGHT on it: " +
                                        "fabric stretched across the chest and stomach, buttons straining and " +
                                        "pulling open at the front, seams taut, the belly pressing visibly " +
                                        "through the fabric. Do not enlarge the garment to make it fit."
                                )
                            }
                            val request = GenerateImageRequest(
                                userPhotoBase64 = fullBodyBase64,
                                clothingPhotosBase64 = clothingBase64List,
                                prompt = promptParts.joinToString(" ")
                            )
                            val response = ApiClient.api.generateImage(request)

                            if (response.success && !response.imageBase64.isNullOrEmpty()) {
                                generatedImageBase64 = response.imageBase64
                                errorMessage = "✅ Image generated successfully!"
                            } else {
                                errorMessage = response.error ?: "Failed to generate image"
                            }
                        } catch (e: Exception) {
                            errorMessage = "Error: ${e.message}"
                        } finally {
                            isGenerating = false
                        }
                    }
                },
                enabled = !isGenerating && fullBodyPhotoUri != null && clothingPhotoUris.isNotEmpty(),
                modifier = Modifier.fillMaxWidth().height(56.dp),
                shape = RoundedCornerShape(28.dp)
            ) {
                if (isGenerating) {
                    CircularProgressIndicator(color = MaterialTheme.colorScheme.onPrimary, modifier = Modifier.size(24.dp))
                    Spacer(modifier = Modifier.width(12.dp))
                    Text("Generating… about 30s", fontWeight = FontWeight.Bold)
                } else {
                    Text("🎨 Generate Try-On", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                }
            }

            // The preview is a walkthrough, so the button above is real but the
            // render is not. Saying so here, under the button, is what stops the
            // "I clicked it and nothing happened" support message.
            if (viewModel.isSellerTestMode) {
                Spacer(modifier = Modifier.height(12.dp))
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Text(
                        text = "🔒 Preview mode — no image is created here. After you buy a package, this button generates your real try-on.",
                        color = MaterialTheme.colorScheme.onSecondaryContainer,
                        style = MaterialTheme.typography.bodySmall,
                        modifier = Modifier.padding(14.dp)
                    )
                }
            }

            if (showPreviewLockedDialog) {
                AlertDialog(
                    onDismissRequest = { showPreviewLockedDialog = false },
                    title = { Text("Image unlocks with a package") },
                    text = {
                        Text(
                            "You are previewing the full flow: your photo, the clothing and the " +
                                "measurements are all collected, but nothing is generated yet. " +
                                "After you buy a package this button creates the real try-on image."
                        )
                    },
                    confirmButton = {
                        TextButton(onClick = { showPreviewLockedDialog = false }) { Text("Got it") }
                    }
                )
            }

            val resultBase64 = generatedImageBase64
            if (resultBase64 != null) {
                Spacer(modifier = Modifier.height(24.dp))
                Card(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(16.dp)) {
                    val imageBytes = android.util.Base64.decode(resultBase64, android.util.Base64.DEFAULT)
                    val bmp = android.graphics.BitmapFactory.decodeByteArray(imageBytes, 0, imageBytes.size)
                    if (bmp != null) {
                        androidx.compose.foundation.Image(
                            bitmap = bmp.asImageBitmap(),
                            contentDescription = "Result",
                            modifier = Modifier.fillMaxWidth().height(500.dp),
                            contentScale = ContentScale.Crop
                        )
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))

                // The result is the whole point of the flow: it has to be
                // possible to keep it or send it somewhere without a screenshot.
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    OutlinedButton(
                        onClick = {
                            val needsPermission = Build.VERSION.SDK_INT < Build.VERSION_CODES.Q &&
                                ContextCompat.checkSelfPermission(context, Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED
                            if (needsPermission) {
                                pendingSaveBase64 = resultBase64
                                savePermissionLauncher.launch(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                            } else {
                                val ok = saveTryOnToGallery(context, resultBase64)
                                Toast.makeText(context, if (ok) "Saved to your gallery" else "Could not save the image", Toast.LENGTH_SHORT).show()
                            }
                        },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Text("Save to Gallery", fontSize = 12.sp)
                    }
                    Button(
                        onClick = { shareTryOn(context, resultBase64) },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Text("Share", fontSize = 12.sp)
                    }
                }
            }

            Spacer(modifier = Modifier.height(16.dp))
            Text("💡 Tip: For best results, use clear, well-lit photos", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
        }
    }

            Spacer(modifier = Modifier.height(16.dp))
            Text("💡 Tip: For best results, use clear, well-lit photos", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)

    if (showMeasurementHelp) {
        AlertDialog(
            onDismissRequest = { showMeasurementHelp = false },
            title = { Text(stringResource(R.string.important)) },
            text = { Text(stringResource(R.string.measurement_help_text)) },
            confirmButton = {
                TextButton(onClick = { showMeasurementHelp = false }) { Text("OK") }
            }
        )
    }

    if (showCameraHelp) {
        AlertDialog(
            onDismissRequest = { showCameraHelp = false },
            title = { Text(stringResource(R.string.important)) },
            text = { Text(stringResource(R.string.camera_help_text)) },
            confirmButton = {
                TextButton(onClick = { showCameraHelp = false }) { Text("OK") }
            }
        )
    }
}

@Composable
fun ImagePreviewDialog(imageUri: Uri, context: Context, onOk: () -> Unit, onSelect: () -> Unit, onDismiss: () -> Unit) {
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Box(modifier = Modifier.fillMaxSize().background(Color.Black)) {
            Column(modifier = Modifier.fillMaxSize().padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text("Clothing Photo", fontWeight = FontWeight.Bold, fontSize = 18.sp, color = Color.White)
                Spacer(modifier = Modifier.height(4.dp))
                Text("Add as-is or select a specific item", fontSize = 14.sp, color = Color.White.copy(alpha = 0.7f), textAlign = TextAlign.Center)
                Spacer(modifier = Modifier.height(16.dp))
                Box(modifier = Modifier.fillMaxWidth().weight(1f).clip(RoundedCornerShape(12.dp)).background(LuxurySurfaceVariant)) {
                    androidx.compose.foundation.Image(
                        painter = rememberAsyncImagePainter(ImageRequest.Builder(context).data(imageUri).build()),
                        contentDescription = null,
                        modifier = Modifier.fillMaxSize().padding(16.dp),
                        contentScale = ContentScale.Fit
                    )
                }
                Spacer(modifier = Modifier.height(16.dp))
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    OutlinedButton(onClick = onDismiss, modifier = Modifier.weight(1f), colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White)) { Text("Cancel") }
                    OutlinedButton(onClick = onSelect, modifier = Modifier.weight(1f), colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White)) { Text("Select") }
                    Button(onClick = onOk, modifier = Modifier.weight(1f)) { Text("Ok") }
                }
            }
        }
    }
}

@Composable
fun LassoSelectionDialog(imageUri: Uri, context: Context, onConfirm: (Bitmap) -> Unit, onDismiss: () -> Unit) {
    var bitmap by remember { mutableStateOf<Bitmap?>(null) }
    val allLassoPaths = remember { mutableStateListOf<List<Offset>>() }
    val currentPath = remember { mutableStateListOf<Offset>() }
    var imageSize by remember { mutableStateOf(IntSize.Zero) }

    LaunchedEffect(imageUri) {
        withContext(Dispatchers.IO) {
            val stream = context.contentResolver.openInputStream(imageUri)
            bitmap = BitmapFactory.decodeStream(stream)
            stream?.close()
        }
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false, dismissOnBackPress = true, dismissOnClickOutside = false)
    ) {
        Box(modifier = Modifier.fillMaxSize().background(Color.Black)) {
            Box(modifier = Modifier.fillMaxWidth().fillMaxHeight(0.88f).align(Alignment.TopCenter).onGloballyPositioned { coords -> imageSize = coords.size }) {
                if (bitmap != null) {
                    androidx.compose.foundation.Image(bitmap = bitmap!!.asImageBitmap(), contentDescription = null, modifier = Modifier.fillMaxSize(), contentScale = ContentScale.Fit)
                }
                androidx.compose.foundation.Canvas(modifier = Modifier.fillMaxSize().pointerInput(Unit) {
                    detectDragGestures(
                        onDragStart = { offset -> currentPath.clear(); currentPath.add(offset) },
                        onDrag = { change, _ -> currentPath.add(change.position) },
                        onDragEnd = {
                            if (currentPath.size > 3) { currentPath.add(currentPath.first()); allLassoPaths.add(currentPath.toList()) }
                            currentPath.clear()
                        }
                    )
                }) {
                    allLassoPaths.forEach { points ->
                        if (points.size > 1) {
                            val path = Path()
                            path.moveTo(points.first().x, points.first().y)
                            for (i in 1 until points.size) path.lineTo(points[i].x, points[i].y)
                            drawPath(path = path, color = Color(0xFF6366F1), style = Stroke(width = 3.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
                            drawPath(path = path, color = Color(0x336366F1))
                        }
                    }
                    if (currentPath.size > 1) {
                        val path = Path()
                        path.moveTo(currentPath.first().x, currentPath.first().y)
                        for (i in 1 until currentPath.size) path.lineTo(currentPath[i].x, currentPath[i].y)
                        drawPath(path = path, color = Color(0xFFFF9800), style = Stroke(width = 2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
                    }
                }
            }
            Text(text = "Draw around items — draw multiple times for multiple items", fontSize = 12.sp, color = Color.White, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().align(Alignment.TopCenter).background(Color(0x88000000)).padding(8.dp))
            Row(modifier = Modifier.fillMaxWidth().align(Alignment.BottomCenter).background(Color(0xCC000000)).padding(12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { allLassoPaths.clear(); currentPath.clear() }, modifier = Modifier.weight(1f), colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White)) { Text("Clear All") }
                OutlinedButton(onClick = onDismiss, modifier = Modifier.weight(1f), colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White)) { Text("Cancel") }
                Button(onClick = { val bmp = bitmap; if (bmp != null && allLassoPaths.isNotEmpty() && imageSize != IntSize.Zero) { onConfirm(cropMultipleLassoTransparent(bmp, allLassoPaths, imageSize)) } }, modifier = Modifier.weight(1f), enabled = allLassoPaths.isNotEmpty()) { Text("Confirm") }
            }
        }
    }
}

fun cropMultipleLassoTransparent(bitmap: Bitmap, allPaths: List<List<Offset>>, viewSize: IntSize): Bitmap {
    val scaleX = bitmap.width.toFloat() / viewSize.width
    val scaleY = bitmap.height.toFloat() / viewSize.height
    val maskBitmap = Bitmap.createBitmap(bitmap.width, bitmap.height, Bitmap.Config.ARGB_8888)
    val maskCanvas = Canvas(maskBitmap)
    val maskPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = android.graphics.Color.WHITE }
    var minX = bitmap.width.toFloat(); var maxX = 0f; var minY = bitmap.height.toFloat(); var maxY = 0f
    allPaths.forEach { points ->
        val scaledPoints = points.map { android.graphics.PointF(it.x * scaleX, it.y * scaleY) }
        val path = android.graphics.Path()
        path.moveTo(scaledPoints.first().x, scaledPoints.first().y)
        scaledPoints.drop(1).forEach { path.lineTo(it.x, it.y) }
        path.close()
        maskCanvas.drawPath(path, maskPaint)
        minX = minOf(minX, scaledPoints.minOf { it.x }.coerceIn(0f, bitmap.width.toFloat()))
        maxX = maxOf(maxX, scaledPoints.maxOf { it.x }.coerceIn(0f, bitmap.width.toFloat()))
        minY = minOf(minY, scaledPoints.minOf { it.y }.coerceIn(0f, bitmap.height.toFloat()))
        maxY = maxOf(maxY, scaledPoints.maxOf { it.y }.coerceIn(0f, bitmap.height.toFloat()))
    }
    val result = Bitmap.createBitmap(bitmap.width, bitmap.height, Bitmap.Config.ARGB_8888)
    val resultCanvas = Canvas(result)
    resultCanvas.drawBitmap(bitmap, 0f, 0f, null)
    val maskPaint2 = Paint().apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_IN) }
    resultCanvas.drawBitmap(maskBitmap, 0f, 0f, maskPaint2)
    val width = (maxX - minX).toInt().coerceAtLeast(1)
    val height = (maxY - minY).toInt().coerceAtLeast(1)
    return Bitmap.createBitmap(result, minX.toInt(), minY.toInt(), width, height)
}

fun saveBitmapToCache(context: Context, bitmap: Bitmap): Uri? {
    return try {
        val file = java.io.File(context.cacheDir, "lasso_${System.currentTimeMillis()}.png")
        val out = java.io.FileOutputStream(file)
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
        out.flush(); out.close()
        androidx.core.content.FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
    } catch (e: Exception) { null }
}

suspend fun uriToBase64(context: Context, uri: Uri): String = withContext(Dispatchers.IO) {
    val inputStream: InputStream? = context.contentResolver.openInputStream(uri)
    val bitmap = BitmapFactory.decodeStream(inputStream)
    inputStream?.close()
    val byteArrayOutputStream = ByteArrayOutputStream()
    bitmap.compress(Bitmap.CompressFormat.JPEG, 80, byteArrayOutputStream)
    Base64.encodeToString(byteArrayOutputStream.toByteArray(), Base64.NO_WRAP)
}
/**
 * Writes a generated try-on into the device gallery.
 *
 * MediaStore on API 29+ needs no permission at all; below that the caller has
 * already asked for WRITE_EXTERNAL_STORAGE. Returns false rather than throwing
 * so the button can tell the seller what happened.
 */
private fun saveTryOnToGallery(context: android.content.Context, base64: String): Boolean {
    return try {
        val bytes = android.util.Base64.decode(base64, android.util.Base64.DEFAULT)
        val name = "wearai_tryon_${System.currentTimeMillis()}.jpg"
        val values = ContentValues().apply {
            put(MediaStore.Images.Media.DISPLAY_NAME, name)
            put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/WearAI")
                put(MediaStore.Images.Media.IS_PENDING, 1)
            }
        }

        val resolver = context.contentResolver
        val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values) ?: return false
        resolver.openOutputStream(uri)?.use { it.write(bytes) } ?: return false

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            values.clear()
            values.put(MediaStore.Images.Media.IS_PENDING, 0)
            resolver.update(uri, values, null, null)
        }
        true
    } catch (e: Exception) {
        android.util.Log.w("AITryOn", "save failed: ${e.message}")
        false
    }
}

/** Hands the image to the system share sheet via the app's FileProvider. */
private fun shareTryOn(context: android.content.Context, base64: String) {
    try {
        val bytes = android.util.Base64.decode(base64, android.util.Base64.DEFAULT)
        val dir = File(context.cacheDir, "shared").apply { mkdirs() }
        val file = File(dir, "wearai_tryon.jpg")
        file.writeBytes(bytes)

        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "image/jpeg"
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(intent, "Share your try-on"))
    } catch (e: Exception) {
        android.util.Log.w("AITryOn", "share failed: ${e.message}")
        Toast.makeText(context, "Could not share the image", Toast.LENGTH_SHORT).show()
    }
}
