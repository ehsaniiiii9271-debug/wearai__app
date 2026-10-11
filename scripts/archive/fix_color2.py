import re

with open('app/src/main/java/com/example/ui/screens/SellerDashboardScreen.kt', 'r') as f:
    content = f.read()

if "import androidx.compose.ui.graphics.Color" not in content:
    content = content.replace(
        'import androidx.compose.ui.Alignment',
        'import androidx.compose.ui.Alignment\nimport androidx.compose.ui.graphics.Color'
    )

    with open('app/src/main/java/com/example/ui/screens/SellerDashboardScreen.kt', 'w') as f:
        f.write(content)
