const fs = require('fs');
const file = '/app/applet/app/src/main/java/com/example/ui/screens/PaywallScreen.kt';
let code = fs.readFileSync(file, 'utf8');

const oldCode = `                        Card(
                            modifier = Modifier.fillMaxWidth(),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer)
                        ) {
                            Column(
                                modifier = Modifier.padding(16.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Text("Secure Crypto Payment", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold, color = MaterialTheme.colorScheme.onSecondaryContainer)
                                Spacer(modifier = Modifier.height(8.dp))
                                Text("Pay securely via NOWPayments. You can choose from 50+ cryptocurrencies including BTC, ETH, USDT, and more.", textAlign = TextAlign.Center, color = MaterialTheme.colorScheme.onSecondaryContainer, style = MaterialTheme.typography.bodySmall)
                                Spacer(modifier = Modifier.height(24.dp))
                                
                                val isLoggedIn = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null
                                
                                if (isLoggedIn) {
                                    FashionGradientButton(
                                        text = "PROCEED TO CHECKOUT",
                                        onClick = {
                                            viewModel.createPaymentInvoice(
                                                currentPlans[currentSelectedIndex].title, 
                                                currentPlans[currentSelectedIndex].priceText
                                            )
                                        },
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Text("You will be redirected to NOWPayments to complete your transaction.", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSecondaryContainer, textAlign = TextAlign.Center)
                                } else {
                                    FashionGradientButton(
                                        text = "LOG IN TO SUBSCRIBE",
                                        onClick = onNavigateToLogin,
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Text("You must be logged in to proceed with payment.", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.error, textAlign = TextAlign.Center)
                                }
                            }
                        }`;

const newCode = `                        var showWalletDialog by remember { mutableStateOf(false) }
                        var walletAddress by remember { mutableStateOf("") }
                        
                        if (showWalletDialog) {
                            AlertDialog(
                                onDismissRequest = { showWalletDialog = false },
                                title = { Text("Enter Wallet Address") },
                                text = {
                                    Column {
                                        Text("Please enter your wallet link or address to proceed with the withdrawal.")
                                        Spacer(modifier = Modifier.height(16.dp))
                                        OutlinedTextField(
                                            value = walletAddress,
                                            onValueChange = { walletAddress = it },
                                            placeholder = { Text("Wallet Address") },
                                            modifier = Modifier.fillMaxWidth()
                                        )
                                    }
                                },
                                confirmButton = {
                                    Button(
                                        onClick = {
                                            if (walletAddress.isNotBlank()) {
                                                viewModel.processWalletPayment(walletAddress, currentPlans[currentSelectedIndex].title)
                                                showWalletDialog = false
                                            }
                                        }
                                    ) {
                                        Text("Process Payment")
                                    }
                                },
                                dismissButton = {
                                    TextButton(onClick = { showWalletDialog = false }) {
                                        Text("Cancel")
                                    }
                                }
                            )
                        }

                        val isLoggedIn = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null
                        
                        if (isLoggedIn) {
                            FashionGradientButton(
                                text = "PAY WITH CRYPTO (USDT)",
                                onClick = {
                                    showWalletDialog = true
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
                        }`;

code = code.replace(oldCode, newCode);
fs.writeFileSync(file, code);
