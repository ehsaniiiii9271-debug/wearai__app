with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "r") as f:
    lines = f.readlines()

new_lines = []
skip = False
for i, line in enumerate(lines):
    if line.strip() == "}":
        # Check if previous non-empty line was also "}"
        prev_line = ""
        for j in range(i-1, -1, -1):
            if lines[j].strip():
                prev_line = lines[j].strip()
                break
        if prev_line == "}" and "onFloatingWidgetClick" in "".join(lines[i-10:i]):
            continue
    new_lines.append(line)

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "w") as f:
    f.writelines(new_lines)
