import re

with open("app/src/main/java/com/example/ui/screens/PaywallScreen.kt", "r") as f:
    content = f.read()

target = """                        val isLoggedIn = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null
                        
                        if (isLoggedIn || currentPlans[currentSelectedIndex].id == "business_test") {"""

replacement = """                        val isLoggedIn = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null
                        
                        if (isLoggedIn) {"""

content = content.replace(target, replacement)

with open("app/src/main/java/com/example/ui/screens/PaywallScreen.kt", "w") as f:
    f.write(content)
