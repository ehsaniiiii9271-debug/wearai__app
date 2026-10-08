with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "r") as f:
    lines = f.readlines()

out = []
expected_indents = []

for line in lines:
    stripped = line.strip()
    if not stripped:
        out.append(line)
        continue
    
    indent = len(line) - len(line.lstrip())
    
    # Close blocks if current indent is less than the expected indent
    while expected_indents and indent < expected_indents[-1]:
        expected_indents.pop()
        close_indent = expected_indents[-1] if expected_indents else 0
        out.append(" " * close_indent + "}\n")
        
    out.append(line)
    
    if stripped.endswith('{'):
        expected_indents.append(indent + 4)

while expected_indents:
    expected_indents.pop()
    close_indent = expected_indents[-1] if expected_indents else 0
    out.append(" " * close_indent + "}\n")

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "w") as f:
    f.writelines(out)
