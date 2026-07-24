import re

with open('app/src/main/java/com/example/ui/screens/SellerDashboardScreen.kt', 'r') as f:
    content = f.read()

# Add Intent import if not there
if "android.content.Intent" not in content:
    content = content.replace("import android.content.Context", "import android.content.Context\nimport android.content.Intent\nimport android.net.Uri")

# Add loadSellerProfile call
if "viewModel.loadSellerProfile()" not in content:
    content = content.replace("viewModel.loadGeneratedReferralCodes()", "viewModel.loadGeneratedReferralCodes()\n        viewModel.loadSellerProfile()")
    
# Add sellerProfile state
if "val sellerProfile by viewModel.sellerProfile.collectAsState()" not in content:
    content = content.replace("val instagramPageId by viewModel.instagramPageId.collectAsState()", "val instagramPageId by viewModel.instagramPageId.collectAsState()\n    val sellerProfile by viewModel.sellerProfile.collectAsState()")

# Update UI to show balance and recharge
ui_code = """
                Column(modifier = Modifier.padding(16.dp)) {
                    val credits = sellerProfile?.credits ?: 0
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Available Credits: $credits", fontWeight = FontWeight.Bold, fontSize = 18.sp)
                    }
                    Spacer(modifier = Modifier.height(16.dp))
                    
                    if (credits > 0) {
                        Button(
                            onClick = { viewModel.generateReferralCode() },
                            modifier = Modifier.fillMaxWidth(),
                            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.secondary)
                        ) {
                            Text("GENERATE NEW ONE-TIME PASSWORD")
                        }
                    } else {
                        Card(
                            modifier = Modifier.fillMaxWidth(),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer)
                        ) {
                            Column(modifier = Modifier.padding(16.dp)) {
                                Text("No credits remaining.", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onErrorContainer)
                                Spacer(modifier = Modifier.height(8.dp))
                                Text("Recharge to continue generating referral codes.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onErrorContainer)
                            }
                        }
                        
                        Spacer(modifier = Modifier.height(16.dp))
                        Text("Select a Recharge Plan", fontWeight = FontWeight.Bold)
                        Spacer(modifier = Modifier.height(8.dp))
                        
                        val plans = listOf(
                            Pair("50 Codes", "$20"),
                            Pair("100 Codes", "$40"),
                            Pair("200 Codes", "$70"),
                            Pair("500 Codes", "$120")
                        )
                        
                        plans.chunked(2).forEach { rowPlans ->
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                rowPlans.forEach { plan ->
                                    Card(
                                        modifier = Modifier.weight(1f),
                                        onClick = {
                                            // Link to NOWPayments (dummy link as placeholder)
                                            val url = "https://nowpayments.io/" 
                                            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                                            context.startActivity(intent)
                                        },
                                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)
                                    ) {
                                        Column(
                                            modifier = Modifier.padding(16.dp).fillMaxWidth(),
                                            horizontalAlignment = Alignment.CenterHorizontally
                                        ) {
                                            Text(plan.first, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onPrimaryContainer)
                                            Text(plan.second, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onPrimaryContainer)
                                        }
                                    }
                                }
                            }
                            Spacer(modifier = Modifier.height(8.dp))
                        }
                    }

                    Spacer(modifier = Modifier.height(16.dp))
                    Text("Generated Codes (${referralCodes.size})", fontWeight = FontWeight.Bold)
                    Spacer(modifier = Modifier.height(8.dp))
"""

pattern = re.compile(r'                Column\(modifier = Modifier\.padding\(16\.dp\)\) \{\n                    Button\(\n                        onClick = \{ viewModel\.generateReferralCode\(\) \},\n                        modifier = Modifier\.fillMaxWidth\(\),\n                        colors = ButtonDefaults\.buttonColors\(containerColor = MaterialTheme\.colorScheme\.secondary\)\n                    \) \{\n                        Text\("GENERATE NEW ONE-TIME PASSWORD"\)\n                    \}\n                                        Spacer\(modifier = Modifier\.height\(16\.dp\)\)\n                    Text\("Generated Codes \(\$\{referralCodes\.size\}/50\)", fontWeight = FontWeight\.Bold\)\n                    Spacer\(modifier = Modifier\.height\(8\.dp\)\)')

content = pattern.sub(ui_code, content)

with open('app/src/main/java/com/example/ui/screens/SellerDashboardScreen.kt', 'w') as f:
    f.write(content)
