const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/ui/screens/EmailLoginScreen.kt', 'utf8');

const imports = `
import androidx.compose.ui.platform.LocalContext
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.auth.GoogleAuthProvider
import java.security.MessageDigest
import java.util.UUID
import android.util.Log
`;

if (!code.includes('import androidx.credentials.CredentialManager')) {
    code = code.replace('import androidx.compose.material3.*', 'import androidx.compose.material3.*\n' + imports);
}

const googleButton = `
                    Spacer(modifier = Modifier.height(24.dp))
                    Text("OR", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Spacer(modifier = Modifier.height(24.dp))
                    
                    val context = LocalContext.current
                    OutlinedButton(
                        onClick = { 
                            scope.launch {
                                isLoading = true
                                errorMessage = null
                                try {
                                    val credentialManager = CredentialManager.create(context)
                                    val hashedNonce = UUID.randomUUID().toString()
                                    // Use the client ID from google-services.json 
                                    // 334805793168-tq67njkra17icku3lbehfhfs0gglgqc6.apps.googleusercontent.com
                                    val googleIdOption = GetGoogleIdOption.Builder()
                                        .setFilterByAuthorizedAccounts(false)
                                        .setServerClientId("334805793168-tq67njkra17icku3lbehfhfs0gglgqc6.apps.googleusercontent.com")
                                        .setNonce(hashedNonce)
                                        .build()
                                        
                                    val request = GetCredentialRequest.Builder()
                                        .addCredentialOption(googleIdOption)
                                        .build()
                                        
                                    val result = credentialManager.getCredential(
                                        request = request,
                                        context = context
                                    )
                                    
                                    val credential = result.credential
                                    if (credential is androidx.credentials.CustomCredential &&
                                        credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                                        val googleIdTokenCredential = GoogleIdTokenCredential.createFrom(credential.data)
                                        val idToken = googleIdTokenCredential.idToken
                                        val firebaseCredential = GoogleAuthProvider.getCredential(idToken, null)
                                        
                                        val authResult = authRepository.signInWithGoogleCredential(firebaseCredential)
                                        if (authResult.isSuccess) {
                                            onLoginSuccess()
                                        } else {
                                            errorMessage = authResult.exceptionOrNull()?.message ?: "Firebase Auth Failed"
                                        }
                                    } else {
                                        errorMessage = "Unexpected credential type."
                                    }
                                } catch (e: GetCredentialException) {
                                    errorMessage = "Google Sign-In failed: \${e.message}"
                                } catch (e: Exception) {
                                    errorMessage = "Error: \${e.message}"
                                } finally {
                                    isLoading = false
                                }
                            }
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

const oldRegex = /Spacer\(modifier = Modifier\.height\(24\.dp\)\)[\s\S]*?Text\("OR", color = MaterialTheme\.colorScheme\.onSurfaceVariant\)[\s\S]*?Spacer\(modifier = Modifier\.height\(24\.dp\)\)[\s\S]*?OutlinedButton\([\s\S]*?Text\([\s\S]*?text = "Sign in with Google"[\s\S]*?\)[\s\S]*?\}[\s\S]*?Spacer\(modifier = Modifier\.height\(16\.dp\)\)/m;

if (oldRegex.test(code)) {
    code = code.replace(oldRegex, googleButton);
}

fs.writeFileSync('app/src/main/java/com/example/ui/screens/EmailLoginScreen.kt', code);
