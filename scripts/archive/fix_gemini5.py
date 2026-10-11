with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    content = f.read()

idx = content.find("// Fallback to OpenRouter")
if idx != -1:
    end_idx = content.find("return null", idx)
    end_idx = content.find("}", end_idx)
    end_idx = content.find("}", end_idx+1)
    end_idx = content.find("}", end_idx+1)
    content = content[:idx] + "return null\n    }" + content[end_idx+1:]

with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.write(content)
