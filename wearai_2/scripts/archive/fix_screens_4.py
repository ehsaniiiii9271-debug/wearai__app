with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "r") as f:
    content = f.read()

import re
content = re.sub(r'import com\.example\.services\.FloatingWidgetService\n?', '', content)
content = re.sub(r'import com\.example\.services\.ScannedState\n?', '', content)

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "w") as f:
    f.write(content)
