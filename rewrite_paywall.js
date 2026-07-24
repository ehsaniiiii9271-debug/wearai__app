const fs = require('fs');
const file = 'app/src/main/java/com/example/ui/screens/PaywallScreen.kt';
let code = fs.readFileSync(file, 'utf8');

const regex = /when\s*\(val state = paymentUiState\)\s*\{[\s\S]*?\}\s*\}\s*\}\s*Spacer\(modifier = Modifier\.height\(16\.dp\)\)\s*TextButton\(/;

const replacement = `when (val state = paymentUiState) {
                    is PaymentUiState.CreatingInvoice -> {
                        CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                        Spacer(modifier = Modifier.height(8.dp))
                        Text("Submitting your payment claim...")
                    }
                    is PaymentUiState.PaymentSuccess -> {
                        Card(
                            modifier = Modifier.fillMaxWidth(),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer)
                        ) {
                            Column(
                                modifier = Modifier.padding(24.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Icon(Icons.Default.CheckCircle, contentDescription = "Success", tint = Color.Green, modifier = Modifier.size(64.dp))
                                Spacer(modifier = Modifier.height(16.dp))
                                Text("Payment Notified!", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                                Spacer(modifier = Modifier.height(8.dp))
                                Text("Thanks! Your payment is being reviewed and your subscription will be activated within a few hours.", textAlign = TextAlign.Center)
                                Spacer(modifier = Modifier.height(24.dp))
                                FashionGradientButton(
                                    text = "CONTINUE",
                                    onClick = onNavigateToLogin,
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                        }
                    }
                    is PaymentUiState.Error -> {
                        Text(
                            text = state.message,
                            color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.bodyMedium,
                            textAlign = TextAlign.Center
                        )
                        Spacer(modifier = Modifier.height(16.dp))
                        Button(onClick = { viewModel.resetPaymentState() }) {
                            Text("Try Again")
                        }
                    }
                    else -> {
                        val currentPlans = if (selectedTabIndex == 0) individualPlans else businessPlans
                        val currentSelectedIndex = if (selectedTabIndex == 0) selectedIndividualPlanIndex else selectedBusinessPlanIndex
                        val clipboardManager = LocalClipboardManager.current
                        var copied by remember { mutableStateOf(false) }

                        Card(
                            modifier = Modifier.fillMaxWidth(),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer)
                        ) {
                            Column(
                                modifier = Modifier.padding(16.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Text("Manual Crypto Payment", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold, color = MaterialTheme.colorScheme.onSecondaryContainer)
                                Spacer(modifier = Modifier.height(16.dp))
                                Text("Please send \${currentPlans[currentSelectedIndex].priceText} USDT (TRC20) to the address below:", textAlign = TextAlign.Center, color = MaterialTheme.colorScheme.onSecondaryContainer)
                                Spacer(modifier = Modifier.height(12.dp))
                                
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(MaterialTheme.colorScheme.background)
                                        .clickable {
                                            clipboardManager.setText(AnnotatedString("TFqwmfURTMW6ksMZ6z8cWrpUUE3JbHMV8e"))
                                            copied = true
                                        }
                                        .padding(16.dp),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                        Text(
                                            text = "TFqwmfURTMW6ksMZ6z8cWrpUUE3JbHMV8e",
                                            style = MaterialTheme.typography.bodyMedium,
                                            fontWeight = FontWeight.Bold,
                                            color = MaterialTheme.colorScheme.primary,
                                            textAlign = TextAlign.Center
                                        )
                                        if (copied) {
                                            Spacer(modifier = Modifier.height(4.dp))
                                            Text(
                                                text = "Copied!",
                                                color = Color.Green,
                                                style = MaterialTheme.typography.labelSmall,
                                                fontWeight = FontWeight.Bold
                                            )
                                        }
                                    }
                                }
                                
                                Spacer(modifier = Modifier.height(16.dp))
                                
                                val isLoggedIn = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null
                                
                                if (isLoggedIn) {
                                    FashionGradientButton(
                                        text = "I HAVE PAID",
                                        onClick = {
                                            viewModel.submitPaymentClaim(currentPlans[currentSelectedIndex].title, currentPlans[currentSelectedIndex].priceText)
                                        },
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Text("After paying, click the button above. Activation may take up to 24 hours.", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSecondaryContainer, textAlign = TextAlign.Center)
                                } else {
                                    FashionGradientButton(
                                        text = "LOG IN TO SUBSCRIBE",
                                        onClick = onNavigateToLogin,
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Text("You must be logged in to confirm your payment.", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.error, textAlign = TextAlign.Center)
                                }
                            }
                        }
                    }
                }
                Spacer(modifier = Modifier.height(16.dp))
                TextButton(`;

code = code.replace(regex, replacement);
fs.writeFileSync(file, code);
