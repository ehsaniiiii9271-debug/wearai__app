const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/ui/screens/PaywallScreen.kt', 'utf8');

code = code.replace(
    'var copied by remember { mutableStateOf(false) }',
    'var copied by remember { mutableStateOf(false) }\n    var txHash by remember { mutableStateOf("") }\n    var showError by remember { mutableStateOf(false) }'
);

const beforeButton = `                                val isLoggedIn = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null

                                if (isLoggedIn) {
                                    FashionGradientButton(
                                        text = "I HAVE PAID",
                                        onClick = {
                                            viewModel.submitPaymentClaim(currentPlans[currentSelectedIndex].title, currentPlans[currentSelectedIndex].priceText)
                                        },
                                        modifier = Modifier.fillMaxWidth()
                                    )`;

const afterButton = `                                val isLoggedIn = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null

                                if (isLoggedIn) {
                                    androidx.compose.material3.OutlinedTextField(
                                        value = txHash,
                                        onValueChange = { 
                                            txHash = it
                                            showError = false
                                        },
                                        label = { Text("Transaction Hash (TxID) / Sender Wallet") },
                                        placeholder = { Text("e.g. 0x123... or TFqwm...") },
                                        modifier = Modifier.fillMaxWidth(),
                                        isError = showError,
                                        singleLine = true,
                                        colors = androidx.compose.material3.OutlinedTextFieldDefaults.colors(
                                            focusedBorderColor = MaterialTheme.colorScheme.primary,
                                            unfocusedBorderColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.3f)
                                        )
                                    )
                                    if (showError) {
                                        Text(
                                            text = "Please enter your Transaction Hash or Wallet Address",
                                            color = MaterialTheme.colorScheme.error,
                                            style = MaterialTheme.typography.bodySmall,
                                            modifier = Modifier.align(Alignment.Start).padding(start = 16.dp, top = 4.dp)
                                        )
                                    }
                                    
                                    Spacer(modifier = Modifier.height(16.dp))
                                    
                                    FashionGradientButton(
                                        text = "I HAVE PAID",
                                        onClick = {
                                            if (txHash.trim().isEmpty()) {
                                                showError = true
                                            } else {
                                                viewModel.submitPaymentClaim(
                                                    currentPlans[currentSelectedIndex].title, 
                                                    currentPlans[currentSelectedIndex].priceText,
                                                    txHash.trim()
                                                )
                                            }
                                        },
                                        modifier = Modifier.fillMaxWidth()
                                    )`;

code = code.replace(beforeButton, afterButton);

fs.writeFileSync('app/src/main/java/com/example/ui/screens/PaywallScreen.kt', code);
