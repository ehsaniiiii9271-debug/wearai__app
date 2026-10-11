import re

with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    content = f.read()

# Fix describeClothing call
content = content.replace("val clothingDescription = describeClothing(clothingPhotoBase64)", "val clothingDescription = describeClothing(clothingPhotosBase64.first())")

# Fix OpenRouter prompt call
openrouter_old = """                            content = listOf(
                                OpenRouterContentPart(type = "text", text = promptText),
                                OpenRouterContentPart(
                                    type = "image_url",
                                    imageUrl = OpenRouterImageUrl(url = "data:image/jpeg;base64,$clothingPhotoBase64")
                                )
                            )"""

openrouter_new = """                            content = listOf(
                                OpenRouterContentPart(type = "text", text = promptText)
                            ) + clothingPhotosBase64.map { 
                                OpenRouterContentPart(
                                    type = "image_url",
                                    imageUrl = OpenRouterImageUrl(url = "data:image/jpeg;base64,$it")
                                )
                            }"""
content = content.replace(openrouter_old, openrouter_new)

# Fix native gemini parts in try block inside generateSdxlPrompt
native_parts_old = """                            parts = listOf(
                                GeminiPart(text = promptText),
                                GeminiPart(inlineData = GeminiInlineData(mimeType = "image/jpeg", data = userPhotoBase64)),
                                GeminiPart(inlineData = GeminiInlineData(mimeType = "image/jpeg", data = clothingPhotoBase64))
                            )"""
native_parts_new = """                            parts = listOf(
                                GeminiPart(text = promptText),
                                GeminiPart(inlineData = GeminiInlineData(mimeType = "image/jpeg", data = userPhotoBase64))
                            ) + clothingPhotosBase64.map { GeminiPart(inlineData = GeminiInlineData(mimeType = "image/jpeg", data = it)) }"""
content = content.replace(native_parts_old, native_parts_new)


# Fix openrouter parts in generateTryOn
openrouter2_old = """                                OpenRouterContentPart(
                                    type = "image_url",
                                    imageUrl = OpenRouterImageUrl(url = "data:image/jpeg;base64,$userPhotoBase64")
                                ),
                                OpenRouterContentPart(
                                    type = "image_url",
                                    imageUrl = OpenRouterImageUrl(url = "data:image/jpeg;base64,$clothingPhotoBase64")
                                )"""
openrouter2_new = """                                OpenRouterContentPart(
                                    type = "image_url",
                                    imageUrl = OpenRouterImageUrl(url = "data:image/jpeg;base64,$userPhotoBase64")
                                )
                            ) + clothingPhotosBase64.map { 
                                OpenRouterContentPart(
                                    type = "image_url",
                                    imageUrl = OpenRouterImageUrl(url = "data:image/jpeg;base64,$it")
                                )
                            }"""
content = content.replace(openrouter2_old, openrouter2_new)

with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.write(content)
