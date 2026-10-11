with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    content = f.read()

bad = 'okhttp3.RequestBody.create(okhttp3.MediaType.parse("application/json"), jsonPayload)'
good = 'okhttp3.RequestBody.create("application/json".toMediaType(), jsonPayload)'

content = content.replace(bad, good)
content = "import okhttp3.MediaType.Companion.toMediaType\n" + content

with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.write(content)
