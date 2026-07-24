import re

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "r") as f:
    content = f.read()

# Hide floating view when showing overlay
show_old = """    private fun showSelectionOverlay(bitmap: Bitmap) {
        val overlayParams = WindowManager.LayoutParams("""

show_new = """    private fun showSelectionOverlay(bitmap: Bitmap) {
        if (::floatingView.isInitialized) {
            floatingView.visibility = android.view.View.GONE
        }
        val overlayParams = WindowManager.LayoutParams("""
content = content.replace(show_old, show_new)

# Show floating view on confirm
confirm_old = """        btnConfirm.setOnClickListener {
            try {
                val fileName = "scanned_clothing_" + System.currentTimeMillis() + ".jpg\""""
confirm_new = """        btnConfirm.setOnClickListener {
            if (::floatingView.isInitialized) {
                floatingView.visibility = android.view.View.VISIBLE
            }
            try {
                val fileName = "scanned_clothing_" + System.currentTimeMillis() + ".jpg\""""
content = content.replace(confirm_old, confirm_new)

# Show floating view on close
close_old = """        btnClose.setOnClickListener {
            windowManager.removeView(frameLayout)"""
close_new = """        btnClose.setOnClickListener {
            if (::floatingView.isInitialized) {
                floatingView.visibility = android.view.View.VISIBLE
            }
            windowManager.removeView(frameLayout)"""
content = content.replace(close_old, close_new)

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "w") as f:
    f.write(content)
