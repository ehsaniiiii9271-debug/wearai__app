import re

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "r") as f:
    lines = f.readlines()

crop_idx = -1
for i, line in enumerate(lines):
    if "fun CropScreen" in line:
        crop_idx = i
        break

step1_start = -1
for i, line in enumerate(lines):
    if "fun TryOnStep1Screen" in line:
        step1_start = i - 2 # to catch @Composable and @OptIn
        break

new_step1 = """@OptIn(ExperimentalMaterial3Api::class)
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
"""

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "w") as f:
    f.writelines(lines[:step1_start])
    f.write(new_step1)
    f.writelines(lines[crop_idx - 2:])
