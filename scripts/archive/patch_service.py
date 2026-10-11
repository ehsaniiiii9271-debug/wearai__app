import re

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "r") as f:
    content = f.read()

# Modify processScreenshot
process_screenshot_replacement = """    private fun processScreenshot(bitmap: Bitmap) {
        Toast.makeText(this, "Scanning page and checking seller...", Toast.LENGTH_SHORT).show()
        
        try {
            val file = File(cacheDir, "scanned_clothing.jpg")
            val out = FileOutputStream(file)
            bitmap.compress(Bitmap.CompressFormat.JPEG, 90, out)
            out.flush()
            out.close()
            ScannedState.clothingUri.value = Uri.fromFile(file)
        } catch (e: Exception) {
            e.printStackTrace()
        }

        Handler(Looper.getMainLooper()).postDelayed({
            val toast = Toast.makeText(this, "Scan complete! Click the send icon to apply.", Toast.LENGTH_LONG)
            toast.show()
        }, 1500)
    }"""

content = re.sub(r'    private fun processScreenshot\(bitmap: Bitmap\) \{[\s\S]*?\}, 1500\)\n    \}', process_screenshot_replacement, content)

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "w") as f:
    f.write(content)
