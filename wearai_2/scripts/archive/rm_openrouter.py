import re

with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    content = f.read()

# Remove the OpenRouter classes and interface
classes_pattern = r'@JsonClass\(generateAdapter = true\)\ndata class OpenRouterChatRequest.*?val service: OpenRouterApiService by lazy \{.*?\}\n\}'
content = re.sub(classes_pattern, '', content, flags=re.DOTALL)

# Remove the first fallback block in describeClothing
fallback_1 = r'// Fallback to OpenRouter for description.*?return null\n\s*\}\n\s*\}\n\s*return null'
content = re.sub(fallback_1, 'return null', content, flags=re.DOTALL)

# Remove the second fallback block in generateTryOnResult
fallback_2 = r'// Fallback to OpenRouter.*?return Result\.failure\(Exception\("No valid API key found"\)\)\n\s*\}\n\s*\}\n\s*return Result\.failure\(Exception\("No valid API key found"\)\)'
content = re.sub(fallback_2, 'return Result.failure(Exception("No valid API key found"))', content, flags=re.DOTALL)

with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.write(content)
