import re

with open('app/src/main/java/com/example/ui/screens/PaywallScreen.kt', 'r') as f:
    content = f.read()

old_click = """                                onClick = {
                                    if (currentPlans[currentSelectedIndex].id == "business_test") {
                                        onNavigateToMetaAi()
                                    } else {
                                        viewModel.processWalletPayment("MANUAL_PAY", currentPlans[currentSelectedIndex].title, currentPlans[currentSelectedIndex].priceText)
                                    }
                                }"""

new_click = """                                onClick = {
                                    if (currentPlans[currentSelectedIndex].id == "business_test") {
                                        viewModel.processWalletPayment("FREE_TEST_BYPASS", currentPlans[currentSelectedIndex].title, currentPlans[currentSelectedIndex].priceText)
                                    } else {
                                        viewModel.processWalletPayment("MANUAL_PAY", currentPlans[currentSelectedIndex].title, currentPlans[currentSelectedIndex].priceText)
                                    }
                                }"""

if old_click in content:
    content = content.replace(old_click, new_click)
    with open('app/src/main/java/com/example/ui/screens/PaywallScreen.kt', 'w') as f:
        f.write(content)
    print("Fixed PaywallScreen")
else:
    print("Not found")
