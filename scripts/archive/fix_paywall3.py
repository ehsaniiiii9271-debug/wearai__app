import re

with open("app/src/main/java/com/example/ui/screens/PaywallScreen.kt", "r") as f:
    content = f.read()

target = """                        val isLoggedIn = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null
                        
                        if (isLoggedIn) {
                            FashionGradientButton(
                                text = if (currentPlans[currentSelectedIndex].id == "business_test") "START FREE TRIAL" else "PAY WITH CRYPTO (USDT)",
                                onClick = {
                                    if (currentPlans[currentSelectedIndex].id == "business_test") {
                                        viewModel.processWalletPayment("FREE_TEST_BYPASS", currentPlans[currentSelectedIndex].title)
                                    } else {
                                        showWalletDialog = true
                                    }
                                },
                                modifier = Modifier.fillMaxWidth()
                            )
                            Spacer(modifier = Modifier.height(8.dp))
                            Text("Accepted: TRON USDT / TRX (TRC20)", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onBackground, textAlign = TextAlign.Center)
                        } else {
                            FashionGradientButton(
                                text = "LOG IN TO SUBSCRIBE",
                                onClick = onNavigateToLogin,
                                modifier = Modifier.fillMaxWidth()
                            )
                            Spacer(modifier = Modifier.height(8.dp))
                            Text("You must be logged in to proceed with payment.", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.error, textAlign = TextAlign.Center)
                        }"""

replacement = """                        val isLoggedIn = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null
                        
                        if (isLoggedIn || currentPlans[currentSelectedIndex].id == "business_test") {
                            FashionGradientButton(
                                text = if (currentPlans[currentSelectedIndex].id == "business_test") "START FREE TRIAL" else "PAY WITH CRYPTO (USDT)",
                                onClick = {
                                    if (currentPlans[currentSelectedIndex].id == "business_test") {
                                        viewModel.processWalletPayment("FREE_TEST_BYPASS", currentPlans[currentSelectedIndex].title)
                                    } else {
                                        showWalletDialog = true
                                    }
                                },
                                modifier = Modifier.fillMaxWidth()
                            )
                            Spacer(modifier = Modifier.height(8.dp))
                            if (currentPlans[currentSelectedIndex].id != "business_test") {
                                Text("Accepted: TRON USDT / TRX (TRC20)", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onBackground, textAlign = TextAlign.Center)
                            }
                        } else {
                            FashionGradientButton(
                                text = "LOG IN TO SUBSCRIBE",
                                onClick = onNavigateToLogin,
                                modifier = Modifier.fillMaxWidth()
                            )
                            Spacer(modifier = Modifier.height(8.dp))
                            Text("You must be logged in to proceed with payment.", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.error, textAlign = TextAlign.Center)
                        }"""

content = content.replace(target, replacement)

with open("app/src/main/java/com/example/ui/screens/PaywallScreen.kt", "w") as f:
    f.write(content)
