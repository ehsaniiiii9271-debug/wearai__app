package com.aistudio.fitmirror.qwertx.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.ui.text.input.VisualTransformation

import androidx.compose.material3.*
import androidx.compose.material3.TabRowDefaults.tabIndicatorOffset

import androidx.compose.ui.platform.LocalContext
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.auth.GoogleAuthProvider
import java.util.UUID

import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.aistudio.fitmirror.qwertx.ui.components.FashionGradientButton
import com.aistudio.fitmirror.qwertx.data.AuthRepository
import com.aistudio.fitmirror.qwertx.data.DeepLinkRedeemHelper
import com.aistudio.fitmirror.qwertx.data.api.BuyerRegistrationRequest
import com.aistudio.fitmirror.qwertx.data.api.RetrofitClient
import android.util.Log
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EmailLoginScreen(
    viewModel: TryOnViewModel = viewModel(),
    onLoginSuccess: () -> Unit,
    onBack: () -> Unit
) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var fullName by remember { mutableStateOf("") }
    var isLoading by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var animateIn by remember { mutableStateOf(false) }
    var passwordVisible by remember { mutableStateOf(false) }
    var isLoginMode by remember { mutableStateOf(true) }

    val scope = rememberCoroutineScope()
    val authRepository = remember { AuthRepository() }
    val context = LocalContext.current
    val pendingBuyerToken = remember { DeepLinkRedeemHelper.readPendingCode(context).token }
    var pendingSellerName by remember { mutableStateOf("the store") }
    var allowSellerEmails by remember { mutableStateOf(false) }
    var bodyHeight by remember { mutableStateOf("") }
    var bodyChest by remember { mutableStateOf("") }
    var bodyWaist by remember { mutableStateOf("") }
    var bodyHip by remember { mutableStateOf("") }
    var showActivationDialog by remember { mutableStateOf(false) }
    var activationSellerName by remember { mutableStateOf("WearAI") }

    LaunchedEffect(pendingBuyerToken) {
        if (!pendingBuyerToken.isNullOrBlank()) {
            try {
                val response = RetrofitClient.paymentApi.getBuyerPending(pendingBuyerToken)
                if (response.isSuccessful && response.body()?.sellerName != null) {
                    isLoginMode = false
                    pendingSellerName = response.body()?.sellerName ?: "the store"
                } else {
                    DeepLinkRedeemHelper.consumePendingCode(context)
                    isLoginMode = true
                }
            } catch (error: Exception) {
                DeepLinkRedeemHelper.consumePendingCode(context)
                isLoginMode = true
            }
        }
    }

    LaunchedEffect(Unit) {
        animateIn = true
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background
    ) { padding ->
        AnimatedVisibility(
            visible = animateIn,
            enter = fadeIn(animationSpec = tween(600)) + slideInVertically(
                initialOffsetY = { 50 },
                animationSpec = tween(600)
            )
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .verticalScroll(rememberScrollState())
                    .padding(32.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center
            ) {
                Text(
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

                Spacer(modifier = Modifier.height(32.dp))

                TabRow(
                    selectedTabIndex = if (isLoginMode) 0 else 1,
                    containerColor = Color.Transparent,
                    contentColor = MaterialTheme.colorScheme.primary,
                    indicator = { tabPositions ->
                        TabRowDefaults.SecondaryIndicator(
                            modifier = Modifier.tabIndicatorOffset(tabPositions[if (isLoginMode) 0 else 1]),
                            color = MaterialTheme.colorScheme.primary
                        )
                    },
                    modifier = Modifier.fillMaxWidth().padding(bottom = 24.dp)
                ) {
                    Tab(
                        selected = isLoginMode,
                        onClick = { isLoginMode = true; errorMessage = null },
                        text = { Text("Log In", fontWeight = FontWeight.Bold, fontSize = 16.sp) }
                    )
                    Tab(
                        selected = !isLoginMode,
                        onClick = { isLoginMode = false; errorMessage = null },
                        text = { Text("Sign Up", fontWeight = FontWeight.Bold, fontSize = 16.sp) }
                    )
                }

                if (errorMessage != null) {
                    Text(
                        text = errorMessage!!,
                        color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodyMedium,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.padding(bottom = 16.dp)
                    )
                }

                if (!isLoginMode) {
                    OutlinedTextField(
                        value = fullName,
                        onValueChange = { fullName = it },
                        label = { Text("Full Name") },
                        leadingIcon = {
                            Icon(
                                imageVector = Icons.Default.Person,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary.copy(alpha = 0.6f)
                            )
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(16.dp)),
                        shape = RoundedCornerShape(16.dp),
                        singleLine = true,
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = MaterialTheme.colorScheme.secondary,
                            unfocusedBorderColor = MaterialTheme.colorScheme.outlineVariant
                        )
                    )
                    Spacer(modifier = Modifier.height(16.dp))
                }

                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it },
                    label = { Text("Email") },
                    leadingIcon = {
                        Icon(
                            imageVector = Icons.Default.Email,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary.copy(alpha = 0.6f)
                        )
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp)),
                    shape = RoundedCornerShape(16.dp),
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = MaterialTheme.colorScheme.secondary,
                        unfocusedBorderColor = MaterialTheme.colorScheme.outlineVariant
                    )
                )

                Spacer(modifier = Modifier.height(16.dp))

                OutlinedTextField(
                    value = password,
                    onValueChange = { password = it },
                    label = { Text("Password") },
                    leadingIcon = {
                        Icon(
                            imageVector = Icons.Default.Lock,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary.copy(alpha = 0.6f)
                        )
                    },
                    visualTransformation = if (passwordVisible) VisualTransformation.None else PasswordVisualTransformation(),
                    trailingIcon = {
                        val image = if (passwordVisible) Icons.Default.Visibility else Icons.Default.VisibilityOff
                        val description = if (passwordVisible) "Hide password" else "Show password"
                        IconButton(onClick = { passwordVisible = !passwordVisible }) {
                            Icon(imageVector = image, description)
                        }
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp)),
                    shape = RoundedCornerShape(16.dp),
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = MaterialTheme.colorScheme.secondary,
                        unfocusedBorderColor = MaterialTheme.colorScheme.outlineVariant
                    )
                )

                if (!isLoginMode && !pendingBuyerToken.isNullOrBlank()) {
                    Spacer(modifier = Modifier.height(16.dp))
                    Text(
                        "Body measurements (cm)",
                        modifier = Modifier.fillMaxWidth(),
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(bodyHeight, { bodyHeight = it }, label = { Text("Height") }, modifier = Modifier.weight(1f), singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
                        OutlinedTextField(bodyChest, { bodyChest = it }, label = { Text("Chest") }, modifier = Modifier.weight(1f), singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(bodyWaist, { bodyWaist = it }, label = { Text("Waist") }, modifier = Modifier.weight(1f), singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
                        OutlinedTextField(bodyHip, { bodyHip = it }, label = { Text("Hip") }, modifier = Modifier.weight(1f), singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = allowSellerEmails, onCheckedChange = { allowSellerEmails = it })
                        Text(
                            "Allow $pendingSellerName to email me when my size arrives",
                            modifier = Modifier.weight(1f),
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                }

                Spacer(modifier = Modifier.height(40.dp))

                if (isLoading) {
                    CircularProgressIndicator()
                } else {
                    FashionGradientButton(
                        text = if (isLoginMode) "LOG IN" else "SIGN UP",
                        onClick = {
                            if (email.isNotBlank() && password.isNotBlank() && (isLoginMode || fullName.isNotBlank())) {
                                isLoading = true
                                errorMessage = null
                                scope.launch {
                                    val result = if (isLoginMode) {
                                        authRepository.logInWithEmail(email.trim(), password)
                                    } else {
                                        authRepository.signUpWithEmail(email.trim(), password, fullName.trim())
                                    }
                                    isLoading = false
                                    val finalEmail = email.trim().lowercase()
                                    Log.d("DEBUG_SIGNUP", "Email: $finalEmail, Mode: ${if (isLoginMode) "Login" else "SignUp"}, Result: ${result.isSuccess}")

                                    if (result.isSuccess) {
                                        val pendingCode = DeepLinkRedeemHelper.readPendingCode(context)
                                        if (!pendingCode.token.isNullOrBlank()) {
                                            val measurements = mapOf(
                                                "height" to bodyHeight.toDoubleOrNull(),
                                                "chest" to bodyChest.toDoubleOrNull(),
                                                "waist" to bodyWaist.toDoubleOrNull(),
                                                "hip" to bodyHip.toDoubleOrNull()
                                            ).mapNotNull { (key, value) -> value?.let { key to it } }.toMap()
                                            val registration = try {
                                                isLoading = true
                                                RetrofitClient.paymentApi.registerBuyer(
                                                    BuyerRegistrationRequest(
                                                        email = finalEmail,
                                                        password = password,
                                                        token = pendingCode.token,
                                                        body_measurements = measurements,
                                                        consent_email = allowSellerEmails
                                                    )
                                                )
                                            } catch (error: Exception) {
                                                isLoading = false
                                                errorMessage = error.localizedMessage ?: "Could not finish buyer registration. Check your connection and retry."
                                                isLoginMode = true
                                                return@launch
                                            }
                                            isLoading = false
                                            if (!registration.isSuccessful || registration.body()?.success != true) {
                                                errorMessage = registration.errorBody()?.string()
                                                    ?: registration.body()?.error
                                                    ?: "Could not finish buyer registration. Sign in and retry this link."
                                                isLoginMode = true
                                                return@launch
                                            }
                                            activationSellerName = registration.body()?.sellerName ?: pendingSellerName
                                            DeepLinkRedeemHelper.consumePendingCode(context)
                                            showActivationDialog = true
                                        } else if (!pendingCode.code.isNullOrBlank()) {
                                            val userId = FirebaseAuth.getInstance().currentUser?.uid
                                            if (!userId.isNullOrBlank()) {
                                                viewModel.redeemReferralCode(pendingCode.code, userId)
                                                activationSellerName = pendingCode.sellerName ?: "WearAI"
                                                showActivationDialog = true
                                            }
                                            DeepLinkRedeemHelper.consumePendingCode(context)
                                        }
                                        onLoginSuccess()
                                    } else {
                                        errorMessage = result.exceptionOrNull()?.message ?: if (isLoginMode) "Failed to sign in. Check your credentials." else "Failed to sign up."
                                    }
                                }
                            }
                        },
                        enabled = email.isNotBlank() && password.isNotBlank() && (isLoginMode || fullName.isNotBlank()),
                        modifier = Modifier.fillMaxWidth()
                    )

                    Spacer(modifier = Modifier.height(16.dp))

                    TextButton(
                        onClick = {
                            isLoginMode = !isLoginMode
                            errorMessage = null
                        }
                    ) {
                        Text(
                            text = if (isLoginMode) "Don't have an account? Sign Up" else "Already have an account? Log In",
                            color = MaterialTheme.colorScheme.primary,
                            fontWeight = FontWeight.Bold
                        )
                    }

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
                                    val googleIdOption = GetGoogleIdOption.Builder()
                                        .setFilterByAuthorizedAccounts(false)
                                        .setServerClientId("455112170678-kpmadhfhppo2mohk4rl0osurfe9aev69.apps.googleusercontent.com")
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
                                        credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
                                    ) {
                                        val googleIdTokenCredential = GoogleIdTokenCredential.createFrom(credential.data)
                                        val idToken = googleIdTokenCredential.idToken
                                        val googleEmail = googleIdTokenCredential.id
                                        val currentEmail = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser?.email

                                        if (currentEmail != null && currentEmail.equals(googleEmail, ignoreCase = true)) {
                                            errorMessage = "You're already signed in as $googleEmail.\n\nTo act as a DIFFERENT user (for the redeem test), tap \"Use another account\" in the Google window and pick a different email.\n\n(Google shows all your accounts; the app can only stop signing in with the same one — which is what this does.)"
                                        } else {
                                            val firebaseCredential = GoogleAuthProvider.getCredential(idToken, null)
                                            val authResult = authRepository.signInWithGoogleCredential(firebaseCredential)
                                            if (authResult.isSuccess) {
                                                onLoginSuccess()
                                            } else {
                                                errorMessage = "Firebase Auth Failed. Check your Firebase Google Sign-In settings. \n${authResult.exceptionOrNull()?.message}"
                                            }
                                        }
                                    } else {
                                        errorMessage = "Unexpected credential type."
                                    }
                                } catch (e: GetCredentialException) {
                                    errorMessage = "Google Sign-In failed.\n\nYour app's REAL SHA-1 is:\n${getSigningSha1(context)}\n\nCopy the line above, add it in Firebase (Project settings → Add fingerprint → SHA-1), wait 2 minutes, then try again.\n\nRaw: ${e.message}"
                                } catch (e: Exception) {
                                    errorMessage = "Error: ${e.message}"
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

                    TextButton(onClick = onBack) {
                        Text("CANCEL", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
    }

    if (showActivationDialog) {
        AlertDialog(
            onDismissRequest = { showActivationDialog = false },
            title = { Text("Code activated") },
            text = { Text("Your code from $activationSellerName is active. Tap OK to continue.") },
            confirmButton = {
                TextButton(onClick = { showActivationDialog = false }) { Text("OK") }
            }
        )
    }
}

@Suppress("DEPRECATION")
private fun getSigningSha1(context: android.content.Context): String {
    return try {
        val pkg = context.packageName
        val sigs = if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) {
            context.packageManager
                .getPackageInfo(pkg, android.content.pm.PackageManager.GET_SIGNING_CERTIFICATES)
                .signingInfo?.apkContentsSigners
        } else {
            context.packageManager
                .getPackageInfo(pkg, android.content.pm.PackageManager.GET_SIGNATURES)
                .signatures
        }
        val bytes = sigs?.firstOrNull()?.toByteArray() ?: return "NO_SIGNATURE_FOUND"
        val digest = java.security.MessageDigest.getInstance("SHA1").digest(bytes)
        digest.joinToString(":") { String.format("%02X", it) }
    } catch (e: Exception) {
        "ERROR_READING_SHA: ${e.message}"
    }
}