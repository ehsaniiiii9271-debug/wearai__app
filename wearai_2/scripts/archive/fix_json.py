import re

with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    content = f.read()

bad = '''            val cleanPrompt = prompt.replace("\\"", "\\\\\\"").replace("\\\\n", " ").replace("\\\\r", " ").trim()
            val url = "https://image.pollinations.ai/"
            
            val jsonPayload = """{
                "prompt": "$cleanPrompt",
                "width": 768,
                "height": 1024,
                "nologo": true,
                "model": "flux"
            }""".trimIndent()'''

good = '''            val url = "https://image.pollinations.ai/"
            
            val jsonObject = org.json.JSONObject()
            jsonObject.put("prompt", prompt.trim())
            jsonObject.put("width", 768)
            jsonObject.put("height", 1024)
            jsonObject.put("nologo", true)
            jsonObject.put("model", "flux")
            val jsonPayload = jsonObject.toString()'''

content = content.replace(bad, good)

with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.write(content)
