import re

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "r") as f:
    content = f.read()

# We need to add a TextField for Seller ID before the Start button.
# Let's find the Start button area.
btn_old = """                    onClick = {
                        if (!Settings.canDrawOverlays(context)) {
                            val intent = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}"))
                            context.startActivity(intent)
                        } else {
                            projectionLauncher.launch(mediaProjectionManager.createScreenCaptureIntent())
                        }
                    },
                    enabled = userPhotoUri != null,
                    modifier = Modifier.fillMaxWidth()
                )"""

btn_new = """                    onClick = {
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
                    },
                    enabled = userPhotoUri != null,
                    modifier = Modifier.fillMaxWidth()
                )
                
                Spacer(modifier = Modifier.height(16.dp))
                
                val sellerId by ScannedState.sellerId.collectAsState()
                OutlinedTextField(
                    value = sellerId,
                    onValueChange = { ScannedState.sellerId.value = it },
                    label = { Text("Seller Instagram ID (e.g. @zara)") },
                    modifier = Modifier.fillMaxWidth()
                )"""
content = content.replace(btn_old, btn_new)

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "w") as f:
    f.write(content)
