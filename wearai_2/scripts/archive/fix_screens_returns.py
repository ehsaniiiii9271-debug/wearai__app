import re

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "r") as f:
    content = f.read()

content = content.replace("return@ActionCard", "return@ActionCard")

# Wait, we can't return from the onClick lambda easily if it's named something else. Let's just use return@ActionCard? 
# Wait, let's see what the lambda is. It's onClick = { ... }
# So we can just use `return@ActionCard` if we label it, or `return@Card`, or simply `return@onClick` or just `return@ActionCard`.
# Actually, the parameter is `onClick = { ... }`, so `return@ActionCard` is wrong. It should be `return@ActionCard` if the composable was ActionCard but it's passed to onClick. It should be `return@ActionCard` ... wait, `ActionCard` takes `onClick: () -> Unit`. Inside the lambda, it's just `return@ActionCard`? No, it's `return@ActionCard` if the lambda is passed directly. 
# Better: just use `return@ActionCard` if it's called ActionCard... actually let's just use `return@ActionCard` if I labeled it, but I didn't. I'll just change the if/else to avoid return.

btn_old = """                    onClick = {
                        if (ScannedState.sellerId.value.isBlank()) {
                            Toast.makeText(context, "Please enter Seller Page ID", Toast.LENGTH_SHORT).show()
                            return@ActionCard
                        }
                        if (!Settings.canDrawOverlays(context)) {
                            val intent = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}"))
                            context.startActivity(intent)
                        } else {
                            projectionLauncher.launch(mediaProjectionManager.createScreenCaptureIntent())
                        }
                    },"""

btn_new = """                    onClick = {
                        if (ScannedState.sellerId.value.isBlank()) {
                            Toast.makeText(context, "Please enter Seller Page ID", Toast.LENGTH_SHORT).show()
                        } else {
                            if (!Settings.canDrawOverlays(context)) {
                                val intent = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}"))
                                context.startActivity(intent)
                            } else {
                                projectionLauncher.launch(mediaProjectionManager.createScreenCaptureIntent())
                            }
                        }
                    },"""
content = content.replace(btn_old, btn_new)

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "w") as f:
    f.write(content)
