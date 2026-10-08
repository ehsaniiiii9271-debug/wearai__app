with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "r") as f:
    content = f.read()

# Fix the LaunchedEffect to not call onNext if userPhotoUri is null
old_effect = """    LaunchedEffect(shouldProcess) {
        if (shouldProcess && scannedClothingUris.isNotEmpty()) {
            viewModel.setClothingPhotos(scannedClothingUris)
            ScannedState.shouldProcess.value = false
            ScannedState.clothingUris.value = emptyList()
            onNext()
        }
    }"""

new_effect = """    LaunchedEffect(shouldProcess) {
        if (shouldProcess && scannedClothingUris.isNotEmpty()) {
            viewModel.setClothingPhotos(scannedClothingUris)
            ScannedState.shouldProcess.value = false
            ScannedState.clothingUris.value = emptyList()
            if (viewModel.userPhotoUri.value != null) {
                onNext()
            }
        }
    }"""
content = content.replace(old_effect, new_effect)

# Fix the Seller ID input text moving to SellerDashboard
# We need to remove it from TryOnStep1Screen
seller_input = """                val sellerId by ScannedState.sellerId.collectAsState()
                OutlinedTextField(
                    value = sellerId,
                    onValueChange = { ScannedState.sellerId.value = it },
                    label = { Text("Seller Instagram ID (e.g. @zara)") },
                    modifier = Modifier.fillMaxWidth()
                )"""
if seller_input in content:
    content = content.replace(seller_input, "")

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "w") as f:
    f.write(content)
