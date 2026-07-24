const fs = require('fs');
let content = fs.readFileSync("app/src/main/java/com/example/data/GeminiService.kt", "utf8");
content = content.replace('            val cleanPrompt = sdxlPrompt.replace("\\"", "\\\\\\"").replace("\\n", " ").replace("\\r", " ").trim()", " ").replace("", " ").trim()', '            val cleanPrompt = sdxlPrompt.replace("\\\"", "\\\\\\\"").replace("\\n", " ").replace("\\r", " ").trim()');
fs.writeFileSync("app/src/main/java/com/example/data/GeminiService.kt", content);
