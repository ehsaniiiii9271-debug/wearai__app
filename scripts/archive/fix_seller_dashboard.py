with open("app/src/main/java/com.aistudio.fitmirror.qwertx/ui/screens/SellerDashboardScreen.kt", "r") as f:
    content = f.read()

# Add ScannedState import
if "import com.aistudio.fitmirror.qwertx.services.ScannedState" not in content:
    content = content.replace("import com.aistudio.fitmirror.qwertx.data.SellerProduct", "import com.aistudio.fitmirror.qwertx.data.SellerProduct\nimport com.aistudio.fitmirror.qwertx.services.ScannedState")

# Add the TextField before the Box/LazyColumn
list_code = """        if (sellerProducts.isEmpty()) {"""
list_new = """        val sellerId by ScannedState.sellerId.collectAsState()
        OutlinedTextField(
            value = sellerId,
            onValueChange = { ScannedState.sellerId.value = it },
            label = { Text("Your Instagram Page ID (e.g. @zara)") },
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)
        )
        
        if (sellerProducts.isEmpty()) {"""

content = content.replace(list_code, list_new)

# Modify LazyColumn padding
content = content.replace("modifier = Modifier.fillMaxSize().padding(padding),", "modifier = Modifier.fillMaxSize().padding(bottom = padding.calculateBottomPadding()),")
# But wait, padding might be needed at top for Scaffold.
# Let's wrap the whole thing inside a Column

with open("app/src/main/java/com.aistudio.fitmirror.qwertx/ui/screens/SellerDashboardScreen.kt", "w") as f:
    f.write(content)
