const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/ui/screens/EmailLoginScreen.kt', 'utf8');

const googleButton = `
                    Spacer(modifier = Modifier.height(24.dp))
                    Text("OR", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Spacer(modifier = Modifier.height(24.dp))
                    OutlinedButton(
                        onClick = { 
                            errorMessage = "Google Sign-In requires Firebase project configuration. Real authentication requires google-services.json and SHA-1 fingerprint setup in the Google Cloud Console."
                        },
                        modifier = Modifier.fillMaxWidth().height(56.dp),
                        shape = RoundedCornerShape(16.dp),
                        colors = ButtonDefaults.outlinedButtonColors(
                            containerColor = MaterialTheme.colorScheme.surface
                        )
                    ) {
                        Text(
                            text = "Sign in with Google",
                            color = MaterialTheme.colorScheme.onSurface,
                            style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Bold)
                        )
                    }
                    
                    Spacer(modifier = Modifier.height(16.dp))
`;

code = code.replace(
    'TextButton(onClick = onBack) {',
    googleButton + '                    TextButton(onClick = onBack) {'
);

fs.writeFileSync('app/src/main/java/com/example/ui/screens/EmailLoginScreen.kt', code);
