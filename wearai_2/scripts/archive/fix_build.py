import re

with open('app/src/main/java/com/example/data/GeminiService.kt', 'r') as f:
    content = f.read()

pattern = re.compile(r'        val openRouterKey = try \{\n            val key = com\.example\.BuildConfig\.OPENROUTER_API_KEY\n            if \(key\.isNotEmpty\(\) && key != "YOUR_OPENROUTER_API_KEY"\) key else com\.example\.BuildConfig\.OPENROUTER_API_KEY\n        \} catch \(e: Exception\) \{ "" \}')
replacement = """        val openRouterKey = try {
            val field = com.aistudio.fitmirror.qwertx.BuildConfig::class.java.getField("OPENROUTER_API_KEY")
            val key = field.get(null) as String
            if (key.isNotEmpty() && key != "YOUR_OPENROUTER_API_KEY") key else ""
        } catch (e: Exception) { 
            try {
                com.aistudio.fitmirror.qwertx.BuildConfig.ENV_GEMINI_API_KEY
            } catch (e2: Exception) { "" }
        }"""
content = pattern.sub(replacement, content)

with open('app/src/main/java/com/example/data/GeminiService.kt', 'w') as f:
    f.write(content)

