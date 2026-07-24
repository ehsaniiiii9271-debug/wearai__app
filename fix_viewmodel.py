with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "r") as f:
    lines = f.readlines()

new_lines = []
indent_stack = []

def count_leading_spaces(s):
    return len(s) - len(s.lstrip())

# We know the specific functions that are broken and we can fix them manually via string replacements
