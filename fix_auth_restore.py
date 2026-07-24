import re

# 1. Restore MainActivity.kt
with open('app/src/main/java/com/example/MainActivity.kt', 'r') as f:
    main_content = f.read()
main_content = main_content.replace('val startDestination = "home"', 'val startDestination = if (authRepo.isUserSignedIn()) "home" else "onboarding"')
with open('app/src/main/java/com/example/MainActivity.kt', 'w') as f:
    f.write(main_content)

# 2. Restore NavGraph.kt (Require auth to try-on)
with open('app/src/main/java/com/example/ui/navigation/NavGraph.kt', 'r') as f:
    nav_content = f.read()

old_on_new = """                onNewTryOn = {
                    tryOnViewModel.reset()
                    navController.navigate("tryon_step1")
                },"""

new_on_new = """                onNewTryOn = {
                    if (authRepo.isUserSignedIn()) {
                        tryOnViewModel.reset()
                        navController.navigate("tryon_step1")
                    } else {
                        navController.navigate("signup")
                    }
                },"""

if old_on_new in nav_content:
    nav_content = nav_content.replace(old_on_new, new_on_new)
with open('app/src/main/java/com/example/ui/navigation/NavGraph.kt', 'w') as f:
    f.write(nav_content)

# 3. TryOnViewModel.kt - Remove anonymous bypass
with open('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', 'r') as f:
    tvm = f.read()

tvm = re.sub(r'if \(auth\.currentUser == null\).*?\} catch\(e: Exception\) \{\}\n\s*\}', '', tvm, flags=re.DOTALL)
with open('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', 'w') as f:
    f.write(tvm)

