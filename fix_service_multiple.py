import re

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "r") as f:
    content = f.read()

# Update checking clothingUri
check_old = """        btnCheck.setOnClickListener {
            if (ScannedState.clothingUri.value != null) {"""
check_new = """        btnCheck.setOnClickListener {
            if (ScannedState.clothingUris.value.isNotEmpty()) {"""
content = content.replace(check_old, check_new)

# Update appending to clothingUris
append_old = """                val file = File(cacheDir, "scanned_clothing.jpg")
                val out = FileOutputStream(file)
                mutableBitmap.compress(Bitmap.CompressFormat.JPEG, 90, out)
                out.flush()
                out.close()
                ScannedState.clothingUri.value = Uri.fromFile(file)"""
append_new = """                val fileName = "scanned_clothing_" + System.currentTimeMillis() + ".jpg"
                val file = File(cacheDir, fileName)
                val out = FileOutputStream(file)
                mutableBitmap.compress(Bitmap.CompressFormat.JPEG, 90, out)
                out.flush()
                out.close()
                ScannedState.clothingUris.value = ScannedState.clothingUris.value + Uri.fromFile(file)"""
content = content.replace(append_old, append_new)

# Update btnConfirm text
btn_text_old = """            text = "Apply These Clothes\""""
btn_text_new = """            text = "Save & Keep Scrolling\""""
content = content.replace(btn_text_old, btn_text_new)

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "w") as f:
    f.write(content)
