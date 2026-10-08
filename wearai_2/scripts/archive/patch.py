with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    lines = f.readlines()

for i in range(len(lines)):
    if "val cleanPrompt = sdxlPrompt.replace" in lines[i]:
        lines[i] = '            val cleanPrompt = sdxlPrompt.replace("\\"", "\\\\\\"").replace("\\n", " ").replace("\\r", " ").trim()\n'
        break

with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.writelines(lines)
