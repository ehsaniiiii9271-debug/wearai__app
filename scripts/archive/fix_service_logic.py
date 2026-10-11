import re

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "r") as f:
    content = f.read()

# Add a Toast for failure
click_old = """    private fun onFloatingWidgetClick() {
        if (!isScanning && projectionResultData != null) {
            isScanning = true
            startScreenCapture(projectionResultCode, projectionResultData!!)
        } else if (!isScanning) {
            Toast.makeText(this, "Permission not granted for screen capture.", Toast.LENGTH_SHORT).show()
        }
    }"""
click_new = """    private fun onFloatingWidgetClick() {
        if (!isScanning && projectionResultData != null) {
            isScanning = true
            Toast.makeText(this, "Capturing screen...", Toast.LENGTH_SHORT).show()
            try {
                startScreenCapture(projectionResultCode, projectionResultData!!)
            } catch (e: Exception) {
                isScanning = false
                Toast.makeText(this, "Capture failed: " + e.message, Toast.LENGTH_LONG).show()
            }
        } else if (!isScanning) {
            Toast.makeText(this, "Permission not granted for screen capture.", Toast.LENGTH_SHORT).show()
        }
    }"""
content = content.replace(click_old, click_new)

# Improve selection marker (checkmark)
marker_old = """                dot.setImageResource(android.R.drawable.ic_menu_myplaces)"""
marker_new = """                dot.setImageResource(android.R.drawable.checkbox_on_background)"""
content = content.replace(marker_old, marker_new)

# Make the prompt mention checkmarks instead of pink circles if needed
# But let's keep the pink marker drawing just in case

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "w") as f:
    f.write(content)
