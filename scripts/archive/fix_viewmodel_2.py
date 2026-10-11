import re
with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "r") as f:
    content = f.read()

target = """    private var _clothingPhotoUrisToCrop: Uri? = null"""

replacement = """    var clothingPhotoUriToCrop: Uri? = null"""

content = content.replace(target, replacement)
content = content.replace("_clothingPhotoUrisToCrop = uri", "clothingPhotoUriToCrop = uri")
content = content.replace("_clothingPhotoUrisToCrop = null", "clothingPhotoUriToCrop = null")

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "w") as f:
    f.write(content)

