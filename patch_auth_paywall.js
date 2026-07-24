const fs = require('fs');
const file = 'app/src/main/java/com/example/ui/screens/PaywallScreen.kt';
let code = fs.readFileSync(file, 'utf8');

const replacement = `                                Spacer(modifier = Modifier.height(16.dp))
                                
                                val isLoggedIn = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null
                                
                                if (isLoggedIn) {
                                    FashionGradientButton(
                                        text = "I HAVE PAID",
                                        onClick = {
                                            viewModel.createCryptoPayment(currentPlans[currentSelectedIndex].id, currentPlans[currentSelectedIndex].priceText)
                                        },
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Text("After paying, click the button above. Activation may take up to 24 hours.", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSecondaryContainer, textAlign = TextAlign.Center)
                                } else {
                                    FashionGradientButton(
                                        text = "LOG IN TO SUBSCRIBE",
                                        onClick = onClose,
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Text("You must be logged in to confirm your payment.", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.error, textAlign = TextAlign.Center)
                                }`;

const regex = /Spacer\(modifier = Modifier\.height\(16\.dp\)\)\s*FashionGradientButton\(\s*text = "I HAVE PAID",[\s\S]*?textAlign = TextAlign\.Center\)/;
code = code.replace(regex, replacement);

fs.writeFileSync(file, code);
