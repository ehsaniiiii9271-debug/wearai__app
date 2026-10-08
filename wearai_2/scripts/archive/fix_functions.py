with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "r") as f:
    content = f.read()

# First, remove ALL lines that are just `}` to start fresh.
lines = content.split('\n')
clean_lines = []
for line in lines:
    if line.strip() != "}":
        clean_lines.append(line)

out = []
expected_indents = []

def get_indent(line):
    return len(line) - len(line.lstrip())

for line in clean_lines:
    stripped = line.strip()
    if not stripped:
        out.append(line)
        continue
        
    indent = get_indent(line)
    
    # If this is a top-level method in the ViewModel, force close until indent is 4
    if line.startswith("    fun ") or line.startswith("    private fun ") or line.startswith("    private suspend fun "):
        while expected_indents and expected_indents[-1] > 4:
            expected_indents.pop()
            close_indent = expected_indents[-1] if expected_indents else 0
            out.append(" " * close_indent + "}\n")
    
    # Close blocks if current indent is less than the expected indent
    # But only if it's not a continuation (heuristics: no operators at end of previous line, etc, but we'll use strict indent matching)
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
    f.write("\n".join(out))
