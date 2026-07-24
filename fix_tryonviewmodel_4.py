import re

with open('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', 'r') as f:
    content = f.read()

pattern = re.compile(r'_userProfile\.value = updatedProfile')
content = pattern.sub(r'loadUserProfile()', content)

with open('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', 'w') as f:
    f.write(content)
