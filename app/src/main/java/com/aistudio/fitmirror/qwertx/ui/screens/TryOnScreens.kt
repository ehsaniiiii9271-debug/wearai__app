package com.aistudio.fitmirror.qwertx.ui.screens

import android.app.Activity
import android.content.Context
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import android.media.projection.MediaProjectionManager

import android.net.Uri
import android.graphics.BitmapFactory
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult

import androidx.compose.animation.*
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.ImageBitmap
import android.graphics.Bitmap
import java.io.File
import java.io.FileOutputStream
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Rect
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Clear
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Checkroom
import androidx.compose.material.icons.filled.Save
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CloudUpload
import androidx.compose.material.icons.outlined.Checkroom
import androidx.compose.material.icons.outlined.Face
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.foundation.clickable
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage



import android.content.Intent
import android.provider.Settings

import com.aistudio.fitmirror.qwertx.R
import com.aistudio.fitmirror.qwertx.ui.components.FashionCard
import com.aistudio.fitmirror.qwertx.ui.components.FashionGradient
import com.aistudio.fitmirror.qwertx.ui.components.FashionGradientButton
import com.aistudio.fitmirror.qwertx.ui.components.FashionImagePickerCard

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TryOnStep1Screen(viewModel: TryOnViewModel, onNext: () -> Unit, onBack: () -> Unit) {
    val userPhotoUri by viewModel.userPhotoUri.collectAsState()
    val launcher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri ->
        viewModel.setUserPhoto(uri)
    }

    var animateIn by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        animateIn = true
    }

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
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                            contentDescription = "Back"
                        )
                    }
                },
                colors = TopAppBarDefaults.centerAlignedTopAppBarColors(
                    containerColor = Color.Transparent
                )
            )
        }
    ) { padding ->
        AnimatedVisibility(
            visible = animateIn,
            enter = fadeIn(animationSpec = tween(500)) + slideInVertically(
                initialOffsetY = { 40 },
                animationSpec = tween(500)
            )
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
                    onClick = { launcher.launch("image/*") }
                )

                Spacer(modifier = Modifier.height(24.dp))

                FashionGradientButton(
                    text = "NEXT",
                    onClick = { onNext() },
                    enabled = userPhotoUri != null,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(modifier = Modifier.height(16.dp))
            }
        }
    }
}
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CropScreen(
    uri: Uri,
    onCropSuccess: (Uri) -> Unit,
    onCancel: () -> Unit
) {
    val context = LocalContext.current
    var bitmap by remember { mutableStateOf<Bitmap?>(null) }
    
    LaunchedEffect(uri) {
        try {
            val inputStream = context.contentResolver.openInputStream(uri)
            bitmap = BitmapFactory.decodeStream(inputStream)
            inputStream?.close()
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }
    
    var scale by remember { mutableStateOf(1f) }
    var offset by remember { mutableStateOf(Offset.Zero) }
    var frameSize by remember { mutableStateOf(androidx.compose.ui.unit.IntSize.Zero) }

    Scaffold(
        topBar = {
            CenterAlignedTopAppBar(
                title = { Text("CROP CLOTHING") },
                navigationIcon = {
                    IconButton(onClick = onCancel) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Cancel")
                    }
                },
                actions = {
                    TextButton(onClick = {
                        bitmap?.let { source ->
                            try {
                                val frameWidth = frameSize.width
                                val frameHeight = frameSize.height
                                if (frameWidth == 0 || frameHeight == 0) return@TextButton
                                
                                // Calculate scale ratio between source bitmap and display
                                val displayAspectRatio = frameWidth.toFloat() / frameHeight.toFloat()
                                val sourceAspectRatio = source.width.toFloat() / source.height.toFloat()
                                
                                val baseScale = if (sourceAspectRatio > displayAspectRatio) {
                                    frameHeight.toFloat() / source.height.toFloat()
                                } else {
                                    frameWidth.toFloat() / source.width.toFloat()
                                }
                                
                                val totalScale = baseScale * scale
                                
                                // Calculate crop rect
                                val cropWidth = (frameWidth / totalScale).toInt().coerceAtMost(source.width)
                                val cropHeight = (frameHeight / totalScale).toInt().coerceAtMost(source.height)
                                
                                val centerX = source.width / 2f - (offset.x / totalScale)
                                val centerY = source.height / 2f - (offset.y / totalScale)
                                
                                val cropX = (centerX - cropWidth / 2f).toInt().coerceIn(0, source.width - cropWidth)
                                val cropY = (centerY - cropHeight / 2f).toInt().coerceIn(0, source.height - cropHeight)
                                
                                val croppedBitmap = Bitmap.createBitmap(source, cropX, cropY, cropWidth, cropHeight)
                                
                                val file = File(context.cacheDir, "cropped_clothing_${System.currentTimeMillis()}.jpg")
                                val out = FileOutputStream(file)
                                croppedBitmap.compress(Bitmap.CompressFormat.JPEG, 100, out)
                                out.flush()
                                out.close()
                                
                                onCropSuccess(Uri.fromFile(file))
                            } catch (e: Exception) {
                                e.printStackTrace()
                                onCancel()
                            }
                        }
                    }) {
                        Text("CROP & SAVE", fontWeight = FontWeight.Bold)
                    }
                },
                colors = TopAppBarDefaults.centerAlignedTopAppBarColors(containerColor = Color.Transparent)
            )
        }
    ) { padding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .background(Color.Black),
            contentAlignment = Alignment.Center
        ) {
            if (bitmap != null) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .aspectRatio(1f) // Square crop frame
                        .onGloballyPositioned { frameSize = it.size }
                        .clipToBounds()
                        .pointerInput(Unit) {
                            detectTransformGestures { _, pan, zoom, _ ->
                                scale = (scale * zoom).coerceIn(1f, 5f)
                                offset = offset + pan
                            }
                        }
                ) {
                    Image(
                        bitmap = bitmap!!.asImageBitmap(),
                        contentDescription = "Image to crop",
                        modifier = Modifier
                            .fillMaxSize()
                            .graphicsLayer(
                                scaleX = scale,
                                scaleY = scale,
                                translationX = offset.x,
                                translationY = offset.y
                            ),
                        contentScale = ContentScale.Fit
                    )
                    
                    // Add grid overlay to indicate it's a crop view
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .border(2.dp, Color.White.copy(alpha = 0.5f))
                    )
                }
                
                Text(
                    text = "Pinch to zoom, drag to move.\nFit the clothing inside the square.",
                    color = Color.White,
                    style = MaterialTheme.typography.bodyMedium,
                    textAlign = TextAlign.Center,
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .padding(bottom = 32.dp)
                )
            } else {
                CircularProgressIndicator()
            }
        }
    }
}

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
fun TryOnStep2Screen(viewModel: TryOnViewModel, onGenerate: () -> Unit, onBack: () -> Unit) {
    val clothingPhotoUris by viewModel.clothingPhotoUris.collectAsState()
    val showCropScreen by viewModel.showCropScreen.collectAsState()
    val clothingPhotoUriToCrop = viewModel.clothingPhotoUriToCrop
    val context = LocalContext.current

    val launcher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri ->
        if (uri != null) {
            viewModel.verifyScreenshotAndShowCrop(context, uri)
        }
    }

    var animateIn by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        animateIn = true
    }

    if (showCropScreen && clothingPhotoUriToCrop != null) {
        CropScreen(
            uri = clothingPhotoUriToCrop,
            onCropSuccess = { croppedUri ->
                viewModel.applyCroppedImage(croppedUri)
            },
            onCancel = {
                viewModel.dismissCropScreen()
            }
        )
        return
    }

    Scaffold(
        topBar = {
            CenterAlignedTopAppBar(
                title = {
                    Text(
                        text = "SELECT CLOTHING",
                        style = MaterialTheme.typography.titleMedium.copy(
                            fontWeight = FontWeight.Bold,
                            letterSpacing = 1.5.sp
                        )
                    )
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                            contentDescription = "Back"
                        )
                    }
                },
                colors = TopAppBarDefaults.centerAlignedTopAppBarColors(
                    containerColor = Color.Transparent
                )
            )
        }
    ) { padding ->
        AnimatedVisibility(
            visible = animateIn,
            enter = fadeIn(animationSpec = tween(500)) + slideInVertically(
                initialOffsetY = { 40 },
                animationSpec = tween(500)
            )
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
                    text = "Take screenshots of the clothes you want to try on (e.g. shirt, pants, shoes) and add them below.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(horizontal = 12.dp)
                )

                // Grid of selected clothing items and the "+" button
                val items = clothingPhotoUris + null // null represents the Add button
                
                // We'll use a simple FlowRow or chunked list for grid-like layout
                items.chunked(2).forEach { rowItems ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(16.dp)
                    ) {
                        for (itemUri in rowItems) {
                            if (itemUri == null) {
                                // Add Button
                                FashionImagePickerCard(
                                    title = "Add Item",
                                    subtitle = "Screenshot",
                                    icon = Icons.Default.Image,
                                    hasPhoto = false,
                                    photoContent = {},
                                    onClick = { launcher.launch("image/*") },
                                    modifier = Modifier.weight(1f).aspectRatio(0.8f)
                                )
                            } else {
                                // Selected Item
                                FashionCard(
                                    modifier = Modifier.weight(1f).aspectRatio(0.8f)
                                ) {
                                    Box(modifier = Modifier.fillMaxSize()) {
                                        AsyncImage(
                                            model = itemUri,
                                            contentDescription = "Clothing item",
                                            modifier = Modifier.fillMaxSize(),
                                            contentScale = ContentScale.Crop
                                        )
                                        IconButton(
                                            onClick = { viewModel.removeClothingItem(itemUri) },
                                            modifier = Modifier
                                                .align(Alignment.TopEnd)
                                                .padding(4.dp)
                                                .size(32.dp)
                                                .background(Color.Black.copy(alpha = 0.5f), androidx.compose.foundation.shape.CircleShape)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Default.Clear,
                                                contentDescription = "Remove item",
                                                tint = Color.White,
                                                modifier = Modifier.padding(4.dp)
                                            )
                                        }
                                    }
                                }
                            }
                        }
                        if (rowItems.size == 1) {
                            Spacer(modifier = Modifier.weight(1f))
                        }
                    }
                }

                Spacer(modifier = Modifier.height(24.dp))

                FashionGradientButton(
                    text = "TRY ON",
                    icon = Icons.Default.AutoAwesome,
                    onClick = onGenerate,
                    enabled = clothingPhotoUris.isNotEmpty(),
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }
    }
}

@Composable
fun ProcessingScreen(viewModel: TryOnViewModel, onProcessComplete: () -> Unit, onRequiresPaywall: () -> Unit) {
    val context = LocalContext.current
    val uiState by viewModel.uiState.collectAsState()

    LaunchedEffect(Unit) {
        viewModel.generateTryOn(context, onRequiresPaywall, onProcessComplete)
    }

    Scaffold { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(32.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            val currentUiState = uiState
            when (currentUiState) {
                is TryOnUiState.Processing -> {
                    CircularProgressIndicator(
                        color = MaterialTheme.colorScheme.primary,
                        strokeWidth = 3.dp,
                        modifier = Modifier.size(64.dp)
                    )
                    Spacer(modifier = Modifier.height(32.dp))
                    Text(
                        text = "MIRRORING YOUR LOOK",
                        style = MaterialTheme.typography.titleMedium.copy(
                            fontWeight = FontWeight.ExtraBold,
                            letterSpacing = 1.5.sp
                        )
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(
                        text = currentUiState.message,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.padding(horizontal = 16.dp)
                    )
                }
                is TryOnUiState.Error -> {
                    Box(
                        modifier = Modifier
                            .size(64.dp)
                            .clip(RoundedCornerShape(16.dp))
                            .background(MaterialTheme.colorScheme.errorContainer),
                        contentAlignment = Alignment.Center
                    ) {
                        Text("!", color = MaterialTheme.colorScheme.onErrorContainer, style = MaterialTheme.typography.titleLarge)
                    }
                    Spacer(modifier = Modifier.height(24.dp))
                    Text(
                        text = "STYLING DISRUPTION",
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold)
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(
                        text = currentUiState.message,
                        color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodyMedium,
                        textAlign = TextAlign.Center
                    )
                    Spacer(modifier = Modifier.height(32.dp))
                    FashionGradientButton(
                        text = "RETRY GENERATION",
                        onClick = { viewModel.generateTryOn(context, onRequiresPaywall, onProcessComplete) },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
                else -> {
                    CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ResultScreen(viewModel: TryOnViewModel, onTryAnother: () -> Unit, onBack: () -> Unit) {
    val resultBase64 by viewModel.resultImageBase64.collectAsState()
    val saveStatus by viewModel.saveStatus.collectAsState()
    val context = LocalContext.current

    LaunchedEffect(saveStatus) {
        when (saveStatus) {
            is SaveStatus.Success -> {
                android.widget.Toast.makeText(context, "Saved to Gallery & History!", android.widget.Toast.LENGTH_SHORT).show()
                viewModel.resetSaveStatus()
            }
            is SaveStatus.Error -> {
                android.widget.Toast.makeText(context, (saveStatus as SaveStatus.Error).message, android.widget.Toast.LENGTH_LONG).show()
                viewModel.resetSaveStatus()
            }
            else -> {}
        }
    }

    val bitmap = remember(resultBase64) {
        resultBase64?.let { base64Str ->
            try {
                val decodedBytes = Base64.decode(base64Str, Base64.DEFAULT)
                BitmapFactory.decodeByteArray(decodedBytes, 0, decodedBytes.size)
            } catch (e: Exception) {
                null
            }
        }
    }

    Scaffold(
        topBar = {
            CenterAlignedTopAppBar(
                title = {
                    Text(
                        text = "STYLING PREVIEW",
                        style = MaterialTheme.typography.titleMedium.copy(
                            fontWeight = FontWeight.Bold,
                            letterSpacing = 1.5.sp
                        )
                    )
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                            contentDescription = "Back"
                        )
                    }
                },
                colors = TopAppBarDefaults.centerAlignedTopAppBarColors(
                    containerColor = Color.Transparent
                )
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
            verticalArrangement = Arrangement.spacedBy(24.dp)
        ) {
            // Showcase image beautifully with premium card framing, rounded corners, and smooth entrance
            FashionCard(
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(0.85f),
                borderColor = Color.White.copy(alpha = 0.2f)
            ) {
                Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = Alignment.Center
                ) {
                    if (bitmap != null) {
                        Image(
                            bitmap = bitmap.asImageBitmap(),
                            contentDescription = "Generated try-on styling",
                            modifier = Modifier.fillMaxSize(),
                            contentScale = ContentScale.Crop
                        )
                    } else {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                            Spacer(modifier = Modifier.height(16.dp))
                            Text("Loading look...", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }

            // Beautiful Actions Row
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                FashionGradientButton(
                    text = if (saveStatus is SaveStatus.Saving) "SAVING..." else "SAVE LOOK",
                    onClick = { viewModel.saveResultImage(context) },
                    enabled = saveStatus !is SaveStatus.Saving && resultBase64 != null,
                    icon = Icons.Default.Save,
                    modifier = Modifier.weight(1f)
                )

                Button(
                    onClick = { resultBase64?.let { viewModel.shareImage(context, it) } },
                    modifier = Modifier
                        .weight(1f)
                        .height(56.dp)
                        .border(1.dp, MaterialTheme.colorScheme.primary, RoundedCornerShape(28.dp)),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = Color.Transparent,
                        contentColor = MaterialTheme.colorScheme.primary
                    ),
                    shape = RoundedCornerShape(28.dp),
                    enabled = resultBase64 != null
                ) {
                    Icon(
                        imageVector = Icons.Default.Share,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = "SHARE",
                        style = MaterialTheme.typography.labelLarge.copy(
                            fontWeight = FontWeight.Bold,
                            letterSpacing = 1.sp
                        )
                    )
                }
            }

            OutlinedButton(
                onClick = onTryAnother,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(56.dp),
                shape = RoundedCornerShape(28.dp),
                border = ButtonDefaults.outlinedButtonBorder(true)
            ) {
                Text(
                    text = "TRY ANOTHER OUTFIT",
                    style = MaterialTheme.typography.labelLarge.copy(
                        fontWeight = FontWeight.Bold,
                        letterSpacing = 1.sp
                    )
                )
            }
        }
    }
}
