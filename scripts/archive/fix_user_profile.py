import re

with open("app/src/main/java/com/example/data/UserRepository.kt", "r") as f:
    content = f.read()

target = """    val isSubscribed: Boolean = false,
    val lastPhotoUrl: String? = null
)"""

replacement = """    val isSubscribed: Boolean = false,
    val lastPhotoUrl: String? = null,
    val instagramPageId: String? = null
)"""

content = content.replace(target, replacement)

with open("app/src/main/java/com/example/data/UserRepository.kt", "w") as f:
    f.write(content)
