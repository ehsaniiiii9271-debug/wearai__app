import re

with open("app/src/main/java/com.aistudio.fitmirror.qwertx/ui/screens/SellerDashboardScreen.kt", "r") as f:
    content = f.read()

content = content.replace("import com.aistudio.fitmirror.qwertx.services.ScannedState\n", "")
content = content.replace("val sellerId by ScannedState.sellerId.collectAsState()", "var sellerId by remember { mutableStateOf(\"\") }")
content = content.replace("ScannedState.sellerId.value = it", "sellerId = it")

with open("app/src/main/java/com.aistudio.fitmirror.qwertx/ui/screens/SellerDashboardScreen.kt", "w") as f:
    f.write(content)
