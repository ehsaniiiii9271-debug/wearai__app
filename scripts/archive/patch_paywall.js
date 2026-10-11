const fs = require('fs');
const file = 'app/src/main/java/com/example/ui/screens/PaywallScreen.kt';
let code = fs.readFileSync(file, 'utf8');

const target = `                                Button(
                                    onClick = { viewModel.generateReferralCode() },
                                    enabled = generatedCodes.size < 50
                                ) {
                                    Text("Generate New Code (\${generatedCodes.size}/50)")
                                }`;

const replacement = `                                Button(
                                    onClick = { viewModel.generateReferralCode() },
                                    enabled = generatedCodes.size < 50,
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text("Generate New Code")
                                }
                                Spacer(modifier = Modifier.height(4.dp))
                                Text(
                                    text = "Codes remaining: \${50 - generatedCodes.size}",
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = if (50 - generatedCodes.size > 0) MaterialTheme.colorScheme.primary else Color.Red
                                )`;

if (code.includes(target)) {
    code = code.replace(target, replacement);
    fs.writeFileSync(file, code);
    console.log("Patched successfully");
} else {
    console.log("Target not found");
}
