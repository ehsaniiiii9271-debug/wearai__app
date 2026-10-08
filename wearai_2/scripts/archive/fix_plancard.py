import re

with open("app/src/main/java/com/example/ui/screens/PaywallScreen.kt", "r") as f:
    content = f.read()

target = """                                Text(
                    text = priceText,
                    style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.ExtraBold),
                    color = MaterialTheme.colorScheme.onSurface
                )"""

replacement = """                                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = priceText,
                        style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.ExtraBold),
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    if (originalPriceText != null) {
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = originalPriceText,
                            style = MaterialTheme.typography.titleMedium.copy(
                                fontWeight = FontWeight.Bold,
                                textDecoration = androidx.compose.ui.text.style.TextDecoration.LineThrough
                            ),
                            color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f)
                        )
                    }
                }"""

# Using regex to replace flexibly because of whitespace issues
content = re.sub(r'(\s+)Text\(\s*text = priceText,\s*style = MaterialTheme.typography.headlineSmall.copy\(fontWeight = FontWeight.ExtraBold\),\s*color = MaterialTheme.colorScheme.onSurface\s*\)', r'\1' + replacement.replace('\n', '\n\\1'), content, count=1)

with open("app/src/main/java/com/example/ui/screens/PaywallScreen.kt", "w") as f:
    f.write(content)
