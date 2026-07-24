import re

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "r") as f:
    content = f.read()

burn_dots = """        val mutableBitmap = bitmap.copy(Bitmap.Config.ARGB_8888, true)
        val canvas = android.graphics.Canvas(mutableBitmap)
        val paint = android.graphics.Paint().apply {
            color = android.graphics.Color.parseColor("#E91E63")
            style = android.graphics.Paint.Style.FILL
        }
"""

touch_listener = """        imageView.setOnTouchListener { _, event ->
            if (event.action == MotionEvent.ACTION_DOWN) {
                val dot = ImageView(this)
                dot.setImageResource(android.R.drawable.ic_menu_myplaces)
                dot.setColorFilter(android.graphics.Color.parseColor("#E91E63")) // FashionPink
                val params = FrameLayout.LayoutParams(100, 100)
                params.leftMargin = event.x.toInt() - 50
                params.topMargin = event.y.toInt() - 50
                dotsContainer.addView(dot, params)
                
                // Burn onto bitmap
                canvas.drawCircle(event.x, event.y, 25f, paint)
                
                val innerPaint = android.graphics.Paint().apply {
                    color = android.graphics.Color.WHITE
                    style = android.graphics.Paint.Style.FILL
                }
                canvas.drawCircle(event.x, event.y, 10f, innerPaint)
            }
            true
        }"""

save_bitmap = """                bitmap.compress(Bitmap.CompressFormat.JPEG, 90, out)"""
new_save_bitmap = """                mutableBitmap.compress(Bitmap.CompressFormat.JPEG, 90, out)"""

content = content.replace("        val frameLayout = FrameLayout(this)", burn_dots + "\n        val frameLayout = FrameLayout(this)")
content = re.sub(r'        imageView\.setOnTouchListener \{[\s\S]*?        \}', touch_listener, content)
content = content.replace(save_bitmap, new_save_bitmap)

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "w") as f:
    f.write(content)
