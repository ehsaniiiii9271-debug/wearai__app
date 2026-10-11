import re

with open('app/src/main/java/com.aistudio.fitmirror.qwertx/data/GeminiService.kt', 'r') as f:
    content = f.read()

# Fix API key
content = content.replace("com.aistudio.fitmirror.qwertx.BuildConfig.ENV_OPENROUTER_API_KEY", "com.aistudio.fitmirror.qwertx.BuildConfig.OPENROUTER_API_KEY")

# Fix Regex 1
old_regex1 = 'val urlRegex = "https?://[^ )\\n]+".toRegex()'
new_regex1 = 'val urlRegex = \"\"\"https?://[^ )\\n]+\"\"\".toRegex()'
content = content.replace(old_regex1, new_regex1)

old_regex1_alt = 'val urlRegex = "https?://[^ )\\n]+".toRegex()'
new_regex1_alt = 'val urlRegex = \"\"\"https?://[^ )\\n]+\"\"\".toRegex()'
content = content.replace(old_regex1_alt.replace('\\n', '\n'), new_regex1_alt)

# Fix Regex 2
old_regex2 = 'val b64Regex = "(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?".toRegex()'
new_regex2 = 'val b64Regex = \"\"\"(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?\"\"\".toRegex()'
content = content.replace(old_regex2, new_regex2)

# Fix Regex 1 actual string if python wrote it differently
content = re.sub(r'val urlRegex = "https\?://\[\^ \)\\n\]\+".toRegex\(\)', 'val urlRegex = """https?://[^ )\\n]+""".toRegex()', content)
content = re.sub(r'val urlRegex = "https\?://\[\^ \)\]\+?".toRegex\(\)', 'val urlRegex = """https?://[^ )\\n]+""".toRegex()', content)
content = re.sub(r'val urlRegex = ".*?".toRegex\(\)', 'val urlRegex = """https?://[^ )\\n]+""".toRegex()', content)
content = re.sub(r'val b64Regex = ".*?".toRegex\(\)', 'val b64Regex = """(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?""".toRegex()', content)


with open('app/src/main/java/com.aistudio.fitmirror.qwertx/data/GeminiService.kt', 'w') as f:
    f.write(content)
