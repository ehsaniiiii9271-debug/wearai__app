import re

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "r") as f:
    lines = f.readlines()

proc_idx = -1
for i, line in enumerate(lines):
    if "fun ProcessingScreen" in line:
        proc_idx = i
        break

step2_start = -1
for i, line in enumerate(lines):
    if "fun TryOnStep2Screen" in line:
        step2_start = i - 2 # to catch @Composable and @OptIn
        break

new_step2 = """@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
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
                                    modifier = Modifier.weight(1f).aspectRatio(0.8f),
                                    onClick = { viewModel.removeClothingItem(itemUri) }
                                ) {
                                    Box(modifier = Modifier.fillMaxSize()) {
                                        AsyncImage(
                                            model = itemUri,
                                            contentDescription = "Clothing item",
                                            modifier = Modifier.fillMaxSize(),
                                            contentScale = ContentScale.Crop
                                        )
                                        // Delete overlay on hover/click
                                        Box(
                                            modifier = Modifier
                                                .fillMaxSize()
                                                .background(Color.Black.copy(alpha = 0.3f)),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Icon(
                                                imageVector = androidx.compose.material.icons.Icons.Default.Close,
                                                contentDescription = "Remove item",
                                                tint = Color.White,
                                                modifier = Modifier.size(32.dp).background(Color.Black.copy(alpha = 0.5f), androidx.compose.foundation.shape.CircleShape).padding(4.dp)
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
"""

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "w") as f:
    f.writelines(lines[:step2_start])
    f.write(new_step2)
    f.writelines(lines[proc_idx - 2:]) # might need to check if proc_idx has @Composable above it
