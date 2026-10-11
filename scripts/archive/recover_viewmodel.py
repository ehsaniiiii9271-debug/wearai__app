import json

found_content = ""
with open("/.aistudio/artifacts/brain/dfaeb2e3-3061-41ff-8673-0b960df5203f/.system_generated/logs/transcript.jsonl", "r") as f:
    for line in f:
        try:
            data = json.loads(line)
            # Find the most recent view_file response for TryOnViewModel.kt
            if data.get("type") == "tool_response" and data.get("tool_name") == "default_api:view_file":
                output = data.get("response", "")
                if "class TryOnViewModel" in output:
                    found_content = output
        except:
            pass

print(len(found_content))
if found_content:
    with open("recovered_viewmodel.kt", "w") as f:
        f.write(found_content)
