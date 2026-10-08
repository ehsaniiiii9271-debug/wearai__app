const fs = require('fs');
const file = '/app/applet/app/src/main/java/com/example/ui/screens/TryOnScreens.kt';
let code = fs.readFileSync(file, 'utf8');

// Add imports
if (!code.includes('import androidx.compose.foundation.gestures.detectTransformGestures')) {
    code = code.replace('import androidx.compose.foundation.layout.*', 'import androidx.compose.foundation.layout.*\nimport androidx.compose.foundation.gestures.detectTransformGestures\nimport androidx.compose.ui.input.pointer.pointerInput\nimport androidx.compose.ui.graphics.graphicsLayer\nimport androidx.compose.ui.geometry.Offset\nimport androidx.compose.ui.graphics.asImageBitmap\nimport androidx.compose.ui.graphics.ImageBitmap\nimport android.graphics.Bitmap\nimport android.graphics.BitmapFactory\nimport java.io.File\nimport java.io.FileOutputStream\nimport android.graphics.Canvas\nimport android.graphics.Paint\nimport android.graphics.Rect\nimport androidx.compose.ui.graphics.asAndroidBitmap\nimport androidx.compose.ui.layout.onGloballyPositioned');
}

const step2Old = `fun TryOnStep2Screen(viewModel: TryOnViewModel, onGenerate: () -> Unit, onBack: () -> Unit) {`;
const step2New = `@OptIn(ExperimentalMaterial3Api::class)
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
                                
                                val file = File(context.cacheDir, "cropped_clothing.jpg")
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
                    text = "Pinch to zoom, drag to move.\\nFit the clothing inside the square.",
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

fun TryOnStep2Screen(viewModel: TryOnViewModel, onGenerate: () -> Unit, onBack: () -> Unit)`;
code = code.replace(step2Old, step2New);
fs.writeFileSync(file, code);
