with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "r") as f:
    lines = f.readlines()

# Remove any line that is just '}' at the end of the file except the last one
count = 0
for line in reversed(lines):
    if line.strip() == "}":
        count += 1

if count > 1:
    lines_to_remove = count - 1
    new_lines = []
    for line in reversed(lines):
        if line.strip() == "}" and lines_to_remove > 0:
            lines_to_remove -= 1
        else:
            new_lines.insert(0, line)
    
    with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "w") as f:
        f.writelines(new_lines)
