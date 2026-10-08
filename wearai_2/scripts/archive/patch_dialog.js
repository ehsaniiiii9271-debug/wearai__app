const fs = require('fs');
const file = '/app/applet/app/src/main/java/com/example/ui/screens/PaywallScreen.kt';
let code = fs.readFileSync(file, 'utf8');

const oldCode = `                        var showWalletDialog by remember { mutableStateOf(false) }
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
                        }`;

const newCode = `                        var showWalletDialog by remember { mutableStateOf(false) }
                        var txHash by remember { mutableStateOf("") }
                        val destinationWallet = "TDV1xY...YOUR_TRON_WALLET...XYZ"
                        val clipboardManager = LocalClipboardManager.current
                        
                        if (showWalletDialog) {
                            AlertDialog(
                                onDismissRequest = { showWalletDialog = false },
                                title = { Text("Manual Crypto Payment") },
                                text = {
                                    Column {
                                        Text("Please send the exact amount for the selected plan to the following TRC20 address:")
                                        Spacer(modifier = Modifier.height(8.dp))
                                        
                                        OutlinedTextField(
                                            value = destinationWallet,
                                            onValueChange = {},
                                            readOnly = true,
                                            label = { Text("Destination Address (TRC20)") },
                                            modifier = Modifier.fillMaxWidth(),
                                            trailingIcon = {
                                                IconButton(onClick = { 
                                                    clipboardManager.setText(AnnotatedString(destinationWallet))
                                                }) {
                                                    Icon(Icons.Default.ContentCopy, contentDescription = "Copy")
                                                }
                                            }
                                        )
                                        
                                        Spacer(modifier = Modifier.height(16.dp))
                                        Text("After sending, please paste your Transaction Hash (TXID) here for verification:")
                                        Spacer(modifier = Modifier.height(8.dp))
                                        
                                        OutlinedTextField(
                                            value = txHash,
                                            onValueChange = { txHash = it },
                                            placeholder = { Text("Transaction Hash (TXID)") },
                                            modifier = Modifier.fillMaxWidth()
                                        )
                                    }
                                },
                                confirmButton = {
                                    Button(
                                        onClick = {
                                            if (txHash.isNotBlank()) {
                                                viewModel.processWalletPayment(txHash, currentPlans[currentSelectedIndex].title)
                                                showWalletDialog = false
                                            }
                                        },
                                        enabled = txHash.isNotBlank()
                                    ) {
                                        Text("Submit Hash")
                                    }
                                },
                                dismissButton = {
                                    TextButton(onClick = { showWalletDialog = false }) {
                                        Text("Cancel")
                                    }
                                }
                            )
                        }`;

code = code.replace(oldCode, newCode);
fs.writeFileSync(file, code);
