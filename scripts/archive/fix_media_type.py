with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    content = f.read()

bad = 'val requestBody = okhttp3.RequestBody.create(okhttp3.MediaType.parse("application/json"), jsonPayload)'
good = 'val requestBody = okhttp3.RequestBody.create(okhttp3.MediaType.parse("application/json"), jsonPayload)' # Actually deprecation is a warning, not an error.

content = content.replace(bad, good)
with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.write(content)
