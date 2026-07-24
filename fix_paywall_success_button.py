import re

with open("app/src/main/java/com/example/ui/screens/PaywallScreen.kt", "r") as f:
    content = f.read()

old_button = """                                FashionGradientButton(
                                    text = "GO TO SELLER DASHBOARD",
                                    onClick = onNavigateToSellerDashboard,
                                    modifier = Modifier.fillMaxWidth()
                                )"""

new_button = """                                FashionGradientButton(
                                    text = if (selectedTabIndex == 1) "GO TO SELLER DASHBOARD" else "GO TO HOME",
                                    onClick = if (selectedTabIndex == 1) onNavigateToSellerDashboard else onClose,
                                    modifier = Modifier.fillMaxWidth()
                                )"""

content = content.replace(old_button, new_button)

with open("app/src/main/java/com/example/ui/screens/PaywallScreen.kt", "w") as f:
    f.write(content)
