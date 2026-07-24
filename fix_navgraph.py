import re

with open('app/src/main/java/com/example/ui/navigation/NavGraph.kt', 'r') as f:
    content = f.read()

# Replace meta_ai with tryon_step1
content = content.replace(
'''                onNewTryOn = {
                    tryOnViewModel.reset()
                    navController.navigate("meta_ai")
                },''',
'''                onNewTryOn = {
                    tryOnViewModel.reset()
                    navController.navigate("tryon_step1")
                },'''
)

# Remove composable("meta_ai")
pattern = re.compile(r'\s*composable\("meta_ai"\) \{.*?\n\s*\}\n', re.DOTALL)
content = pattern.sub('\n', content)

with open('app/src/main/java/com/example/ui/navigation/NavGraph.kt', 'w') as f:
    f.write(content)
