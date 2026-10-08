with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    content = f.read()

# Let's split by "package com.aistudio.fitmirror.qwertx.data"
parts = content.split("package com.aistudio.fitmirror.qwertx.data")

# The first part is empty (before the first package). The second part is the first copy!
if len(parts) >= 2:
    good_copy = "package com.aistudio.fitmirror.qwertx.data" + parts[1]
    with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
        f.write(good_copy)
    print("Saved first copy.")
