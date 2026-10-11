import re

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "r") as f:
    content = f.read()

# Replace multiple closing braces followed by } else { or } catch {
content = re.sub(r'\}\n\s*\}\s*else\s*\{', '} else {', content)
content = re.sub(r'\}\n\s*\}\s*catch\s*\(', '} catch (', content)
content = re.sub(r'\}\n\s*\}\s*\?\:\s*return', '} ?: return', content)

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "w") as f:
    f.write(content)
