const fs = require('fs');
const file = '/app/applet/app/src/main/java/com/example/ui/screens/TryOnScreens.kt';
let code = fs.readFileSync(file, 'utf8');

const oldStep2 = `fun TryOnStep2Screen(viewModel: TryOnViewModel, onGenerate: () -> Unit, onBack: () -> Unit) {
    val clothingPhotoUri by viewModel.clothingPhotoUri.collectAsState()
    val launcher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri ->
        viewModel.setClothingPhoto(uri)
    }

    var animateIn by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        animateIn = true
    }`;

const newStep2 = `fun TryOnStep2Screen(viewModel: TryOnViewModel, onGenerate: () -> Unit, onBack: () -> Unit) {
    val clothingPhotoUri by viewModel.clothingPhotoUri.collectAsState()
    val isVerifyingScreenshot by viewModel.isVerifyingScreenshot.collectAsState()
    val screenshotError by viewModel.screenshotError.collectAsState()
    val showCropScreen by viewModel.showCropScreen.collectAsState()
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
    
    if (showCropScreen && clothingPhotoUri != null) {
        CropScreen(
            uri = clothingPhotoUri!!,
            onCropSuccess = { croppedUri ->
                viewModel.applyCroppedImage(croppedUri)
            },
            onCancel = {
                viewModel.dismissCropScreen()
            }
        )
        return
    }`;

code = code.replace(oldStep2, newStep2);

const oldText1 = `Upload a photo of the clothing item you want to try on. Transparent backdrops or isolated product photos work exceptionally well.`;
const newText1 = `Upload a screenshot of the Instagram post featuring the clothing you want to try on. Ensure the seller's page ID is visible at the top.`;

code = code.replace(oldText1, newText1);

const oldImagePicker = `                // High-fidelity image picker component
                FashionImagePickerCard(
                    title = "Select Clothing Item",
                    subtitle = "Hangers, flat lays, or product photos",
                    icon = Icons.Default.Checkroom,
                    hasPhoto = clothingPhotoUri != null,
                    photoContent = {
                        AsyncImage(
                            model = clothingPhotoUri,
                            contentDescription = "Uploaded clothing item",
                            modifier = Modifier.fillMaxSize(),
                            contentScale = ContentScale.Crop
                        )
                    },
                    onClick = { launcher.launch("image/*") }
                )`;
                
const newImagePicker = `                // High-fidelity image picker component
                FashionImagePickerCard(
                    title = "Select Instagram Post",
                    subtitle = "Screenshot containing seller's page ID",
                    icon = Icons.Default.Image,
                    hasPhoto = clothingPhotoUri != null,
                    photoContent = {
                        if (isVerifyingScreenshot) {
                            Column(
                                modifier = Modifier.fillMaxSize(),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.Center
                            ) {
                                CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                                Spacer(modifier = Modifier.height(16.dp))
                                Text("Verifying Page ID...", style = MaterialTheme.typography.bodySmall)
                            }
                        } else {
                            AsyncImage(
                                model = clothingPhotoUri,
                                contentDescription = "Uploaded clothing item",
                                modifier = Modifier.fillMaxSize(),
                                contentScale = ContentScale.Crop
                            )
                        }
                    },
                    onClick = { 
                        if (!isVerifyingScreenshot) {
                            launcher.launch("image/*") 
                        }
                    }
                )
                
                if (screenshotError != null) {
                    Text(
                        text = screenshotError!!,
                        color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodySmall,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.padding(horizontal = 16.dp)
                    )
                }`;

code = code.replace(oldImagePicker, newImagePicker);

fs.writeFileSync(file, code);
