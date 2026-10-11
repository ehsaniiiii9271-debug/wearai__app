import re

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "r") as f:
    content = f.read()

# Fix onStartCommand and remove the leftover junk
start_idx = content.find("    override fun onStartCommand")
end_idx = content.find('    @SuppressLint("ClickableViewAccessibility")')

if start_idx != -1 and end_idx != -1:
    correct_on_start = """    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_START) {
            projectionResultCode = intent.getIntExtra(EXTRA_RESULT_CODE, 0)
            projectionResultData = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableExtra(EXTRA_RESULT_INTENT, Intent::class.java)
            } else {
                intent.getParcelableExtra<Intent>(EXTRA_RESULT_INTENT)
            }
        }
        return START_NOT_STICKY
    }

"""
    content = content[:start_idx] + correct_on_start + content[end_idx:]

with open("app/src/main/java/com/example/services/FloatingWidgetService.kt", "w") as f:
    f.write(content)
