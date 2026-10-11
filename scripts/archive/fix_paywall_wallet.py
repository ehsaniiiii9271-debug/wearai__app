import re

with open('app/src/main/java/com/example/ui/screens/PaywallScreen.kt', 'r') as f:
    ps = f.read()

old_else = """                        val destinationWallet = "TFqwmFURTMW6ksMZ6z8cWrpUUE3JbHMV8e"
                        val clipboardManager = LocalClipboardManager.current
                        
                        

                        val isLoggedIn = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null
                        
                        if (isLoggedIn) {"""

new_else = """                        val destinationWallet = "TFqwmfURTMW6ksMZ6z8cWrpUUE3JbHMV8e"
                        val clipboardManager = LocalClipboardManager.current
                        
                        Card(
                            modifier = Modifier.fillMaxWidth().padding(vertical = 16.dp),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
                        ) {
                            Column(modifier = Modifier.padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                Text("Manual Crypto Payment", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                                Spacer(modifier = Modifier.height(8.dp))
                                Text("Please send the exact amount in USDT (TRC20) to this address:", textAlign = TextAlign.Center, style = MaterialTheme.typography.bodyMedium)
                                Spacer(modifier = Modifier.height(8.dp))
                                Text(destinationWallet, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary, textAlign = TextAlign.Center)
                                Spacer(modifier = Modifier.height(8.dp))
                                Button(onClick = {
                                    clipboardManager.setText(androidx.compose.ui.text.AnnotatedString(destinationWallet))
                                    android.widget.Toast.makeText(context, "Wallet address copied!", android.widget.Toast.LENGTH_SHORT).show()
                                }) {
                                    Text("Copy Address")
                                }
                            }
                        }

                        val isLoggedIn = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null
                        
                        if (isLoggedIn) {"""

ps = ps.replace(old_else, new_else)

with open('app/src/main/java/com/example/ui/screens/PaywallScreen.kt', 'w') as f:
    f.write(ps)

