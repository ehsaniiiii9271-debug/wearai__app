import re

with open('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', 'r') as f:
    content = f.read()

if "import kotlinx.coroutines.tasks.await" not in content:
    content = content.replace("import kotlinx.coroutines.delay", "import kotlinx.coroutines.delay\nimport kotlinx.coroutines.tasks.await")
    with open('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', 'w') as f:
        f.write(content)
