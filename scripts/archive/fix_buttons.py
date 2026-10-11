import re

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "r") as f:
    content = f.read()

buttons_old = """        val btnConfirm = android.widget.Button(this).apply {
            text = "Save & Keep Scrolling"
            setBackgroundColor(android.graphics.Color.parseColor("#E91E63")) // FashionPink
            setTextColor(android.graphics.Color.WHITE)
            setPadding(48, 24, 48, 24)
        }
        val btnParams = FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT)
        btnParams.gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
        btnParams.bottomMargin = 150
        frameLayout.addView(btnConfirm, btnParams)
        
        btnConfirm.setOnClickListener {
            if (::floatingView.isInitialized) {
                floatingView.visibility = android.view.View.VISIBLE
            }
            try {
                val fileName = "scanned_clothing_" + System.currentTimeMillis() + ".jpg"
                val file = File(cacheDir, fileName)
                val out = FileOutputStream(file)
                mutableBitmap.compress(Bitmap.CompressFormat.JPEG, 90, out)
                out.flush()
                out.close()
                ScannedState.clothingUris.value = ScannedState.clothingUris.value + Uri.fromFile(file)
            } catch (e: Exception) {
                e.printStackTrace()
            }
            
            windowManager.removeView(frameLayout)
            selectionOverlay = null
            isScanning = false
            Toast.makeText(this, "Items selected. Click send to process.", Toast.LENGTH_SHORT).show()
        }"""

buttons_new = """        val bottomLayout = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
        }
        val btnParams = FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT)
        btnParams.gravity = Gravity.BOTTOM
        btnParams.bottomMargin = 150
        frameLayout.addView(bottomLayout, btnParams)
        
        val btnConfirm = android.widget.Button(this).apply {
            text = "Keep Scrolling"
            setBackgroundColor(android.graphics.Color.parseColor("#333333"))
            setTextColor(android.graphics.Color.WHITE)
            setPadding(32, 24, 32, 24)
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                setMargins(32, 0, 16, 0)
            }
        }
        
        val btnSend = android.widget.Button(this).apply {
            text = "Save & Try On"
            setBackgroundColor(android.graphics.Color.parseColor("#E91E63")) // FashionPink
            setTextColor(android.graphics.Color.WHITE)
            setPadding(32, 24, 32, 24)
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                setMargins(16, 0, 32, 0)
            }
        }
        
        bottomLayout.addView(btnConfirm)
        bottomLayout.addView(btnSend)
        
        val saveAction = {
            try {
                val fileName = "scanned_clothing_" + System.currentTimeMillis() + ".jpg"
                val file = File(cacheDir, fileName)
                val out = FileOutputStream(file)
                mutableBitmap.compress(Bitmap.CompressFormat.JPEG, 90, out)
                out.flush()
                out.close()
                ScannedState.clothingUris.value = ScannedState.clothingUris.value + Uri.fromFile(file)
            } catch (e: Exception) {
                e.printStackTrace()
            }
            
            windowManager.removeView(frameLayout)
            selectionOverlay = null
            isScanning = false
        }
        
        btnConfirm.setOnClickListener {
            if (::floatingView.isInitialized) {
                floatingView.visibility = android.view.View.VISIBLE
            }
            saveAction()
            Toast.makeText(this, "Saved! You can scan more.", Toast.LENGTH_SHORT).show()
        }
        
        btnSend.setOnClickListener {
            saveAction()
            ScannedState.shouldProcess.value = true
            val intent = Intent(this@FloatingWidgetService, com.aistudio.fitmirror.qwertx.ui.MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
            }
            startActivity(intent)
            stopSelf()
        }"""
content = content.replace(buttons_old, buttons_new)

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "w") as f:
    f.write(content)
