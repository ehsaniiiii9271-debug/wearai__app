import re

with open('app/src/main/java/com/example/ui/screens/SellerDashboardScreen.kt', 'r') as f:
    content = f.read()

content = content.replace(
    'import androidx.compose.ui.graphics.Color',
    ''
).replace(
    'import androidx.compose.ui.draw.clip',
    'import androidx.compose.ui.draw.clip\nimport androidx.compose.ui.graphics.Color'
)

with open('app/src/main/java/com/example/ui/screens/SellerDashboardScreen.kt', 'w') as f:
    f.write(content)
