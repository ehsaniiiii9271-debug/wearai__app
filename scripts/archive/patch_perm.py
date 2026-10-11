import re

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "r") as f:
    content = f.read()

if "import android.provider.Settings" not in content:
    content = content.replace("import android.content.Intent", "import android.content.Intent\nimport android.provider.Settings\nimport android.net.Uri")

btn_pattern = r'onClick = \{\s*val intent = Intent\(context, FloatingWidgetService::class\.java\).*?\(context as\? Activity\)\?\.moveTaskToBack\(true\)\s*\}'
btn_replacement = """onClick = {
                        if (!Settings.canDrawOverlays(context)) {
                            val intent = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}"))
                            context.startActivity(intent)
                        } else {
                            val intent = Intent(context, FloatingWidgetService::class.java)
                            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION.O) {
                                context.startForegroundService(intent)
                            } else {
                                context.startService(intent)
                            }
                            (context as? Activity)?.moveTaskToBack(true)
                        }
                    }"""

content = re.sub(btn_pattern, btn_replacement, content, flags=re.DOTALL)

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "w") as f:
    f.write(content)
