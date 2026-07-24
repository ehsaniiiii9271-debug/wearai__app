import re

with open("app/src/main/java/com/example/ui/screens/PaywallScreen.kt", "r") as f:
    content = f.read()

target = """                        val isLoggedIn = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null
                        
                        if (isLoggedIn || currentPlans[currentSelectedIndex].id == "business_test") {"""

replacement = """                        val isLoggedIn = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null
                        
                        if (isLoggedIn) {"""

content = content.replace(target, replacement)

target2 = """                                Text("Please send the exact amount for the selected plan to the following TRC20 address:")"""
replacement2 = """                                Text("Please send ${currentPlans[currentSelectedIndex].priceText} (which includes your 30% discount) to the following TRC20 address:")"""

content = content.replace(target2, replacement2)

with open("app/src/main/java/com/example/ui/screens/PaywallScreen.kt", "w") as f:
    f.write(content)
