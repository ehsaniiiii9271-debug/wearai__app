import re

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "r") as f:
    content = f.read()

# Add a text view for Seller ID to the container
setup_old = """        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(android.graphics.Color.parseColor("#E6000000"))
        }

        val btnCamera = ImageView(this).apply {"""

setup_new = """        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(android.graphics.Color.parseColor("#E6000000"))
        }
        
        val tvSeller = android.widget.TextView(this).apply {
            text = "Watching:\\n" + ScannedState.sellerId.value
            setTextColor(android.graphics.Color.WHITE)
            textSize = 12f
            setPadding(16, 16, 16, 8)
            gravity = android.view.Gravity.CENTER
        }
        container.addView(tvSeller)

        val btnCamera = ImageView(this).apply {"""

content = content.replace(setup_old, setup_new)

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "w") as f:
    f.write(content)
