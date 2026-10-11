const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/ui/screens/PaywallScreen.kt', 'utf8');

const referralUi = `                Spacer(modifier = Modifier.height(16.dp))
                
                // Referral Code Section
                var referralCode by remember { mutableStateOf("") }
                val referralMessage by viewModel.referralMessage.collectAsStateWithLifecycle(initialValue = null)
                
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f)),
                    shape = RoundedCornerShape(16.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text(
                            text = "Have a referral code?",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            androidx.compose.material3.OutlinedTextField(
                                value = referralCode,
                                onValueChange = { referralCode = it.uppercase() },
                                placeholder = { Text("Enter Code") },
                                singleLine = true,
                                modifier = Modifier.weight(1f),
                                colors = androidx.compose.material3.OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = MaterialTheme.colorScheme.primary,
                                    unfocusedBorderColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.3f)
                                )
                            )
                            Button(
                                onClick = { 
                                    viewModel.redeemReferralCode(referralCode) 
                                },
                                enabled = referralCode.isNotBlank()
                            ) {
                                Text("Redeem")
                            }
                        }
                        if (referralMessage != null) {
                            Spacer(modifier = Modifier.height(8.dp))
                            Text(
                                text = referralMessage!!,
                                color = if (referralMessage!!.contains("success", ignoreCase = true)) Color.Green else MaterialTheme.colorScheme.error,
                                style = MaterialTheme.typography.bodySmall,
                                textAlign = TextAlign.Center
                            )
                        }
                    }
                }
                
                Spacer(modifier = Modifier.height(16.dp))`;

code = code.replace(
    '                Spacer(modifier = Modifier.height(16.dp))\n                TextButton(\n                    onClick = onClose,',
    referralUi + '\n                TextButton(\n                    onClick = onClose,'
);

fs.writeFileSync('app/src/main/java/com/example/ui/screens/PaywallScreen.kt', code);
