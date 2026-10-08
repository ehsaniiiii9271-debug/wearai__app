with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "r") as f:
    content = f.read()

target = """                _freeUsesRemaining.value = profile.freeUsesRemaining
                _isSubscribed.value = profile.isSubscribed"""

replacement = """                _freeUsesRemaining.value = profile.freeUsesRemaining
                _isSubscribed.value = profile.isSubscribed
                _instagramPageId.value = profile.instagramPageId"""

if "_instagramPageId.value = profile.instagramPageId" not in content:
    content = content.replace(target, replacement)

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "w") as f:
    f.write(content)
