with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "r") as f:
    content = f.read()

if "import android.widget.Toast" not in content:
    content = content.replace("import android.content.Context", "import android.content.Context\nimport android.widget.Toast")

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "w") as f:
    f.write(content)
