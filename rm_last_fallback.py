with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    content = f.read()

idx = content.find("// Fallback to OpenRouter")
if idx != -1:
    end_idx = content.find("val clothingDescription", idx)
    
    if end_idx != -1:
        # We also need to remove the "        // Ultimate simple fallback if AI call fails entirely" that precedes it
        end_idx2 = content.find("// Ultimate simple fallback", idx)
        if end_idx2 != -1:
            end_idx = end_idx2
        
        content = content[:idx] + content[end_idx:]

with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.write(content)
