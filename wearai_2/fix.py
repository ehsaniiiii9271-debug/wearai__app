with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    lines = f.readlines()

new_lines = lines[:430] + [
    '            val cleanPrompt = sdxlPrompt.replace("\\"", "\\\\\\"").replace("\\n", " ").replace("\\r", " ").trim()\n',
    '\n',
    '            // 4. Construct JSON payload for Hugging Face Inference API\n',
    '            val payload = """\n',
    '                {\n',
    '                  "inputs": "$cleanPrompt"\n',
    '                }\n',
    '            """.trimIndent()\n',
    '\n',
    '            val client = OkHttpClient.Builder()\n'
]

# find where OkHttpClient.Builder() is in the original to resume
resume_idx = -1
for i in range(431, len(lines)):
    if 'val client = OkHttpClient.Builder()' in lines[i]:
        resume_idx = i + 1
        break

if resume_idx != -1:
    new_lines.extend(lines[resume_idx:])

with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.writelines(new_lines)
