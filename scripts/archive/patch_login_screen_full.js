const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/ui/screens/EmailLoginScreen.kt', 'utf8');

const newVars = `    var passwordVisible by remember { mutableStateOf(false) }
    var isLoginMode by remember { mutableStateOf(true) }`;

code = code.replace('    var passwordVisible by remember { mutableStateOf(false) }', newVars);

const headerOld = `                Text(
                    text = "LOGIN / SIGNUP",
                    style = MaterialTheme.typography.titleSmall.copy(
                        fontWeight = FontWeight.ExtraBold,
                        letterSpacing = 2.sp,
                        color = MaterialTheme.colorScheme.primary
                    ),
                    textAlign = TextAlign.Center
                )
                
                Spacer(modifier = Modifier.height(12.dp))
                
                Text(
                    text = "Unlock Your Style",
                    style = MaterialTheme.typography.headlineMedium.copy(
                        fontWeight = FontWeight.ExtraBold,
                        lineHeight = 32.sp
                    ),
                    textAlign = TextAlign.Center,
                    color = MaterialTheme.colorScheme.onBackground
                )
                
                Spacer(modifier = Modifier.height(8.dp))
                
                Text(
                    text = "Log in or sign up to access your free trial and explore limitless virtual style customization.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(horizontal = 16.dp)
                )
                Spacer(modifier = Modifier.height(40.dp))`;

const headerNew = `                TabRow(
                    selectedTabIndex = if (isLoginMode) 0 else 1,
                    containerColor = Color.Transparent,
                    contentColor = MaterialTheme.colorScheme.primary,
                    indicator = { tabPositions ->
                        TabRowDefaults.SecondaryIndicator(
                            Modifier.tabIndicatorOffset(tabPositions[if (isLoginMode) 0 else 1]),
                            color = MaterialTheme.colorScheme.primary
                        )
                    },
                    divider = { Divider(color = MaterialTheme.colorScheme.outlineVariant) }
                ) {
                    Tab(
                        selected = isLoginMode,
                        onClick = { 
                            isLoginMode = true 
                            errorMessage = null
                        },
                        text = { Text("Log In", fontWeight = FontWeight.Bold) }
                    )
                    Tab(
                        selected = !isLoginMode,
                        onClick = { 
                            isLoginMode = false 
                            errorMessage = null
                        },
                        text = { Text("Sign Up", fontWeight = FontWeight.Bold) }
                    )
                }
                
                Spacer(modifier = Modifier.height(24.dp))
                
                Text(
                    text = if (isLoginMode) "Welcome Back" else "Create Account",
                    style = MaterialTheme.typography.headlineMedium.copy(
                        fontWeight = FontWeight.ExtraBold,
                        lineHeight = 32.sp
                    ),
                    textAlign = TextAlign.Center,
                    color = MaterialTheme.colorScheme.onBackground
                )
                
                Spacer(modifier = Modifier.height(8.dp))
                
                Text(
                    text = if (isLoginMode) "Log in to access your style log." else "Sign up to explore limitless virtual style customization.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(horizontal = 16.dp)
                )
                Spacer(modifier = Modifier.height(32.dp))`;

code = code.replace(headerOld, headerNew);

const btnOld = `                    FashionGradientButton(
                        text = "CONTINUE",
                        onClick = {
                            if (email.isNotBlank() && password.isNotBlank()) {
                                isLoading = true
                                errorMessage = null
                                scope.launch {
                                    val result = authRepository.signInWithEmail(email.trim(), password)
                                    isLoading = false
                                    if (result.isSuccess) {
                                        onLoginSuccess()
                                    } else {
                                        errorMessage = result.exceptionOrNull()?.message ?: "Failed to sign in. Please check your credentials."
                                    }
                                }
                            }
                        },`;

const btnNew = `                    FashionGradientButton(
                        text = if (isLoginMode) "LOG IN" else "SIGN UP",
                        onClick = {
                            if (email.isNotBlank() && password.isNotBlank()) {
                                isLoading = true
                                errorMessage = null
                                scope.launch {
                                    val result = if (isLoginMode) {
                                        authRepository.logInWithEmail(email.trim(), password)
                                    } else {
                                        authRepository.signUpWithEmail(email.trim(), password)
                                    }
                                    isLoading = false
                                    if (result.isSuccess) {
                                        onLoginSuccess()
                                    } else {
                                        errorMessage = result.exceptionOrNull()?.message ?: if (isLoginMode) "Failed to sign in. Check your credentials." else "Failed to sign up."
                                    }
                                }
                            }
                        },`;

code = code.replace(btnOld, btnNew);

const googleFailMsg = 'errorMessage = "Google Sign-In failed: ${e.message}"';
const googleFailMsgNew = 'errorMessage = "Google Sign-In Error. Please ensure SHA-1 (E2:2A:57:A1:74:57:BB:34:38:54:57:5C:04:35:FB:3A:2A:15:C0:89) is added to your Firebase project settings!\\n${e.message}"';

code = code.replace(googleFailMsg, googleFailMsgNew);

const firebaseFailMsg = 'errorMessage = authResult.exceptionOrNull()?.message ?: "Firebase Auth Failed"';
const firebaseFailMsgNew = 'errorMessage = "Firebase Auth Failed. Check your Firebase Google Sign-In settings. \\n${authResult.exceptionOrNull()?.message}"';

code = code.replace(firebaseFailMsg, firebaseFailMsgNew);

const tabIndicatorImport = `import androidx.compose.material3.TabRowDefaults.tabIndicatorOffset\n`;
code = code.replace('import androidx.compose.material3.*', 'import androidx.compose.material3.*\n' + tabIndicatorImport);


fs.writeFileSync('app/src/main/java/com/example/ui/screens/EmailLoginScreen.kt', code);
