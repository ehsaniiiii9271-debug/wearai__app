import re

with open('app/src/main/java/com/example/MainActivity.kt', 'r') as f:
    content = f.read()

content = content.replace(
    'val startDestination = if (authRepo.isUserSignedIn()) "home" else "onboarding"',
    'val startDestination = "home"'
)

with open('app/src/main/java/com/example/MainActivity.kt', 'w') as f:
    f.write(content)
