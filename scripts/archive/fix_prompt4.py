with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    lines = f.readlines()

new_lines = []
for line in lines:
    if line.strip() == '", " ").replace("' or line.strip() == '", " ").trim()':
        continue
    new_lines.append(line)

with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.writelines(new_lines)
