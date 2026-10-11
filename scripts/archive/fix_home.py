import re

with open("app/src/main/java/com/example/ui/screens/HomeScreen.kt", "r") as f:
    content = f.read()

target = """                        } else {
                            FashionGradientButton(
                                text = "FREE TRIAL",
                                icon = Icons.Outlined.AutoAwesome,
                                onClick = onNewTryOn,
                                modifier = Modifier.fillMaxWidth()
                            )
                        }"""

replacement = """                        } else if (isSubscribed) {
                            FashionGradientButton(
                                text = "NEW TRY ON",
                                icon = Icons.Outlined.AutoAwesome,
                                onClick = onNewTryOn,
                                modifier = Modifier.fillMaxWidth()
                            )
                            Spacer(modifier = Modifier.height(12.dp))
                            Button(
                                onClick = onNavigateToSellerDashboard,
                                colors = androidx.compose.material3.ButtonDefaults.buttonColors(
                                    containerColor = MaterialTheme.colorScheme.secondary,
                                    contentColor = MaterialTheme.colorScheme.onSecondary
                                ),
                                modifier = Modifier.fillMaxWidth().height(56.dp),
                                shape = androidx.compose.foundation.shape.RoundedCornerShape(28.dp)
                            ) {
                                androidx.compose.material3.Icon(androidx.compose.material.icons.Icons.Filled.Storefront, contentDescription = null)
                                Spacer(modifier = Modifier.width(8.dp))
                                Text("SELLER DASHBOARD", fontWeight = androidx.compose.ui.text.font.FontWeight.ExtraBold, letterSpacing = 1.sp)
                            }
                        } else {
                            FashionGradientButton(
                                text = "FREE TRIAL",
                                icon = Icons.Outlined.AutoAwesome,
                                onClick = onNewTryOn,
                                modifier = Modifier.fillMaxWidth()
                            )
                        }"""

# ensure Storefront is imported
if "import androidx.compose.material.icons.filled.Storefront" not in content:
    content = content.replace("import androidx.compose.material.icons.filled.Star", "import androidx.compose.material.icons.filled.Star\nimport androidx.compose.material.icons.filled.Storefront")

content = content.replace(target, replacement)

with open("app/src/main/java/com/example/ui/screens/HomeScreen.kt", "w") as f:
    f.write(content)
