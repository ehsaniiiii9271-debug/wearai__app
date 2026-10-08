import re

with open("app/src/main/java/com/example/ui/screens/PaywallScreen.kt", "r") as f:
    content = f.read()

target = """                            if (isSubscribed) {
                                Text(
                                    text = "Generate Premium Referral Codes",
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.Bold
                                )
                                Spacer(modifier = Modifier.height(8.dp))
                                Button(
                                    onClick = { viewModel.generateReferralCode() },
                                    enabled = generatedCodes.size < 50,
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text("Generate New Code")
                                }
                                Spacer(modifier = Modifier.height(4.dp))
                                Text(
                                    text = "Codes remaining: ${50 - generatedCodes.size}",
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = if (50 - generatedCodes.size > 0) MaterialTheme.colorScheme.primary else Color.Red
                                )
                                
                                if (generatedCodes.isNotEmpty()) {
                                    val latestCode = generatedCodes.first()
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Text(
                                        text = "Latest Code: ${latestCode.code} (${if (latestCode.isUsed) "Used" else "Available"})",
                                        fontWeight = FontWeight.Bold,
                                        color = if (latestCode.isUsed) Color.Red else Color.Green
                                    )
                                }
                            }"""

replacement = """                            if (isSubscribed) {
                                val instagramId by viewModel.instagramPageId.collectAsStateWithLifecycle(null)
                                var tempIgId by remember { mutableStateOf("") }
                                
                                if (instagramId.isNullOrBlank()) {
                                    Text("Enter Instagram Page ID to Enable Referral Codes", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall)
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        androidx.compose.material3.OutlinedTextField(
                                            value = tempIgId,
                                            onValueChange = { tempIgId = it },
                                            placeholder = { Text("Instagram ID") },
                                            singleLine = true,
                                            modifier = Modifier.weight(1f),
                                            colors = androidx.compose.material3.OutlinedTextFieldDefaults.colors(
                                                focusedBorderColor = MaterialTheme.colorScheme.primary,
                                                unfocusedBorderColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.3f)
                                            )
                                        )
                                        Button(
                                            onClick = { viewModel.saveInstagramPageId(tempIgId) },
                                            enabled = tempIgId.isNotBlank()
                                        ) {
                                            Text("Save")
                                        }
                                    }
                                } else {
                                    Text(
                                        text = "Generate Premium Referral Codes",
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = FontWeight.Bold
                                    )
                                    Spacer(modifier = Modifier.height(4.dp))
                                    Text("Instagram ID: $instagramId", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Button(
                                        onClick = { viewModel.generateReferralCode() },
                                        enabled = generatedCodes.size < 50,
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Text("Generate New Code")
                                    }
                                    Spacer(modifier = Modifier.height(4.dp))
                                    Text(
                                        text = "Codes remaining: ${50 - generatedCodes.size}",
                                        style = MaterialTheme.typography.bodyMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = if (50 - generatedCodes.size > 0) MaterialTheme.colorScheme.primary else Color.Red
                                    )
                                    
                                    if (generatedCodes.isNotEmpty()) {
                                        val latestCode = generatedCodes.first()
                                        Spacer(modifier = Modifier.height(8.dp))
                                        Text(
                                            text = "Latest Code: ${latestCode.code} (${if (latestCode.isUsed) "Used" else "Available"})",
                                            fontWeight = FontWeight.Bold,
                                            color = if (latestCode.isUsed) Color.Red else Color.Green
                                        )
                                    }
                                }
                            }"""

content = content.replace(target, replacement)

with open("app/src/main/java/com/example/ui/screens/PaywallScreen.kt", "w") as f:
    f.write(content)
