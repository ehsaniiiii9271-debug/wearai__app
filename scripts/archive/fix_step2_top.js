const fs = require('fs');
const file = '/app/applet/app/src/main/java/com/example/ui/screens/TryOnScreens.kt';
let code = fs.readFileSync(file, 'utf8');

const oldTop = `fun TryOnStep2Screen(viewModel: TryOnViewModel, onGenerate: () -> Unit, onBack: () -> Unit) {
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

const newTop = `@Composable
fun TryOnStep2Screen(viewModel: TryOnViewModel, onGenerate: () -> Unit, onBack: () -> Unit) {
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

code = code.replace(oldTop, newTop);
fs.writeFileSync(file, code);
