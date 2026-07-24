import re
with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "r") as f:
    content = f.read()

content = re.sub(r'    private fun onFloatingWidgetClick\(\) \{[\s\S]*?    \}\n    \}', r'    private fun onFloatingWidgetClick() {\n        if (!isScanning && projectionResultData != null) {\n            isScanning = true\n            startScreenCapture(projectionResultCode, projectionResultData!!)\n        } else if (!isScanning) {\n            Toast.makeText(this, "Permission not granted for screen capture.", Toast.LENGTH_SHORT).show()\n        }\n    }', content)

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "w") as f:
    f.write(content)
