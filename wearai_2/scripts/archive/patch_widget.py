import re

with open("app/src/main/java/com.aistudio.fitmirror.qwertx/services/FloatingWidgetService.kt", "r") as f:
    content = f.read()

# Add imports if missing
imports = """import java.io.File
import java.io.FileOutputStream
import android.net.Uri
import android.widget.LinearLayout
import com.aistudio.fitmirror.qwertx.MainActivity"""
if "import java.io.File" not in content:
    content = content.replace("import android.app.Service", imports + "\nimport android.app.Service")

# Setup UI
setup_ui_replacement = """        val layoutParams = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY else WindowManager.LayoutParams.TYPE_PHONE,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        )
        layoutParams.gravity = Gravity.TOP or Gravity.START
        layoutParams.x = 0
        layoutParams.y = 100

        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(android.graphics.Color.parseColor("#E6000000"))
        }

        val btnCamera = ImageView(this).apply {
            setImageResource(android.R.drawable.ic_menu_camera)
            setPadding(32, 32, 32, 32)
        }
        
        val btnCheck = ImageView(this).apply {
            setImageResource(android.R.drawable.ic_menu_send)
            setPadding(32, 32, 32, 32)
        }

        container.addView(btnCamera)
        container.addView(btnCheck)
        
        floatingView = container

        var initialX = 0
        var initialY = 0
        var initialTouchX = 0f
        var initialTouchY = 0f
        
        container.setOnTouchListener { v, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    initialX = layoutParams.x
                    initialY = layoutParams.y
                    initialTouchX = event.rawX
                    initialTouchY = event.rawY
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    layoutParams.x = initialX + (event.rawX - initialTouchX).toInt()
                    layoutParams.y = initialY + (event.rawY - initialTouchY).toInt()
                    windowManager.updateViewLayout(floatingView, layoutParams)
                    true
                }
                MotionEvent.ACTION_UP -> {
                    true
                }
                else -> false
            }
        }
        
        btnCamera.setOnClickListener {
            onFloatingWidgetClick()
        }
        
        btnCheck.setOnClickListener {
            if (ScannedState.clothingUri.value != null) {
                ScannedState.shouldProcess.value = true
                val intent = Intent(this@FloatingWidgetService, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
                }
                startActivity(intent)
                stopSelf()
            } else {
                Toast.makeText(this@FloatingWidgetService, "Please scan the clothes first.", Toast.LENGTH_SHORT).show()
            }
        }

        windowManager.addView(floatingView, layoutParams)"""

content = re.sub(r'val layoutParams = WindowManager\.LayoutParams\(.*?windowManager\.addView\(floatingView, layoutParams\)', setup_ui_replacement, content, flags=re.DOTALL)

# Modify processScreenshot
process_screenshot_replacement = """    private fun processScreenshot(bitmap: Bitmap) {
        Toast.makeText(this, "Scanning page and checking seller...", Toast.LENGTH_SHORT).show()
        
        try {
            val file = File(cacheDir, "scanned_clothing.jpg")
            val out = FileOutputStream(file)
            bitmap.compress(Bitmap.CompressFormat.JPEG, 90, out)
            out.flush()
            out.close()
            ScannedState.clothingUri.value = Uri.fromFile(file)
        } catch (e: Exception) {
            e.printStackTrace()
        }

        Handler(Looper.getMainLooper()).postDelayed({
            val toast = Toast.makeText(this, "Scan complete! Click the send icon to apply.", Toast.LENGTH_LONG)
            toast.show()
        }, 1500)
    }"""
content = re.sub(r'private fun processScreenshot\(bitmap: Bitmap\) \{.*?\}(?=\n    private fun createNotificationChannel)', process_screenshot_replacement, content, flags=re.DOTALL)

with open("app/src/main/java/com.aistudio.fitmirror.qwertx/services/FloatingWidgetService.kt", "w") as f:
    f.write(content)

