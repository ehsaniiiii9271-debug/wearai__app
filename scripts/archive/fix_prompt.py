with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    content = f.read()

bad = 'val cleanPrompt = prompt.replace("\\"", "\\\\"").replace("", " ").replace("", " ").trim()'
good = 'val cleanPrompt = prompt.replace("\\"", "\\\\\\\"").replace("\\n", " ").replace("\\r", " ").trim()'
content = content.replace(bad, good)

with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.write(content)
