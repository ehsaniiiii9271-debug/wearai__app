const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/ui/screens/PaywallScreen.kt', 'utf8');

// Replace the 'else' block
const regexElse = /else -> \{\s*val currentPlans = if \(selectedTabIndex == 0\) individualPlans else businessPlans\s*val currentSelectedIndex = if \(selectedTabIndex == 0\) selectedIndividualPlanIndex else selectedBusinessPlanIndex[\s\S]*?Text\("You must be logged in to confirm your payment\.", style = MaterialTheme\.typography\.labelSmall, color = MaterialTheme\.colorScheme\.error, textAlign = TextAlign\.Center\)\s*\}\s*\}\s*\}\s*\}/;

const replacementElse = `else -> {
                        val currentPlans = if (selectedTabIndex == 0) individualPlans else businessPlans
                        val currentSelectedIndex = if (selectedTabIndex == 0) selectedIndividualPlanIndex else selectedBusinessPlanIndex
                        
                        Card(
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
                        }
                    }`;

if (regexElse.test(code)) {
    code = code.replace(regexElse, replacementElse);
    console.log("Successfully replaced the 'else' block.");
} else {
    console.log("Failed to match the 'else' regex.");
}

// Add InvoiceCreated handler
const invoiceCreatedHandler = `
                    is PaymentUiState.InvoiceCreated -> {
                        val uriHandler = androidx.compose.ui.platform.LocalUriHandler.current
                        Card(
                            modifier = Modifier.fillMaxWidth(),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer)
                        ) {
                            Column(
                                modifier = Modifier.padding(24.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Icon(Icons.Default.ShoppingCart, contentDescription = "Invoice Ready", tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(64.dp))
                                Spacer(modifier = Modifier.height(16.dp))
                                Text("Your invoice is ready!", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                                Spacer(modifier = Modifier.height(8.dp))
                                Text("Click the button below to open NOWPayments in your browser and complete the transaction.", textAlign = TextAlign.Center)
                                Spacer(modifier = Modifier.height(24.dp))
                                FashionGradientButton(
                                    text = "PAY WITH NOWPAYMENTS",
                                    onClick = {
                                        uriHandler.openUri((state as PaymentUiState.InvoiceCreated).paymentUrl)
                                    },
                                    modifier = Modifier.fillMaxWidth()
                                )
                                Spacer(modifier = Modifier.height(16.dp))
                                TextButton(onClick = { viewModel.resetPaymentState() }) {
                                    Text("Cancel")
                                }
                            }
                        }
                    }
                    is PaymentUiState.PaymentSuccess -> {`;

code = code.replace('is PaymentUiState.PaymentSuccess -> {', invoiceCreatedHandler);

fs.writeFileSync('app/src/main/java/com/example/ui/screens/PaywallScreen.kt', code);
