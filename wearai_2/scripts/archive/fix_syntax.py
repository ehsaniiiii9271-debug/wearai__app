with open("app/src/main/java/com/example/data/GeminiService.kt", "r") as f:
    content = f.read()

bad_syntax = """                            }
                            )
                        )
                    )
                )"""

good_syntax = """                            }
                        )
                    )
                )"""

content = content.replace(bad_syntax, good_syntax)

with open("app/src/main/java/com/example/data/GeminiService.kt", "w") as f:
    f.write(content)
