with open("app/src/main/java/com.aistudio.fitmirror.qwertx/data/GeminiService.kt", "r") as f:
    content = f.read()

content = content.replace("import okhttp3.MediaType.Companion.toMediaType\npackage com.aistudio.fitmirror.qwertx.data\n", "package com.aistudio.fitmirror.qwertx.data\nimport okhttp3.MediaType.Companion.toMediaType\n")

with open("app/src/main/java/com.aistudio.fitmirror.qwertx/data/GeminiService.kt", "w") as f:
    f.write(content)
