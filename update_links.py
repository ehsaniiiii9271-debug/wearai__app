import re

with open('app/src/main/java/com/example/ui/screens/SellerDashboardScreen.kt', 'r') as f:
    content = f.read()

old_code = """                        val plans = listOf(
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
                        }"""

new_code = """                        data class PlanOption(val codes: String, val price: String, val url: String)
                        val plans = listOf(
                            PlanOption("50 Codes", "$20", "https://nowpayments.io/payment/?iid=6312113338&paymentId=5038770754"),
                            PlanOption("100 Codes", "$40", "https://nowpayments.io/payment/?iid=4370155363&paymentId=5161932296"),
                            PlanOption("200 Codes", "$70", "https://nowpayments.io/payment/?iid=4614813144&paymentId=4430298515"),
                            PlanOption("500 Codes", "$120", "https://nowpayments.io/payment/?iid=5034946489&paymentId=4660584300")
                        )
                        
                        plans.chunked(2).forEach { rowPlans ->
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                rowPlans.forEach { plan ->
                                    Card(
                                        modifier = Modifier.weight(1f),
                                        onClick = {
                                            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(plan.url))
                                            context.startActivity(intent)
                                        },
                                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)
                                    ) {
                                        Column(
                                            modifier = Modifier.padding(16.dp).fillMaxWidth(),
                                            horizontalAlignment = Alignment.CenterHorizontally
                                        ) {
                                            Text(plan.codes, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onPrimaryContainer)
                                            Text(plan.price, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onPrimaryContainer)
                                        }
                                    }
                                }
                            }
                            Spacer(modifier = Modifier.height(8.dp))
                        }"""

content = content.replace(old_code, new_code)

with open('app/src/main/java/com/example/ui/screens/SellerDashboardScreen.kt', 'w') as f:
    f.write(content)
