with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    lines = f.readlines()

for i in range(len(lines)):
    if "val cleanPrompt =" in lines[i]:
        lines[i] = '            val cleanPrompt = prompt.replace("\\"", "\\\\\\\"").replace("\\\\n", " ").replace("\\\\r", " ").trim()\n'

with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.writelines(lines)
