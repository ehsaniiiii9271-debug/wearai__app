const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/ui/screens/EmailLoginScreen.kt', 'utf8');

const additionalImports = `
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.foundation.Image
import androidx.compose.ui.res.painterResource
`;

code = code.replace('import androidx.compose.material.icons.filled.Lock', 'import androidx.compose.material.icons.filled.Lock' + additionalImports);

code = code.replace(
    'var animateIn by remember { mutableStateOf(false) }',
    'var animateIn by remember { mutableStateOf(false) }\n    var passwordVisible by remember { mutableStateOf(false) }'
);

code = code.replace(
    'visualTransformation = PasswordVisualTransformation(),',
    `visualTransformation = if (passwordVisible) VisualTransformation.None else PasswordVisualTransformation(),
                    trailingIcon = {
                        val image = if (passwordVisible)
                            Icons.Default.Visibility
                        else Icons.Default.VisibilityOff
                        val description = if (passwordVisible) "Hide password" else "Show password"

                        IconButton(onClick = {passwordVisible = !passwordVisible}){
                            Icon(imageVector  = image, description)
                        }
                    },`
);

const googleButton = `
                    Spacer(modifier = Modifier.height(24.dp))
                    Text("OR", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Spacer(modifier = Modifier.height(24.dp))
                    OutlinedButton(
                        onClick = { 
                            errorMessage = "Google Sign-In requires Firebase configuration. Please configure it in the Google Cloud Console and add the google-services.json to your project."
                        },
                        modifier = Modifier.fillMaxWidth().height(56.dp),
                        shape = RoundedCornerShape(16.dp),
                        colors = ButtonDefaults.outlinedButtonColors(
                            containerColor = MaterialTheme.colorScheme.surface
                        )
                    ) {
                        // Normally we would use a Google icon here. For now, just text.
                        Text(
                            text = "Sign in with Google",
                            color = MaterialTheme.colorScheme.onSurface,
                            style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Bold)
                        )
                    }
                    
                    Spacer(modifier = Modifier.height(16.dp))
`;

code = code.replace(
    'Spacer(modifier = Modifier.height(16.dp))\n                                        TextButton(onClick = onBack) {',
    googleButton + '                    TextButton(onClick = onBack) {'
);

fs.writeFileSync('app/src/main/java/com/example/ui/screens/EmailLoginScreen.kt', code);
