with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    lines = f.readlines()

for i, line in enumerate(lines):
    if '", " ").replace("", " ").trim()' in line:
        lines[i] = ""

with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.writelines(lines)
