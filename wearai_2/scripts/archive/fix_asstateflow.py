with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "r") as f:
    content = f.read()

content = content.replace("val clothingPhotoUris: StateFlow<List<Uri>> = _clothingPhotoUris", "val clothingPhotoUris: StateFlow<List<Uri>> = _clothingPhotoUris.asStateFlow()")

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "w") as f:
    f.write(content)
