import os
import re

history_file = ""
# search for previous cat outputs
for root, dirs, files in os.walk("/"):
    if "transcript.jsonl" in files:
        history_file = os.path.join(root, "transcript.jsonl")
        break

print(f"Found transcript at {history_file}")
