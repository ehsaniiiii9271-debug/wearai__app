with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "r") as f:
    content = f.read()

content = content.replace("import com.example.services.FloatingWidgetService\\n", "")
content = content.replace("import com.example.services.ScannedState\\n", "")

old_card = """                                FashionCard(
                                    modifier = Modifier.weight(1f).aspectRatio(0.8f),
                                    onClick = { viewModel.removeClothingItem(itemUri) }
                                ) {
                                    Box(modifier = Modifier.fillMaxSize()) {"""
new_card = """                                FashionCard(
                                    modifier = Modifier.weight(1f).aspectRatio(0.8f)
                                ) {
                                    Box(modifier = Modifier.fillMaxSize().clickable { viewModel.removeClothingItem(itemUri) }) {"""

content = content.replace(old_card, new_card)

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "w") as f:
    f.write(content)
