import re

# 1. Modify TryOnScreens.kt
with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "r") as f:
    content = f.read()

imports = """import android.media.projection.MediaProjectionManager
import androidx.activity.result.contract.ActivityResultContracts
import android.app.Activity
"""
if "import android.media.projection.MediaProjectionManager" not in content:
    content = content.replace("import android.content.Intent", imports + "import android.content.Intent")

launcher_code = """
    val mediaProjectionManager = context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
    val projectionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK && result.data != null) {
            val intent = Intent(context, FloatingWidgetService::class.java).apply {
                action = FloatingWidgetService.ACTION_START
                putExtra(FloatingWidgetService.EXTRA_RESULT_CODE, result.resultCode)
                putExtra(FloatingWidgetService.EXTRA_RESULT_INTENT, result.data)
            }
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
            (context as? Activity)?.moveTaskToBack(true)
        }
    }
    
    var animateIn by remember { mutableStateOf(false) }"""

content = re.sub(r'    var animateIn by remember \{ mutableStateOf\(false\) \}', launcher_code, content)

btn_replacement = """onClick = {
                        if (!Settings.canDrawOverlays(context)) {
                            val intent = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}"))
                            context.startActivity(intent)
                        } else {
                            projectionLauncher.launch(mediaProjectionManager.createScreenCaptureIntent())
                        }
                    }"""

content = re.sub(r'onClick = \{\s*if \(\!Settings\.canDrawOverlays\(context\)\).*?\(context as\? Activity\)\?\.moveTaskToBack\(true\)\s*\}\s*\}', btn_replacement, content, flags=re.DOTALL)

with open("app/src/main/java/com/example/ui/screens/TryOnScreens.kt", "w") as f:
    f.write(content)


# 2. Modify FloatingWidgetService.kt
with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "r") as f:
    service_content = f.read()

# Add projection variables
if "private var projectionResultCode: Int = 0" not in service_content:
    service_content = service_content.replace(
        "    private var imageReader: ImageReader? = null",
        "    private var imageReader: ImageReader? = null\n    private var projectionResultCode: Int = 0\n    private var projectionResultData: Intent? = null\n    private var selectionOverlay: View? = null"
    )

# Fix onStartCommand
on_start_command_replacement = """    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_START) {
            projectionResultCode = intent.getIntExtra(EXTRA_RESULT_CODE, 0)
            projectionResultData = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableExtra(EXTRA_RESULT_INTENT, Intent::class.java)
            } else {
                intent.getParcelableExtra<Intent>(EXTRA_RESULT_INTENT)
            }
        }
        return START_NOT_STICKY
    }"""
service_content = re.sub(r'    override fun onStartCommand\(intent: Intent\?, flags: Int, startId: Int\): Int \{[\s\S]*?    \}', on_start_command_replacement, service_content)

# Fix onFloatingWidgetClick
on_click_replacement = """    private fun onFloatingWidgetClick() {
        if (!isScanning && projectionResultData != null) {
            isScanning = true
            startScreenCapture(projectionResultCode, projectionResultData!!)
        } else if (!isScanning) {
            Toast.makeText(this, "Permission not granted for screen capture.", Toast.LENGTH_SHORT).show()
        }
    }"""
service_content = re.sub(r'    private fun onFloatingWidgetClick\(\) \{[\s\S]*?    \}', on_click_replacement, service_content)

# Replace processScreenshot to show overlay
overlay_code = """    private fun processScreenshot(bitmap: Bitmap) {
        showSelectionOverlay(bitmap)
    }

    private fun showSelectionOverlay(bitmap: Bitmap) {
        val overlayParams = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY else WindowManager.LayoutParams.TYPE_PHONE,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        )
        
        val frameLayout = FrameLayout(this)
        frameLayout.setBackgroundColor(android.graphics.Color.BLACK)
        
        val imageView = ImageView(this)
        imageView.setImageBitmap(bitmap)
        imageView.scaleType = ImageView.ScaleType.FIT_CENTER
        frameLayout.addView(imageView, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        
        val dotsContainer = FrameLayout(this)
        frameLayout.addView(dotsContainer, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))

        imageView.setOnTouchListener { _, event ->
            if (event.action == MotionEvent.ACTION_DOWN) {
                val dot = ImageView(this)
                dot.setImageResource(android.R.drawable.ic_menu_myplaces)
                dot.setColorFilter(android.graphics.Color.parseColor("#E91E63")) // FashionPink
                val params = FrameLayout.LayoutParams(100, 100)
                params.leftMargin = event.x.toInt() - 50
                params.topMargin = event.y.toInt() - 50
                dotsContainer.addView(dot, params)
            }
            true
        }

        val btnConfirm = android.widget.Button(this).apply {
            text = "Apply These Clothes"
            setBackgroundColor(android.graphics.Color.parseColor("#E91E63")) // FashionPink
            setTextColor(android.graphics.Color.WHITE)
            setPadding(48, 24, 48, 24)
        }
        val btnParams = FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT)
        btnParams.gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
        btnParams.bottomMargin = 150
        frameLayout.addView(btnConfirm, btnParams)
        
        btnConfirm.setOnClickListener {
            // Save bitmap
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
            
            windowManager.removeView(frameLayout)
            selectionOverlay = null
            isScanning = false
            Toast.makeText(this, "Items selected. Click send to process.", Toast.LENGTH_SHORT).show()
        }

        val btnClose = ImageView(this).apply {
            setImageResource(android.R.drawable.ic_menu_close_clear_cancel)
            setBackgroundColor(android.graphics.Color.parseColor("#80000000"))
            setPadding(32, 32, 32, 32)
        }
        val closeParams = FrameLayout.LayoutParams(120, 120)
        closeParams.gravity = Gravity.TOP or Gravity.END
        closeParams.topMargin = 100
        closeParams.rightMargin = 50
        frameLayout.addView(btnClose, closeParams)
        
        btnClose.setOnClickListener {
            windowManager.removeView(frameLayout)
            selectionOverlay = null
            isScanning = false
        }

        windowManager.addView(frameLayout, overlayParams)
        selectionOverlay = frameLayout
    }"""
service_content = re.sub(r'    private fun processScreenshot\(bitmap: Bitmap\) \{[\s\S]*?\}, 1500\)\n    \}', overlay_code, service_content)

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "w") as f:
    f.write(service_content)

