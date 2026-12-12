package com.aistudio.fitmirror.qwertx.ui.screens

import android.content.Context
import android.graphics.BitmapFactory
import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.HelpOutline
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Save
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CenterAlignedTopAppBar
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.aistudio.fitmirror.qwertx.R
import com.aistudio.fitmirror.qwertx.data.BuyerMeasurementsRepository
import com.aistudio.fitmirror.qwertx.ui.components.FashionGradientButton
import com.aistudio.fitmirror.qwertx.ui.components.FashionImagePickerCard
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import java.io.File
import kotlinx.coroutines.launch

// ===========================
// ✅ STEP 1 - UPLOAD YOUR PHOTO
// ===========================
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TryOnStep1Screen(viewModel: TryOnViewModel, onNext: () -> Unit, onBack: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val userPhotoUri by viewModel.userPhotoUri.collectAsState()

    var waist by remember { mutableStateOf("") }
    var arm by remember { mutableStateOf("") }
    var chest by remember { mutableStateOf("") }
    var thigh by remember { mutableStateOf("") }
    var calf by remember { mutableStateOf("") }
    var isSavingMeasurements by remember { mutableStateOf(false) }

    var showMeasurementHelp by remember { mutableStateOf(false) }
    var showCameraHelp by remember { mutableStateOf(false) }

    val galleryLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri ->
        if (uri != null) viewModel.setUserPhoto(uri)
    }

    var cameraPhotoUri by remember { mutableStateOf<Uri?>(null) }
    val cameraLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.TakePicture()
    ) { success ->
        if (success && cameraPhotoUri != null) viewModel.setUserPhoto(cameraPhotoUri)
    }

    var hasCameraPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, android.Manifest.permission.CAMERA) ==
                    android.content.pm.PackageManager.PERMISSION_GRANTED
        )
    }
    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        hasCameraPermission = granted
        if (!granted) Toast.makeText(context, "Camera permission required", Toast.LENGTH_SHORT).show()
    }

    var animateIn by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { animateIn = true }

    Scaffold(
        topBar = {
            CenterAlignedTopAppBar(
                title = {
                    Text(
                        text = "YOUR PHOTO",
                        style = MaterialTheme.typography.titleMedium.copy(
                            fontWeight = FontWeight.Bold,
                            letterSpacing = 1.5.sp
                        )
                    )
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(imageVector = Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                colors = TopAppBarDefaults.centerAlignedTopAppBarColors(containerColor = Color.Transparent)
            )
        }
    ) { padding ->
        AnimatedVisibility(
            visible = animateIn,
            enter = fadeIn(animationSpec = tween(500)) + slideInVertically(initialOffsetY = { 40 }, animationSpec = tween(500))
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .padding(24.dp)
                    .verticalScroll(rememberScrollState()),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(24.dp)
            ) {
                Text(
                    text = "Upload a portrait of yourself. Avoid loose-fitting clothes or complex patterns for the best styling results.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(horizontal = 12.dp)
                )

                FashionImagePickerCard(
                    title = "Select Model Photo",
                    subtitle = "JPG or PNG • Clear lighting is best",
                    icon = Icons.Default.Person,
                    hasPhoto = userPhotoUri != null,
                    photoContent = {
                        AsyncImage(
                            model = userPhotoUri,
                            contentDescription = "Uploaded model image",
                            modifier = Modifier.fillMaxSize(),
                            contentScale = ContentScale.Crop
                        )
                    },
                    onClick = { galleryLauncher.launch("image/*") }
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Button(
                        onClick = { galleryLauncher.launch("image/*") },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Icon(Icons.Default.Person, null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(stringResource(R.string.tryon_select_gallery), fontSize = 14.sp)
                    }
                    Button(
                        onClick = {
                            if (!hasCameraPermission) {
                                permissionLauncher.launch(android.Manifest.permission.CAMERA)
                            } else {
                                val file = File(context.cacheDir, "camera_${System.currentTimeMillis()}.jpg")
                                cameraPhotoUri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
                                cameraPhotoUri?.let { cameraLauncher.launch(it) }
                            }
                        },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.secondary)
                    ) {
                        Icon(Icons.Default.CameraAlt, null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(stringResource(R.string.take_photo), fontSize = 14.sp)
                    }
                }

                Text(
                    text = stringResource(R.string.for_more_accurate_selection),
                    fontSize = 12.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center
                )

                OutlinedButton(
                    onClick = { showCameraHelp = true },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Icon(Icons.Default.HelpOutline, null, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(stringResource(R.string.important), fontSize = 14.sp)
                }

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

                Spacer(modifier = Modifier.height(24.dp))

                FashionGradientButton(
                    text = if (isSavingMeasurements) "SAVING..." else "NEXT",
                    onClick = {
                        scope.launch {
                            isSavingMeasurements = true
                            val bodyMeasurements = mapOf(
                                "chest" to chest.toDoubleOrNull(),
                                "waist" to waist.toDoubleOrNull(),
                                "arm" to arm.toDoubleOrNull(),
                                "thigh" to thigh.toDoubleOrNull(),
                                "calf" to calf.toDoubleOrNull()
                            ).mapNotNull { (key, value) -> value?.let { key to it } }.toMap()
                            if (bodyMeasurements.isNotEmpty() && !BuyerMeasurementsRepository().save(bodyMeasurements)) {
                                Toast.makeText(context, "Measurements were not synced for size-match emails.", Toast.LENGTH_LONG).show()
                            }
                            isSavingMeasurements = false
                            onNext()
                        }
                    },
                    enabled = userPhotoUri != null && !isSavingMeasurements,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(modifier = Modifier.height(16.dp))
            }
        }
    }

    if (showMeasurementHelp) {
        AlertDialog(
            onDismissRequest = { showMeasurementHelp = false },
            title = { Text(stringResource(R.string.important)) },
            text = { Text(stringResource(R.string.measurement_help_text)) },
            confirmButton = { TextButton(onClick = { showMeasurementHelp = false }) { Text("OK") } }
        )
    }

    if (showCameraHelp) {
        AlertDialog(
            onDismissRequest = { showCameraHelp = false },
            title = { Text(stringResource(R.string.important)) },
            text = { Text(stringResource(R.string.camera_help_text)) },
            confirmButton = { TextButton(onClick = { showCameraHelp = false }) { Text("OK") } }
        )
    }
}

// ===========================
// ✅ STEP 2 - SELECT CLOTHING
// ===========================
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TryOnStep2Screen(viewModel: TryOnViewModel, onGenerate: () -> Unit, onBack: () -> Unit) {
    val clothingUris by viewModel.clothingPhotoUris.collectAsState()

    val galleryLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetMultipleContents()
    ) { uris ->
        uris.forEach { viewModel.setClothingPhoto(it) }
    }

    Scaffold(
        topBar = {
            CenterAlignedTopAppBar(
                title = { Text("SELECT CLOTHING", fontWeight = FontWeight.Bold, letterSpacing = 1.5.sp) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back")
                    }
                },
                colors = TopAppBarDefaults.centerAlignedTopAppBarColors(containerColor = Color.Transparent)
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Text(
                text = "Choose the clothing items you want to try on. You can select up to 5 items.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center
            )

            if (clothingUris.isNotEmpty()) {
                LazyRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    items(clothingUris) { uri ->
                        Box(modifier = Modifier.size(100.dp)) {
                            AsyncImage(
                                model = uri,
                                contentDescription = null,
                                modifier = Modifier
                                    .fillMaxSize()
                                    .clip(RoundedCornerShape(12.dp))
                                    .border(2.dp, MaterialTheme.colorScheme.primary, RoundedCornerShape(12.dp)),
                                contentScale = ContentScale.Crop
                            )
                            IconButton(
                                onClick = { viewModel.removeClothingItem(uri) },
                                modifier = Modifier
                                    .align(Alignment.TopEnd)
                                    .size(28.dp)
                                    .background(MaterialTheme.colorScheme.error, CircleShape)
                            ) {
                                Icon(Icons.Default.Close, null, tint = Color.White, modifier = Modifier.size(16.dp))
                            }
                        }
                    }
                }
            }

            FashionImagePickerCard(
                title = if (clothingUris.isEmpty()) "Add Clothing" else "Add More (${clothingUris.size}/5)",
                subtitle = "JPG or PNG • Up to 5 items",
                icon = Icons.Default.Add,
                hasPhoto = false,
                photoContent = { },
                onClick = { if (clothingUris.size < 5) galleryLauncher.launch("image/*") }
            )

            Spacer(modifier = Modifier.weight(1f))

            FashionGradientButton(
                text = "GENERATE PREVIEW",
                onClick = onGenerate,
                enabled = clothingUris.isNotEmpty(),
                modifier = Modifier.fillMaxWidth()
            )

            // Same promise as the single-screen flow: in preview nothing is
            // rendered, and the buyer is told so right under the button.
            if (viewModel.isSellerTestMode) {
                Spacer(modifier = Modifier.height(10.dp))
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer)
                ) {
                    Text(
                        text = "🔒 Preview mode — no image is created here. After you buy a package, this button generates your real try-on.",
                        fontSize = 12.sp,
                        color = MaterialTheme.colorScheme.onSecondaryContainer,
                        modifier = Modifier.padding(14.dp)
                    )
                }
            }
        }
    }
}

// ===========================
// ✅ PROCESSING SCREEN
// ===========================
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProcessingScreen(
    viewModel: TryOnViewModel,
    onProcessComplete: () -> Unit,
    onRequiresPaywall: () -> Unit
) {
    val context = LocalContext.current
    val uiState by viewModel.uiState.collectAsState()

    LaunchedEffect(Unit) {
        viewModel.generateTryOn(
            context = context,
            onRequiresPaywall = onRequiresPaywall,
            onNavigateToResult = onProcessComplete
        )
    }

    Scaffold(
        topBar = {
            CenterAlignedTopAppBar(
                title = { Text("GENERATING...", fontWeight = FontWeight.Bold, letterSpacing = 1.5.sp) },
                colors = TopAppBarDefaults.centerAlignedTopAppBarColors(containerColor = Color.Transparent)
            )
        }
    ) { padding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentAlignment = Alignment.Center
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(24.dp)
            ) {
                CircularProgressIndicator(
                    modifier = Modifier.size(72.dp),
                    strokeWidth = 6.dp,
                    color = MaterialTheme.colorScheme.primary
                )
                Text(
                    text = stringResource(R.string.tryon_processing),
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Medium,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(horizontal = 32.dp)
                )
                Text(
                    text = "Please wait while AI creates your virtual try-on preview. This usually takes 15-25 seconds.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(horizontal = 40.dp)
                )
            }
        }
    }
}

// ===========================
// ✅ RESULT SCREEN
// ===========================
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ResultScreen(viewModel: TryOnViewModel, onTryAnother: () -> Unit, onBack: () -> Unit) {
    val context = LocalContext.current
    val resultBase64 by viewModel.resultImageBase64.collectAsState()
    val saveStatus by viewModel.saveStatus.collectAsState()

    val bitmap = remember(resultBase64) {
        resultBase64?.let {
            val bytes = android.util.Base64.decode(it, android.util.Base64.DEFAULT)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        }
    }

    LaunchedEffect(saveStatus) {
        if (saveStatus is SaveStatus.Success) {
            Toast.makeText(context, "Saved to your history!", Toast.LENGTH_SHORT).show()
            viewModel.resetSaveStatus()
        } else if (saveStatus is SaveStatus.Error) {
            Toast.makeText(context, (saveStatus as SaveStatus.Error).message, Toast.LENGTH_SHORT).show()
            viewModel.resetSaveStatus()
        }
    }

    Scaffold(
        topBar = {
            CenterAlignedTopAppBar(
                title = { Text(stringResource(R.string.tryon_result_title), fontWeight = FontWeight.Bold, letterSpacing = 1.5.sp) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back")
                    }
                },
                colors = TopAppBarDefaults.centerAlignedTopAppBarColors(containerColor = Color.Transparent)
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(24.dp)
                .verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            if (bitmap != null) {
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(450.dp),
                    shape = RoundedCornerShape(16.dp),
                    elevation = CardDefaults.cardElevation(defaultElevation = 4.dp)
                ) {
                    AsyncImage(
                        model = bitmap,
                        contentDescription = "Generated preview",
                        modifier = Modifier.fillMaxSize(),
                        contentScale = ContentScale.Fit
                    )
                }
            } else {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(450.dp)
                        .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(16.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    CircularProgressIndicator()
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                OutlinedButton(
                    onClick = {
                        resultBase64?.let { viewModel.shareImage(context, it) }
                    },
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Icon(Icons.Default.Share, null, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(stringResource(R.string.tryon_share))
                }

                Button(
                    onClick = { viewModel.saveResultImage(context) },
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(12.dp),
                    enabled = saveStatus !is SaveStatus.Saving
                ) {
                    Icon(Icons.Default.Save, null, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        if (saveStatus is SaveStatus.Saving) "Saving..." else stringResource(R.string.tryon_save)
                    )
                }
            }

            Spacer(modifier = Modifier.height(8.dp))

            FashionGradientButton(
                text = stringResource(R.string.tryon_try_another),
                onClick = {
                    viewModel.reset()
                    onTryAnother()
                },
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}