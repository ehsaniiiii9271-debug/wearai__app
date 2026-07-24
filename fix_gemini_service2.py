import re

with open('app/src/main/java/com/example/data/GeminiService.kt', 'r') as f:
    content = f.read()

# Fix the import
content = content.replace('import kotlinx.coroutines.delay\npackage com.example.data\n', 'package com.example.data\nimport kotlinx.coroutines.delay\n')
content = content.replace('import kotlinx.coroutines.delay\npackage com.example.data', 'package com.example.data\nimport kotlinx.coroutines.delay\n')
content = content.replace('ENV_REPLICATE_API_TOKEN', 'ENV_REPLICATE_API_TOKEN')

# Also wait, ENV_REPLICATE_API_TOKEN is not in BuildConfig. We need to catch it or define it.
# Actually, the user added it to secrets, so the build system generates it as ENV_REPLICATE_API_TOKEN in BuildConfig!
# Let's verify BuildConfig contains it. Wait, the error is: "Unresolved reference 'ENV_REPLICATE_API_TOKEN'".
# This means it might be named REPLICATE_API_TOKEN, or maybe they named it differently?
# The user's screenshot shows: REPLICATE_API_TOKEN

content = content.replace('com.example.BuildConfig.ENV_REPLICATE_API_TOKEN', 'com.example.BuildConfig.REPLICATE_API_TOKEN')
content = content.replace('com.example.BuildConfig.REPLICATE_API_TOKEN', 'com.example.BuildConfig.REPLICATE_API_TOKEN')

with open('app/src/main/java/com/example/data/GeminiService.kt', 'w') as f:
    f.write(content)
