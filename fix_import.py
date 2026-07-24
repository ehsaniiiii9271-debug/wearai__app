with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    content = f.read()

content = content.replace("import okhttp3.MediaType.Companion.toMediaType\npackage com.example.data\n", "package com.example.data\nimport okhttp3.MediaType.Companion.toMediaType\n")

with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.write(content)
