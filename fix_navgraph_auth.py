import re

with open('app/src/main/java/com/example/ui/navigation/NavGraph.kt', 'r') as f:
    content = f.read()

old_on_new = """                onNewTryOn = {
                    if (authRepo.isUserSignedIn()) {
                        tryOnViewModel.reset()
                        navController.navigate("meta_ai")
                    } else {
                        navController.navigate("signup")
                    }
                },"""

new_on_new = """                onNewTryOn = {
                    tryOnViewModel.reset()
                    navController.navigate("meta_ai")
                },"""

if old_on_new in content:
    content = content.replace(old_on_new, new_on_new)
    with open('app/src/main/java/com/example/ui/navigation/NavGraph.kt', 'w') as f:
        f.write(content)
