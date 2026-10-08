with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    content = f.read()

# We know the first copy of GeminiClient is at line 72.
# The second copy of GeminiClient is at line 234.
# Everything from line 234 onwards is garbage duplication.

idx = content.find("object GeminiClient {", 100) # skip the first one
if idx != -1:
    content = content[:idx]
    
with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.write(content)
