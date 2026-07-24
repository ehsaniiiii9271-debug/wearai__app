with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    content = f.read()

bad_openrouter = """                            content = listOf(
                                OpenRouterContentPart(type = "text", text = promptText)
                            ) + clothingPhotosBase64.map { 
                                OpenRouterContentPart(
                                    type = "image_url",
                                    imageUrl = OpenRouterImageUrl(url = "data:image/jpeg;base64,$it")
                                )
                            }"""

good_openrouter = """                            content = listOf(
                                OpenRouterContentPart(type = "text", text = promptText),
                                OpenRouterContentPart(
                                    type = "image_url",
                                    imageUrl = OpenRouterImageUrl(url = "data:image/jpeg;base64,$clothingPhotoBase64")
                                )
                            )"""

content = content.replace(bad_openrouter, good_openrouter, 1) # Only replace the first occurrence (in describeClothing)

with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.write(content)
