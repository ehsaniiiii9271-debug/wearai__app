import re

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "r") as f:
    content = f.read()

# Fix setClothingPhoto
set_old = """    fun setClothingPhoto(uri: Uri?) {
        _clothingPhotoUris.value = listOf(uri)
    }"""
set_new = """    fun setClothingPhoto(uri: Uri?) {
        if (uri != null) {
            _clothingPhotoUris.value = _clothingPhotoUris.value + uri
        }
    }
    
    fun setClothingPhotos(uris: List<Uri>) {
        _clothingPhotoUris.value = uris
    }"""
content = content.replace(set_old, set_new)

# Fix null uri in listOf(uri) in other places
content = content.replace("_clothingPhotoUris.value = listOf(uri)", "if (uri != null) _clothingPhotoUris.value = listOf(uri) else _clothingPhotoUris.value = emptyList()")

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "w") as f:
    f.write(content)
