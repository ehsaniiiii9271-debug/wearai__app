with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "r") as f:
    content = f.read()

content = content.replace("if (showCropScreen && clothingPhotoUri != null)", "if (showCropScreen && clothingPhotoUris.isNotEmpty())")
content = content.replace("uri = clothingPhotoUri!!,", "uri = clothingPhotoUris.last(),")
content = content.replace("hasPhoto = clothingPhotoUri != null,", "hasPhoto = clothingPhotoUris.isNotEmpty(),")
content = content.replace("model = clothingPhotoUri,", "model = clothingPhotoUris.last(),")
content = content.replace("enabled = clothingPhotoUri != null,", "enabled = clothingPhotoUris.isNotEmpty(),")

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "w") as f:
    f.write(content)
