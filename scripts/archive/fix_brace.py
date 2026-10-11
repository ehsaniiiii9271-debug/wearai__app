with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "r") as f:
    content = f.read()

content = content.replace(\"""    private fun onFloatingWidgetClick() {
        if (!isScanning && projectionResultData != null) {
            isScanning = true
            startScreenCapture(projectionResultCode, projectionResultData!!)
        } else if (!isScanning) {
            Toast.makeText(this, "Permission not granted for screen capture.", Toast.LENGTH_SHORT).show()
        }
    }
    }\""", \"""    private fun onFloatingWidgetClick() {
        if (!isScanning && projectionResultData != null) {
            isScanning = true
            startScreenCapture(projectionResultCode, projectionResultData!!)
        } else if (!isScanning) {
            Toast.makeText(this, "Permission not granted for screen capture.", Toast.LENGTH_SHORT).show()
        }
    }\""")

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "w") as f:
    f.write(content)
