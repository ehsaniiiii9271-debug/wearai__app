package com.aistudio.fitmirror.qwertx.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material3.*
import androidx.compose.material3.TabRowDefaults.tabIndicatorOffset
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.aistudio.fitmirror.qwertx.R
import com.aistudio.fitmirror.qwertx.ui.components.FashionCard
import com.aistudio.fitmirror.qwertx.ui.components.FashionGradient
import com.aistudio.fitmirror.qwertx.ui.components.FashionGradientButton
import com.aistudio.fitmirror.qwertx.ui.theme.FashionPurple
import com.aistudio.fitmirror.qwertx.ui.theme.FashionPink

data class SubPlan(
    val id: String,
    val title: String,
    val priceText: String,
    val captionText: String,
    val badgeText: String? = null,
    val originalPriceText: String? = null
)

val businessPlans = listOf(
    SubPlan("pack_1", "Pack 1: 50 Codes", "$20", "One-time purchase", originalPriceText = null),
    SubPlan("pack_2", "Pack 2: 100 Codes", "$40", "One-time purchase", originalPriceText = null),
    SubPlan("pack_3", "Pack 3: 200 Codes", "$70", "One-time purchase", originalPriceText = null),
    SubPlan("pack_4", "Pack 4: 500 Codes", "$120", "One-time purchase", originalPriceText = null)
)

@Composable
fun PaywallScreen(viewModel: TryOnViewModel, onClose: () -> Unit, onNavigateToLogin: () -> Unit = onClose, onNavigateToSellerDashboard: () -> Unit = onClose) {
    var selectedTabIndex by remember { mutableStateOf(0) }
    var selectedBusinessPlanIndex by remember { mutableStateOf(0) }
    
    val scrollState = rememberScrollState()
    val context = LocalContext.current

    val paymentUiState by viewModel.paymentUiState.collectAsStateWithLifecycle()

    var showContent by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        showContent = true
    }
    
    LaunchedEffect(paymentUiState) {
        if (paymentUiState is com.aistudio.fitmirror.qwertx.ui.screens.PaymentUiState.PaymentSuccess) {
            kotlinx.coroutines.delay(2500)
            onNavigateToSellerDashboard()
        }
    }

    // Handle Payment Success
    // Handle Payment Success in UI

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background
    ) { padding ->
        AnimatedVisibility(
            visible = showContent,
            enter = fadeIn(animationSpec = tween(600)) + slideInVertically(
                initialOffsetY = { 60 },
                animationSpec = tween(600)
            )
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .verticalScroll(scrollState)
                    .padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                // Header section
                Spacer(modifier = Modifier.height(16.dp))
                Box(
                    modifier = Modifier
                        .size(64.dp)
                        .clip(RoundedCornerShape(18.dp))
                        .background(Brush.horizontalGradient(listOf(FashionPurple.copy(alpha = 0.15f), FashionPink.copy(alpha = 0.15f)))),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Default.Star,
                        contentDescription = "Star icon",
                        tint = MaterialTheme.colorScheme.tertiary,
                        modifier = Modifier.size(32.dp)
                    )
                }
                Spacer(modifier = Modifier.height(16.dp))
                
                Text(
                    text = stringResource(R.string.paywall_header),
                    style = MaterialTheme.typography.titleSmall.copy(
                        fontWeight = FontWeight.ExtraBold,
                        letterSpacing = 2.sp,
                        color = MaterialTheme.colorScheme.primary
                    ),
                    textAlign = TextAlign.Center
                )
                
                Spacer(modifier = Modifier.height(8.dp))
                
                Text(
                    text = stringResource(R.string.paywall_headline),
                    style = MaterialTheme.typography.headlineMedium.copy(
                        fontWeight = FontWeight.ExtraBold,
                        lineHeight = 32.sp
                    ),
                    textAlign = TextAlign.Center,
                    color = MaterialTheme.colorScheme.onBackground
                )
                
                Spacer(modifier = Modifier.height(12.dp))
                
                Text(
                    text = stringResource(R.string.paywall_subheadline),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(horizontal = 16.dp)
                )

                Spacer(modifier = Modifier.height(24.dp))

                TabRow(
                    selectedTabIndex = selectedTabIndex,
                    containerColor = Color.Transparent,
                    contentColor = MaterialTheme.colorScheme.primary,
                    indicator = { tabPositions ->
                        TabRowDefaults.SecondaryIndicator(
                            Modifier.tabIndicatorOffset(tabPositions[selectedTabIndex]),
                            color = MaterialTheme.colorScheme.primary
                        )
                    }
                ) {
                    Tab(
                        selected = selectedTabIndex == 0,
                        onClick = { selectedTabIndex = 0 },
                        text = { Text(stringResource(R.string.paywall_tab_buyer)) }
                    )
                    Tab(
                        selected = selectedTabIndex == 1,
                        onClick = { selectedTabIndex = 1 },
                        text = { Text(stringResource(R.string.paywall_tab_business)) }
                    )
                }

                Spacer(modifier = Modifier.height(24.dp))

                // Premium Features list
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    val features = when (selectedTabIndex) {
                        0 -> listOf(
                            stringResource(R.string.paywall_feature_unlimited_previews),
                            stringResource(R.string.paywall_feature_ultra_high_res),
                            stringResource(R.string.paywall_feature_priority_queue),
                            stringResource(R.string.paywall_feature_save_unlimited)
                        )
                        1 -> listOf(
                            stringResource(R.string.paywall_feature_generate_codes),
                            stringResource(R.string.paywall_feature_bulk_apis),
                            stringResource(R.string.paywall_feature_account_manager),
                            stringResource(R.string.paywall_feature_custom_branding)
                        )
                        else -> emptyList()
                    }

                    features.forEach { feature ->
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(24.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Brush.horizontalGradient(listOf(FashionPurple.copy(alpha = 0.12f), FashionPink.copy(alpha = 0.12f)))),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.Check,
                                    contentDescription = "Check icon",
                                    tint = MaterialTheme.colorScheme.secondary,
                                    modifier = Modifier.size(14.dp)
                                )
                            }
                            Spacer(modifier = Modifier.width(12.dp))
                            Text(
                                text = feature,
                                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
                                color = MaterialTheme.colorScheme.onBackground
                            )
                        }
                    }
                }

                if (selectedTabIndex == 1) {
                    Spacer(modifier = Modifier.height(24.dp))

                    Text(
                        text = stringResource(R.string.paywall_business_photo_plans),
                        style = MaterialTheme.typography.titleMedium.copy(
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.primary,
                            letterSpacing = 1.sp
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 12.dp),
                        textAlign = TextAlign.Left
                    )

                    // Plan Tiers Selection
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        verticalArrangement = Arrangement.spacedBy(16.dp)
                    ) {
                        val currentPlans = businessPlans
                        val currentSelectedIndex = selectedBusinessPlanIndex

                        currentPlans.forEachIndexed { index, plan ->
                            PlanCard(
                                title = plan.title,
                                priceText = plan.priceText,
                                captionText = plan.captionText,
                                isSelected = currentSelectedIndex == index,
                                hasBadge = plan.badgeText != null,
                                badgeText = plan.badgeText ?: "",
                                originalPriceText = plan.originalPriceText,
                                onClick = {
                                    selectedBusinessPlanIndex = index
                                }
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(32.dp))

                    when (val state = paymentUiState) {
                        is PaymentUiState.CreatingInvoice -> {
                            CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                            Spacer(modifier = Modifier.height(8.dp))
                            Text("Submitting your payment claim...")
                        }
                        is PaymentUiState.CheckingPayment -> {
                            CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                            Spacer(modifier = Modifier.height(8.dp))
                            Text("Processing...")
                        }
                        is PaymentUiState.InvoiceCreated -> {
                            val uriHandler = androidx.compose.ui.platform.LocalUriHandler.current
                            Card(
                                modifier = Modifier.fillMaxWidth(),
                                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer)
                            ) {
                                Column(
                                    modifier = Modifier.padding(24.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally
                                ) {
                                    Icon(Icons.Default.CheckCircle, contentDescription = "Invoice Ready", tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(64.dp))
                                    Spacer(modifier = Modifier.height(16.dp))
                                    Text("Your invoice is ready!", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Text("Click the button below to open NOWPayments in your browser and complete the transaction.", textAlign = TextAlign.Center)
                                    Spacer(modifier = Modifier.height(24.dp))
                                    FashionGradientButton(
                                        text = "PAY WITH NOWPAYMENTS",
                                        onClick = {
                                            uriHandler.openUri((state as PaymentUiState.InvoiceCreated).paymentUrl)
                                        },
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    Spacer(modifier = Modifier.height(16.dp))
                                    TextButton(onClick = { viewModel.resetPaymentState() }) {
                                        Text("Cancel")
                                    }
                                }
                            }
                        }
                        is PaymentUiState.PaymentSuccess -> {
                            Card(
                                modifier = Modifier.fillMaxWidth(),
                                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer)
                            ) {
                                Column(
                                    modifier = Modifier.padding(24.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally
                                ) {
                                    Icon(Icons.Default.CheckCircle, contentDescription = "Success", tint = Color.Green, modifier = Modifier.size(64.dp))
                                    Spacer(modifier = Modifier.height(16.dp))
                                    Text("Success", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Text("Payment received! Activation within a few hours.", textAlign = TextAlign.Center)
                                    Spacer(modifier = Modifier.height(24.dp))
                                    FashionGradientButton(
                                        text = "GO TO SELLER DASHBOARD",
                                        onClick = onNavigateToSellerDashboard,
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    Spacer(modifier = Modifier.height(8.dp))
                                    TextButton(onClick = onClose) {
                                        Text("Close")
                                    }
                                }
                            }
                        }
                        is PaymentUiState.Error -> {
                            Text(
                                text = state.message,
                                color = MaterialTheme.colorScheme.error,
                                style = MaterialTheme.typography.bodyMedium,
                                textAlign = TextAlign.Center
                            )
                            Spacer(modifier = Modifier.height(16.dp))
                            Button(onClick = { viewModel.resetPaymentState() }) {
                                Text("Try Again")
                            }
                        }
                        else -> {
                            val currentPlans = businessPlans
                            val currentSelectedIndex = selectedBusinessPlanIndex
                            
                            var showWalletDialog by remember { mutableStateOf(false) }
                            var txHash by remember { mutableStateOf("") }
                            val destinationWallet = "TFqwmfURTMW6ksMZ6z8cWrpUUE3JbHMV8e"
                            val clipboardManager = LocalClipboardManager.current
                            
                            Card(
                                modifier = Modifier.fillMaxWidth().padding(vertical = 16.dp),
                                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
                            ) {
                                Column(modifier = Modifier.padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                    Text(stringResource(R.string.paywall_manual_crypto_title), fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Text(stringResource(R.string.paywall_manual_crypto_desc), textAlign = TextAlign.Center, style = MaterialTheme.typography.bodyMedium)
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Text(destinationWallet, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary, textAlign = TextAlign.Center)
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Button(onClick = {
                                        clipboardManager.setText(androidx.compose.ui.text.AnnotatedString(destinationWallet))
                                        android.widget.Toast.makeText(context, "Wallet address copied!", android.widget.Toast.LENGTH_SHORT).show()
                                    }) {
                                        Text(stringResource(R.string.paywall_copy_address))
                                    }
                                }
                            }

                            val isLoggedIn = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null
                            
                            if (isLoggedIn) {
                                FashionGradientButton(
                                    text = stringResource(R.string.paywall_buy_credits),
                                    onClick = {
                                        val planId = currentPlans[currentSelectedIndex].id
                                        val url = when (planId) {
                                            "pack_1" -> "https://nowpayments.io/payment/?iid=6312113338&paymentId=5038770754"
                                            "pack_2" -> "https://nowpayments.io/payment/?iid=4370155363&paymentId=5161932296"
                                            "pack_3" -> "https://nowpayments.io/payment/?iid=4614813144&paymentId=4430298515"
                                            "pack_4" -> "https://nowpayments.io/payment/?iid=5034946489&paymentId=4660584300"
                                            else -> "https://nowpayments.io/payment/?iid=6312113338&paymentId=5038770754"
                                        }
                                        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                                        context.startActivity(intent)
                                    },
                                    modifier = Modifier.fillMaxWidth()
                                )
                                Spacer(modifier = Modifier.height(8.dp))
                            } else {
                                FashionGradientButton(
                                    text = stringResource(R.string.paywall_login_to_buy),
                                    onClick = onNavigateToLogin,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                Spacer(modifier = Modifier.height(8.dp))
                                Text(stringResource(R.string.paywall_must_be_logged_in), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.error, textAlign = TextAlign.Center)
                            }
                        }
                    }
                }


                Spacer(modifier = Modifier.height(16.dp))
                
                // Referral Code Section
                var referralCode by remember { mutableStateOf("") }
                val referralMessage by viewModel.referralMessage.collectAsStateWithLifecycle(initialValue = null)
                val isSubscribed by viewModel.isSubscribed.collectAsStateWithLifecycle()
                val generatedCodes by viewModel.referralCodes.collectAsStateWithLifecycle()

                LaunchedEffect(selectedTabIndex, isSubscribed) {
                    if (selectedTabIndex == 1 && isSubscribed) {
                        viewModel.loadGeneratedReferralCodes()
                    }
                }
                
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f)),
                    shape = RoundedCornerShape(16.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        if (selectedTabIndex == 0) {
                            Text(
                                text = stringResource(R.string.paywall_have_referral_code),
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold
                            )
                            Spacer(modifier = Modifier.height(8.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                androidx.compose.material3.OutlinedTextField(
                                    value = referralCode,
                                    onValueChange = { referralCode = it.uppercase() },
                                    placeholder = { Text(stringResource(R.string.paywall_enter_code)) },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f),
                                    colors = androidx.compose.material3.OutlinedTextFieldDefaults.colors(
                                        focusedBorderColor = MaterialTheme.colorScheme.primary,
                                        unfocusedBorderColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.3f)
                                    )
                                )
                                Button(
                                    onClick = { 
                                        viewModel.redeemReferralCode(referralCode) 
                                    },
                                    enabled = referralCode.isNotBlank()
                                ) {
                                    Text(stringResource(R.string.paywall_redeem))
                                }
                            }
                        } else {
                            if (isSubscribed) {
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
                            } else {
                                Text(
                                    text = "Buy Credits in the Seller Dashboard to generate referral codes for your clients.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    textAlign = TextAlign.Center
                                )
                            }
                        }
                        
                        if (referralMessage != null) {
                            Spacer(modifier = Modifier.height(8.dp))
                            Text(
                                text = referralMessage!!,
                                color = if (referralMessage!!.contains("success", ignoreCase = true)) Color.Green else MaterialTheme.colorScheme.error,
                                style = MaterialTheme.typography.bodySmall,
                                textAlign = TextAlign.Center
                            )
                        }
                    }
                }
                
                Spacer(modifier = Modifier.height(16.dp))
                TextButton(
                    onClick = onClose,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = stringResource(R.string.paywall_not_now),
                        style = MaterialTheme.typography.labelMedium.copy(
                            fontWeight = FontWeight.Bold,
                            letterSpacing = 1.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    )
                }
                Spacer(modifier = Modifier.height(16.dp))
            }
        }
    }


}

@Composable
fun PlanCard(
    title: String,
    priceText: String,
    captionText: String,
    isSelected: Boolean,
    hasBadge: Boolean,
    badgeText: String,
    originalPriceText: String? = null,
    onClick: () -> Unit
) {
    val scale by animateFloatAsState(
        targetValue = if (isSelected) 1.02f else 1f,
        animationSpec = tween(150),
        label = "PlanScale"
    )

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .scale(scale)
            .shadow(
                elevation = if (isSelected) 10.dp else 2.dp,
                shape = RoundedCornerShape(20.dp)
            )
            .border(
                width = if (isSelected) 2.dp else 1.dp,
                brush = if (isSelected) {
                    FashionGradient
                } else {
                    Brush.verticalGradient(
                        listOf(
                            Color.LightGray.copy(alpha = 0.2f),
                            Color.LightGray.copy(alpha = 0.1f)
                        )
                    )
                },
                shape = RoundedCornerShape(20.dp)
            )
            .clip(RoundedCornerShape(20.dp))
            .clickable(onClick = onClick),
        colors = CardDefaults.cardColors(
            containerColor = if (isSelected) {
                MaterialTheme.colorScheme.surface
            } else {
                MaterialTheme.colorScheme.surface.copy(alpha = 0.5f)
            }
        )
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(20.dp)
        ) {
            Column {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = title,
                        style = MaterialTheme.typography.titleMedium.copy(
                            fontWeight = FontWeight.Bold,
                            color = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface
                        )
                    )
                    
                    RadioButton(
                        selected = isSelected,
                        onClick = onClick,
                        colors = RadioButtonDefaults.colors(
                            selectedColor = MaterialTheme.colorScheme.secondary
                        )
                    )
                }
                
                Spacer(modifier = Modifier.height(4.dp))
                
                                                Row(verticalAlignment = Alignment.CenterVertically) {

                
                                    Text(

                
                                        text = priceText,

                
                                        style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.ExtraBold),

                
                                        color = MaterialTheme.colorScheme.onSurface

                
                                    )

                
                                    if (originalPriceText != null) {

                
                                        Spacer(modifier = Modifier.width(8.dp))

                
                                        Text(

                
                                            text = originalPriceText,

                
                                            style = MaterialTheme.typography.titleMedium.copy(

                
                                                fontWeight = FontWeight.Bold,

                
                                                textDecoration = androidx.compose.ui.text.style.TextDecoration.LineThrough

                
                                            ),

                
                                            color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f)

                
                                        )

                
                                    }

                
                                }
                
                Spacer(modifier = Modifier.height(6.dp))Status:

                Text(
                    text = captionText,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            if (hasBadge) {
                Box(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .offset(x = (-32).dp, y = (-12).dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(Brush.horizontalGradient(listOf(Color(0xFFD97706), Color(0xFFFBBF24))))
                        .padding(horizontal = 8.dp, vertical = 4.dp)
                ) {
                    Text(
                        text = badgeText,
                        color = Color.White,
                        style = MaterialTheme.typography.labelSmall.copy(
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 9.sp
                        )
                    )
                }
            }
        }
    }
}
