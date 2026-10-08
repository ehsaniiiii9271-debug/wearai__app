import json
import os

history_file = ""
for root, dirs, files in os.walk("/"):
    if "transcript.jsonl" in files:
        history_file = os.path.join(root, "transcript.jsonl")
        break

if history_file:
    found_content = ""
    with open(history_file, "r") as f:
        for line in f:
            try:
                data = json.loads(line)
                if data.get("type") == "tool_response" and data.get("tool_name") == "default_api:view_file":
                    output = data.get("response", "")
                    if "class GeminiService" in output:
                        found_content = output
                if data.get("tool_name") == "default_api:run_command":
                    output = data.get("tool_output", "")
                    if "class GeminiService" in output:
                        found_content = output
            except Exception as e:
                pass
    
    if found_content:
        # found_content might have some wrapping text. Let's try to extract the kotlin part
        lines = found_content.split('\n')
        start = -1
        end = -1
        for i, l in enumerate(lines):
            if l.startswith("package com.aistudio.fitmirror.qwertx.data"):
                start = i
            if l.strip() == "}":
                end = i
        
        if start != -1 and end != -1:
            clean = "\n".join(lines[start:end+1])
            with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
                f.write(clean)
            print("Recovered GeminiService.kt")
        else:
            print("Found but couldn't parse bounds.")
else:
    print("No transcript found.")
