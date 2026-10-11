import re
with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "r") as f:
    content = f.read()

content = content.replace("com.aistudio.fitmirror.qwertx.ui.MainActivity::class.java", "com.aistudio.fitmirror.qwertx.MainActivity::class.java")

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "w") as f:
    f.write(content)
