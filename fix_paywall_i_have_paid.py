import re

with open("app/src/main/java/com/example/ui/screens/PaywallScreen.kt", "r") as f:
    content = f.read()

# 1. Update text "Verifying transaction hash..." to "Processing..."
content = content.replace('Text("Verifying transaction hash...")', 'Text("Processing...")')

# 2. Update PaymentSuccess message
old_success = """                                Text("Subscription Activated!", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                                Spacer(modifier = Modifier.height(8.dp))
                                Text("Welcome! You now have access to premium codes and the Seller Dashboard.", textAlign = TextAlign.Center)"""

new_success = """                                Text("Success", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                                Spacer(modifier = Modifier.height(8.dp))
                                Text("Thanks! Your subscription is being processed.", textAlign = TextAlign.Center)"""
content = content.replace(old_success, new_success)

# 3. Update button text and action
old_button = """                            FashionGradientButton(
                                text = if (currentPlans[currentSelectedIndex].id == "business_test") "START FREE TRIAL" else "PAY WITH CRYPTO (USDT)",
                                onClick = {
                                    if (currentPlans[currentSelectedIndex].id == "business_test") {
                                        viewModel.processWalletPayment("FREE_TEST_BYPASS", currentPlans[currentSelectedIndex].title)
                                    } else {
                                        viewModel.createPaymentInvoice(currentPlans[currentSelectedIndex].title, currentPlans[currentSelectedIndex].priceText)
                                    }
                                },
                                modifier = Modifier.fillMaxWidth()
                            )
                            Spacer(modifier = Modifier.height(8.dp))
                            if (currentPlans[currentSelectedIndex].id != "business_test") {
                                Text("Accepted: TRON USDT / TRX (TRC20)", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onBackground, textAlign = TextAlign.Center)
                            }"""

new_button = """                            FashionGradientButton(
                                text = if (currentPlans[currentSelectedIndex].id == "business_test") "START FREE TRIAL" else "I HAVE PAID",
                                onClick = {
                                    if (currentPlans[currentSelectedIndex].id == "business_test") {
                                        viewModel.processWalletPayment("FREE_TEST_BYPASS", currentPlans[currentSelectedIndex].title)
                                    } else {
                                        viewModel.processWalletPayment("MANUAL_PAY", currentPlans[currentSelectedIndex].title, currentPlans[currentSelectedIndex].priceText)
                                    }
                                },
                                modifier = Modifier.fillMaxWidth()
                            )
                            Spacer(modifier = Modifier.height(8.dp))"""
content = content.replace(old_button, new_button)

with open("app/src/main/java/com/example/ui/screens/PaywallScreen.kt", "w") as f:
    f.write(content)
