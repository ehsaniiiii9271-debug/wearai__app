with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    content = f.read()

content = content.replace('return Result.failure(Exception("No valid API key found"))', 'return null')
content = content.replace('return Result.success(base64Image)', 'return base64Image')
content = content.replace('return Result.failure(Exception("Failed to extract base64 image"))', 'return null')
content = content.replace('return Result.failure(Exception("Empty response body"))', 'return null')

with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.write(content)
