package com.aistudio.fitmirror.qwertx.ui.screens

import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import android.util.Log
import android.widget.Toast
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.OpenInNew
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material.icons.filled.WbSunny
import androidx.compose.material.icons.outlined.History
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CenterAlignedTopAppBar
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.TabRowDefaults
import androidx.compose.material3.TabRowDefaults.tabIndicatorOffset
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.aistudio.fitmirror.qwertx.R
import com.aistudio.fitmirror.qwertx.data.AdminHelper
import com.aistudio.fitmirror.qwertx.data.AppConfig
import com.aistudio.fitmirror.qwertx.data.DeepLinkRedeemHelper
import com.aistudio.fitmirror.qwertx.data.SavedTryOn
import com.aistudio.fitmirror.qwertx.ui.PaymentFlowState
import com.aistudio.fitmirror.qwertx.ui.PaymentViewModel
import com.aistudio.fitmirror.qwertx.ui.components.FashionCard
import com.aistudio.fitmirror.qwertx.ui.components.FashionGradient
import com.aistudio.fitmirror.qwertx.ui.theme.ErrorRed
import com.aistudio.fitmirror.qwertx.ui.theme.FashionPurple
import com.aistudio.fitmirror.qwertx.ui.theme.InfoBlue
import com.aistudio.fitmirror.qwertx.ui.theme.SuccessGreen
import com.aistudio.fitmirror.qwertx.ui.theme.TextDisabled
import com.google.firebase.auth.FirebaseAuth

data class HomeBusinessPlan(
    val id: String,
    val title: String,
    val priceText: String,
    val captionText: String,
    val badgeText: String? = null,
    val priceAmount: String
)

val homeBusinessPlans = listOf(
    HomeBusinessPlan("pack_1", "Pack 1: 20 Codes", "$20", "", priceAmount = "20"),
    HomeBusinessPlan("pack_2", "Pack 2: 40 Codes", "$40", "", priceAmount = "40"),
    HomeBusinessPlan("pack_3", "Pack 3: 70 Codes", "$70", "", priceAmount = "70"),
    HomeBusinessPlan("pack_4", "Pack 4: 120 Codes", "$120", "", priceAmount = "120")
)

val homeBulkPlans = listOf(
    HomeBusinessPlan("bulk_300", "300 Codes", "$300", "", priceAmount = "300"),
    HomeBusinessPlan("bulk_500", "500 Codes", "$500", "", priceAmount = "500"),
    HomeBusinessPlan("bulk_700", "700 Codes", "$700", "", priceAmount = "700"),
    HomeBusinessPlan("bulk_1000", "1,000 Codes", "$1,000", "", priceAmount = "1000"),
    HomeBusinessPlan("bulk_1500", "1,500 Codes", "$1,500", "", priceAmount = "1500"),
    HomeBusinessPlan("bulk_3000", "3,000 Codes", "$3,000", "", priceAmount = "3000")
)

private fun homeFormatCoin(c: String): String = when (c.lowercase()) {
    "usdttrc20", "usdttrx", "trc20" -> "USDT (TRC20)"
    "usdterc20", "erc20" -> "USDT (ERC20)"
    "eth" -> "ETH"; "trx" -> "TRX"
    else -> c.uppercase()
}

private fun homeFormatAmount(v: Double): String =
    if (v == v.toLong().toDouble()) v.toLong().toString() else v.toString()

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    viewModel: TryOnViewModel,
    onNewTryOn: () -> Unit,
    onNavigateToSettings: () -> Unit,
    onNavigateToAITryOn: () -> Unit = {},
    onNavigateToPaywall: () -> Unit = {},
    onNavigateToSellerDashboard: () -> Unit = {},
    onNavigateToSignatureWall: () -> Unit = {},
    onNavigateToWall: () -> Unit = {},
    onNavigateToLogin: () -> Unit = {},
    paymentViewModel: PaymentViewModel = viewModel()
) {
    val context = LocalContext.current
    val auth = FirebaseAuth.getInstance()

    DisposableEffect(Unit) {
        val listener = FirebaseAuth.AuthStateListener { fbAuth ->
            val user = fbAuth.currentUser
            Log.d("ADMIN_CHECK", "==============================")
            Log.d("ADMIN_CHECK", "UID: ${user?.uid}")
            Log.d("ADMIN_CHECK", "Email: ${user?.email}")
            Log.d("ADMIN_CHECK", "IsAdmin: ${AdminHelper.isCurrentUserAdmin()}")
            Log.d("ADMIN_CHECK", "==============================")
        }
        auth.addAuthStateListener(listener)
        AdminHelper.logCurrentUser()
        onDispose { auth.removeAuthStateListener(listener) }
    }

    val clipboard = LocalClipboardManager.current
    val isLoadingPayment by paymentViewModel.isLoading.collectAsStateWithLifecycle()
    val flowState by paymentViewModel.flowState.collectAsStateWithLifecycle()
    val sellerPublicKey by paymentViewModel.sellerPublicKey.collectAsStateWithLifecycle()
    val scrollState = rememberScrollState()
    val savedTryOns by viewModel.savedTryOns.collectAsStateWithLifecycle()
    val darkThemeEnabled by viewModel.darkThemeEnabled.collectAsStateWithLifecycle()

    var selectedTabIndex by remember { mutableStateOf(0) }
    var selectedBusinessSubTabIndex by remember { mutableStateOf(0) }
    var selectedBusinessPlanIndex by remember { mutableStateOf(0) }
    var selectedBulkPlanIndex by remember { mutableStateOf(0) }
    var referralCode by remember { mutableStateOf("") }
    val referralMessage by viewModel.referralMessage.collectAsStateWithLifecycle(initialValue = null)
    var showManualGuide by remember { mutableStateOf(false) }
    var showFeedbackForm by remember { mutableStateOf(false) }
    var feedbackText by remember { mutableStateOf("") }

    val prefs = context.getSharedPreferences("app_prefs", Context.MODE_PRIVATE)
    val currentSellerUid = auth.currentUser?.uid ?: "guest"
    var isHowItWorksExpanded by remember(currentSellerUid) {
        mutableStateOf(prefs.getBoolean("business_info_expanded_$currentSellerUid", true))
    }
    var hasUsedReferralCode by remember { mutableStateOf(AdminHelper.canAccessFeatures(context)) }
    var showContent by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        showContent = true
        viewModel.clearPendingDeepLink()
        val pending = DeepLinkRedeemHelper.readPendingCode(context)
        if (!pending.code.isNullOrBlank()) {
            referralCode = pending.code
        }
        val pendingCode = prefs.getString("pending_referral_code", "")
        if (!pendingCode.isNullOrEmpty()) {
            referralCode = pendingCode
            val uid = FirebaseAuth.getInstance().currentUser?.uid
            viewModel.redeemReferralCode(pendingCode, uid)
            prefs.edit().remove("pending_referral_code").apply()
        }
    }

    LaunchedEffect(referralMessage) {
        val msg = referralMessage ?: return@LaunchedEffect
        if (msg.isBlank()) return@LaunchedEffect
        val isSuccess = msg.contains("success", ignoreCase = true) || msg.contains("applied", ignoreCase = true)
        if (isSuccess && !hasUsedReferralCode) {
            hasUsedReferralCode = true
            prefs.edit().putBoolean("has_used_referral_code", true).commit()
        }
    }

    LaunchedEffect(flowState) {
        if (flowState is PaymentFlowState.Success) {
            // ✅ بعد از خرید پکیج، حالت تست رایگان تمام می‌شود
            // تا "دریافت کد" در داشبورد فروشنده فعال شود.
            viewModel.endSellerFreeTest()
            viewModel.loadSellerProfile()
        }
        if (flowState !is PaymentFlowState.WaitingForPayment) showManualGuide = false
    }

    Scaffold(
        topBar = {
            CenterAlignedTopAppBar(
                title = {
                    Text(
                        text = stringResource(R.string.home_title).uppercase(),
                        style = MaterialTheme.typography.titleLarge.copy(
                            fontWeight = FontWeight.ExtraBold, letterSpacing = 2.sp,
                            color = MaterialTheme.colorScheme.onBackground
                        )
                    )
                },
                navigationIcon = {
                    IconButton(
                        onClick = { viewModel.setDarkTheme(!darkThemeEnabled) },
                        modifier = Modifier.padding(start = 8.dp).clip(RoundedCornerShape(12.dp))
                            .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f))
                    ) {
                        Icon(
                            imageVector = if (darkThemeEnabled) Icons.Default.WbSunny else Icons.Default.DarkMode,
                            contentDescription = "Toggle Dark Mode",
                            tint = MaterialTheme.colorScheme.primary
                        )
                    }
                },
                actions = {
                    IconButton(
                        onClick = onNavigateToSettings,
                        modifier = Modifier.padding(end = 8.dp).clip(RoundedCornerShape(12.dp))
                            .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f))
                    ) {
                        Icon(Icons.Default.Settings, contentDescription = stringResource(R.string.settings_title), tint = MaterialTheme.colorScheme.primary)
                    }
                },
                colors = TopAppBarDefaults.centerAlignedTopAppBarColors(containerColor = Color.Transparent)
            )
        }
    ) { padding ->
        AnimatedVisibility(
            visible = showContent,
            enter = fadeIn(animationSpec = tween(600)) + slideInVertically(initialOffsetY = { 50 }, animationSpec = tween(600))
        ) {
            Column(
                modifier = Modifier.fillMaxSize().verticalScroll(scrollState).padding(padding).padding(horizontal = 20.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Card(
                    modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                    colors = CardDefaults.cardColors(containerColor = InfoBlue.copy(alpha = 0.12f)),
                    border = androidx.compose.foundation.BorderStroke(1.dp, InfoBlue.copy(alpha = 0.35f)),
                    shape = RoundedCornerShape(16.dp)
                ) {
                    Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                        Text(
                            text = stringResource(R.string.home_beta_title),
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.ExtraBold,
                            color = InfoBlue
                        )
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = stringResource(R.string.home_beta_message),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                }
                Card(
                    modifier = Modifier.fillMaxWidth().padding(top = 10.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    shape = RoundedCornerShape(16.dp)
                ) {
                    Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                        TextButton(
                            onClick = { showFeedbackForm = !showFeedbackForm },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(
                                imageVector = if (showFeedbackForm) Icons.Default.ExpandLess else Icons.Default.ExpandMore,
                                contentDescription = null
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(stringResource(R.string.home_feedback_open), fontWeight = FontWeight.Bold)
                        }
                        AnimatedVisibility(visible = showFeedbackForm) {
                            Column {
                                OutlinedTextField(
                                    value = feedbackText,
                                    onValueChange = { feedbackText = it },
                                    modifier = Modifier.fillMaxWidth(),
                                    placeholder = { Text(stringResource(R.string.home_feedback_hint)) },
                                    minLines = 4,
                                    maxLines = 6,
                                    shape = RoundedCornerShape(12.dp)
                                )
                                Spacer(modifier = Modifier.height(10.dp))
                                Button(
                                    onClick = {
                                        val intent = Intent(Intent.ACTION_SENDTO).apply {
                                            data = Uri.parse("mailto:${AppConfig.FEEDBACK_EMAIL}")
                                            putExtra(Intent.EXTRA_SUBJECT, "WearAI Feedback")
                                            putExtra(Intent.EXTRA_TEXT, feedbackText.trim())
                                        }
                                        try {
                                            context.startActivity(intent)
                                        } catch (e: Exception) {
                                            Toast.makeText(context, "Email: ${AppConfig.FEEDBACK_EMAIL}", Toast.LENGTH_LONG).show()
                                        }
                                    },
                                    enabled = feedbackText.isNotBlank(),
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Icon(Icons.Default.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(stringResource(R.string.home_feedback_send))
                                }
                            }
                        }
                    }
                }
                FashionCard(modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp), borderColor = Color.White.copy(alpha = 0.15f)) {
                    Column {
                        TabRow(
                            selectedTabIndex = selectedTabIndex, containerColor = Color.Transparent,
                            contentColor = MaterialTheme.colorScheme.primary,
                            indicator = { tabPositions -> TabRowDefaults.SecondaryIndicator(Modifier.tabIndicatorOffset(tabPositions[selectedTabIndex]), color = MaterialTheme.colorScheme.primary) },
                            divider = {}
                        ) {
                            Tab(selected = selectedTabIndex == 0, onClick = { selectedTabIndex = 0 }, text = { Text(stringResource(R.string.paywall_tab_buyer), fontWeight = FontWeight.Bold) })
                            Tab(selected = selectedTabIndex == 1, onClick = { selectedTabIndex = 1 }, text = { Text(stringResource(R.string.paywall_tab_business), fontWeight = FontWeight.Bold) })
                        }
                        Spacer(modifier = Modifier.height(16.dp))
                        Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            if (selectedTabIndex == 0) {
                                Box(modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.3f)).padding(16.dp)) {
                                    Column {
                                        Text(text = "Get the referral code from your seller and enter it in this box.", style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Bold), color = MaterialTheme.colorScheme.onSurface)
                                        Spacer(modifier = Modifier.height(8.dp))
                                        Text(text = "After entering the referral code and logging in, for better app performance, please read the guide for each section.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f))
                                    }
                                }
                                Spacer(modifier = Modifier.height(16.dp))
                                if (!hasUsedReferralCode) {
                                    Box(modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f)).padding(16.dp)) {
                                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                            Text(text = "Have a referral code?", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
                                            Spacer(modifier = Modifier.height(8.dp))
                                            Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                OutlinedTextField(value = referralCode, onValueChange = { referralCode = it.uppercase() }, placeholder = { Text("Enter Code", fontSize = 12.sp) }, singleLine = true, modifier = Modifier.weight(1f).height(50.dp), textStyle = MaterialTheme.typography.bodySmall, shape = RoundedCornerShape(12.dp))
                                                Button(onClick = {
                                                    if (referralCode.isBlank()) return@Button
                                                    val uid = FirebaseAuth.getInstance().currentUser?.uid
                                                    viewModel.redeemReferralCode(referralCode, uid)
                                                    referralCode = ""
                                                }, enabled = referralCode.isNotBlank(), shape = RoundedCornerShape(12.dp), modifier = Modifier.height(50.dp), colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.surfaceVariant, contentColor = MaterialTheme.colorScheme.onSurfaceVariant)) { Text("Redeem", fontSize = 12.sp) }
                                            }
                                            if (referralMessage != null) {
                                                Text(text = referralMessage!!, color = if (referralMessage!!.contains("success", ignoreCase = true)) SuccessGreen else MaterialTheme.colorScheme.error, style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(top = 4.dp))
                                            }
                                        }
                                    }
                                } else {
                                    Box(modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(SuccessGreen.copy(alpha = 0.1f)).padding(16.dp)) {
                                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                            Text(text = "✅ Referral code applied! You can now use AI Try-On.", color = SuccessGreen, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
                                            Spacer(modifier = Modifier.height(8.dp))
                                            Button(onClick = onNavigateToAITryOn, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) { Text("Go to AI Try-On") }
                                        }
                                    }
                                }
                            } else {
                                Spacer(modifier = Modifier.height(4.dp))
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.35f))
                                        .padding(4.dp),
                                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .weight(1f)
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(
                                                if (selectedBusinessSubTabIndex == 0) MaterialTheme.colorScheme.primaryContainer
                                                else Color.Transparent
                                            )
                                            .clickable { selectedBusinessSubTabIndex = 0 }
                                            .padding(vertical = 10.dp),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = "Business",
                                            fontWeight = FontWeight.Bold,
                                            color = if (selectedBusinessSubTabIndex == 0) MaterialTheme.colorScheme.onPrimaryContainer
                                                    else MaterialTheme.colorScheme.onSurfaceVariant,
                                            fontSize = 13.sp
                                        )
                                    }
                                    Box(
                                        modifier = Modifier
                                            .weight(1f)
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(
                                                if (selectedBusinessSubTabIndex == 1) MaterialTheme.colorScheme.primaryContainer
                                                else Color.Transparent
                                            )
                                            .clickable { selectedBusinessSubTabIndex = 1 }
                                            .padding(vertical = 10.dp),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = "👑 VIP",
                                            fontWeight = FontWeight.Bold,
                                            color = if (selectedBusinessSubTabIndex == 1) MaterialTheme.colorScheme.onPrimaryContainer
                                                    else MaterialTheme.colorScheme.onSurfaceVariant,
                                            fontSize = 13.sp
                                        )
                                    }
                                }
                                Spacer(modifier = Modifier.height(12.dp))
                                HowItWorksAfterPaymentCard(
                                    expanded = isHowItWorksExpanded,
                                    onToggle = {
                                        isHowItWorksExpanded = !isHowItWorksExpanded
                                        prefs.edit().putBoolean("business_info_expanded_$currentSellerUid", isHowItWorksExpanded).apply()
                                    }
                                )
                                Spacer(modifier = Modifier.height(12.dp))
                                if (selectedBusinessSubTabIndex == 0) {
                                    homeBusinessPlans.forEachIndexed { index, plan ->
                                        HomePlanCard(title = plan.title, priceText = plan.priceText, captionText = plan.captionText, isSelected = selectedBusinessPlanIndex == index, hasBadge = plan.badgeText != null, badgeText = plan.badgeText ?: "", onClick = { selectedBusinessPlanIndex = index })
                                        Spacer(modifier = Modifier.height(12.dp))
                                    }
                                } else {
                                    homeBulkPlans.forEachIndexed { index, plan ->
                                        HomePlanCard(title = plan.title, priceText = plan.priceText, captionText = plan.captionText, isSelected = selectedBulkPlanIndex == index, hasBadge = plan.badgeText != null, badgeText = plan.badgeText ?: "", onClick = { selectedBulkPlanIndex = index })
                                        Spacer(modifier = Modifier.height(12.dp))
                                    }
                                }
                                Spacer(modifier = Modifier.height(8.dp))
                                when (val flow = flowState) {
                                    is PaymentFlowState.Creating -> {
                                        Box(Modifier.fillMaxWidth().padding(vertical = 12.dp), contentAlignment = Alignment.Center) {
                                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                                CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                                                Spacer(Modifier.height(8.dp))
                                                Text("Creating payment...")
                                            }
                                        }
                                    }
                                    is PaymentFlowState.WaitingForPayment -> {
                                        val coinLabel = homeFormatCoin(flow.payCurrency)
                                        val amountText = homeFormatAmount(flow.payAmount)
                                        val pulse = rememberInfiniteTransition(label = "pulse")
                                        val pulseAlpha by pulse.animateFloat(initialValue = 0.45f, targetValue = 1f, animationSpec = infiniteRepeatable(tween(850), RepeatMode.Reverse), label = "pulseAlpha")
                                        Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(20.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer)) {
                                            Column(Modifier.padding(18.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                                Text("⏳ Awaiting Payment", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
                                                Spacer(Modifier.height(10.dp))
                                                Text("Please send exactly $amountText $coinLabel to the address below:", textAlign = TextAlign.Center, style = MaterialTheme.typography.bodySmall)
                                                Spacer(Modifier.height(10.dp))
                                                Text(flow.payAddress, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surface, RoundedCornerShape(12.dp)).padding(10.dp))
                                                Spacer(Modifier.height(10.dp))
                                                Text("Exact amount: $amountText $coinLabel", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.ExtraBold, color = MaterialTheme.colorScheme.primary, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surface, RoundedCornerShape(12.dp)).padding(10.dp))
                                                Spacer(Modifier.height(12.dp))
                                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                    Button(onClick = { clipboard.setText(AnnotatedString(flow.payAddress)); Toast.makeText(context, "Address copied!", Toast.LENGTH_SHORT).show() }, modifier = Modifier.weight(1f)) { Icon(Icons.Default.ContentCopy, null, Modifier.size(15.dp)); Spacer(Modifier.width(4.dp)); Text("Copy Address", fontSize = 12.sp) }
                                                    OutlinedButton(onClick = { clipboard.setText(AnnotatedString(amountText)); Toast.makeText(context, "Amount copied! Paste it in your wallet.", Toast.LENGTH_LONG).show() }, modifier = Modifier.weight(1f)) { Icon(Icons.Default.ContentCopy, null, Modifier.size(15.dp)); Spacer(Modifier.width(4.dp)); Text("Copy Amount", fontSize = 12.sp) }
                                                }
                                                Spacer(Modifier.height(8.dp))
                                                OutlinedButton(onClick = {
                                                    val opened = WalletHelper.tryOpen(context, flow.payAddress)
                                                    clipboard.setText(AnnotatedString(flow.payAddress))
                                                    if (opened) Toast.makeText(context, "Wallet opened. Address copied — paste it in the USDT (TRC20) send screen.", Toast.LENGTH_LONG).show()
                                                    else { showManualGuide = true; Toast.makeText(context, "No wallet app detected — follow the steps below.", Toast.LENGTH_SHORT).show() }
                                                }, modifier = Modifier.fillMaxWidth()) { Icon(Icons.Default.OpenInNew, null, Modifier.size(15.dp)); Spacer(Modifier.width(6.dp)); Text("Open Wallet (${coinLabel.substringBefore(" ")})", fontSize = 12.sp) }
                                                Spacer(Modifier.height(10.dp))
                                                Text("⚠ In your wallet, select the USDT token on the TRON (TRC20) network. Do not change the amount, or the payment won't be confirmed.", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.error, textAlign = TextAlign.Center)
                                                Spacer(Modifier.height(12.dp))
                                                CircularProgressIndicator(color = MaterialTheme.colorScheme.primary, modifier = Modifier.size(22.dp).alpha(pulseAlpha), strokeWidth = 2.dp)
                                                Spacer(Modifier.height(6.dp))
                                                Text("Checking automatically every 5 seconds...", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                                Spacer(Modifier.height(6.dp))
                                                TextButton(onClick = { paymentViewModel.reset() }) { Text("Cancel") }
                                            }
                                        }
                                        AnimatedVisibility(visible = showManualGuide, enter = fadeIn(tween(300)) + slideInVertically(tween(300))) {
                                            Card(Modifier.fillMaxWidth().padding(top = 10.dp), shape = RoundedCornerShape(16.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f))) {
                                                Column(Modifier.padding(14.dp)) {
                                                    Text("📋 Open your wallet manually", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.ExtraBold)
                                                    Spacer(Modifier.height(6.dp))
                                                    Text("1) Open your wallet app.", style = MaterialTheme.typography.bodySmall)
                                                    Text("2) Select USDT on the TRON (TRC20) network.", style = MaterialTheme.typography.bodySmall)
                                                    Text("3) Paste the address (already copied) and the exact amount: $amountText $coinLabel.", style = MaterialTheme.typography.bodySmall)
                                                }
                                            }
                                        }
                                    }
                                    is PaymentFlowState.Success -> {
                                        Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(20.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer)) {
                                            Column(Modifier.padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                                Icon(Icons.Default.CheckCircle, null, tint = SuccessGreen, modifier = Modifier.size(56.dp))
                                                Spacer(Modifier.height(12.dp))
                                                Text("✅ Payment Confirmed!", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
                                                Spacer(Modifier.height(6.dp))
                                                Text("Credits added to your account.", textAlign = TextAlign.Center, style = MaterialTheme.typography.bodySmall)
                                                Spacer(Modifier.height(12.dp))
                                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                    OutlinedButton(onClick = onNavigateToSellerDashboard) { Text("Seller Dashboard") }
                                                    TextButton(onClick = { paymentViewModel.reset() }) { Text("OK") }
                                                }
                                            }
                                        }
                                    }
                                    is PaymentFlowState.Error -> {
                                        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                                            Text(flow.message, color = MaterialTheme.colorScheme.error, textAlign = TextAlign.Center, style = MaterialTheme.typography.bodySmall)
                                            Spacer(Modifier.height(8.dp))
                                            Button(onClick = { paymentViewModel.reset() }) { Text("Try Again") }
                                        }
                                    }
                                    else -> {
                                        val uid = FirebaseAuth.getInstance().currentUser?.uid ?: ""
                                        val isAdmin = AdminHelper.isCurrentUserAdmin()
                                        val selectedPlan = if (selectedTabIndex == 1 && selectedBusinessSubTabIndex == 0) {
                                            homeBusinessPlans[selectedBusinessPlanIndex]
                                        } else {
                                            homeBulkPlans[selectedBulkPlanIndex]
                                        }
                                        val expectedCredits = AdminHelper.getExpectedCreditsForPack(selectedPlan.id)

                                        if (isAdmin) {
                                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                                Card(
                                                    Modifier.fillMaxWidth(),
                                                    colors = CardDefaults.cardColors(containerColor = InfoBlue.copy(alpha = 0.15f)),
                                                    shape = RoundedCornerShape(12.dp)
                                                ) {
                                                    Column(Modifier.padding(12.dp)) {
                                                        Text("👑 Admin Preview - Test without payment", fontWeight = FontWeight.Bold, color = InfoBlue)
                                                        Text("Pack: ${selectedPlan.title}", style = MaterialTheme.typography.bodySmall)
                                                        Text("Reality: gives you $expectedCredits codes", fontWeight = FontWeight.ExtraBold, color = SuccessGreen, fontSize = 15.sp)
                                                        Text("Tap below to add $expectedCredits credits to your dashboard", style = MaterialTheme.typography.labelSmall)
                                                    }
                                                }
                                                Button(
                                                    onClick = {
                                                        if (FirebaseAuth.getInstance().currentUser?.isAnonymous != false) {
                                                            viewModel.prepareAdminAddCreditsAfterLogin(selectedPlan.id)
                                                            onNavigateToLogin()
                                                            return@Button
                                                        }
                                                        viewModel.adminAddCreditsForTesting(selectedPlan.id) { success ->
                                                            if (success) {
                                                                Toast.makeText(context, "$expectedCredits credits added - go to dashboard", Toast.LENGTH_LONG).show()
                                                                onNavigateToSellerDashboard()
                                                            } else {
                                                                Toast.makeText(context, "Could not add credits. Please try again.", Toast.LENGTH_LONG).show()
                                                            }
                                                        }
                                                    },
                                                    modifier = Modifier.fillMaxWidth().height(56.dp),
                                                    colors = ButtonDefaults.buttonColors(containerColor = InfoBlue),
                                                    shape = RoundedCornerShape(28.dp)
                                                ) {
                                                    Icon(Icons.Default.Storefront, contentDescription = null)
                                                    Spacer(modifier = Modifier.width(8.dp))
                                                    Text("Get $expectedCredits codes (no payment)", fontWeight = FontWeight.ExtraBold)
                                                }
                                            }
                                        } else {
                                            Button(
                                                onClick = {
                                                    if (FirebaseAuth.getInstance().currentUser?.isAnonymous != false) {
                                                        viewModel.preparePackPurchaseAfterLogin(selectedPlan.id, selectedPlan.priceAmount)
                                                        onNavigateToLogin()
                                                        return@Button
                                                    }
                                                    paymentViewModel.createPayment(context, selectedPlan.priceAmount, selectedPlan.id, uid)
                                                },
                                                enabled = !isLoadingPayment,
                                                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.secondary, contentColor = MaterialTheme.colorScheme.onSecondary),
                                                modifier = Modifier.fillMaxWidth().height(56.dp), shape = RoundedCornerShape(28.dp)
                                            ) {
                                                if (isLoadingPayment) { CircularProgressIndicator(color = MaterialTheme.colorScheme.onSecondary, modifier = Modifier.size(24.dp)) }
                                                else { Icon(Icons.Default.Storefront, contentDescription = null); Spacer(modifier = Modifier.width(8.dp)); Text(if (uid.isEmpty()) "Log in to buy" else "BUY", fontWeight = FontWeight.ExtraBold, letterSpacing = 1.sp) }
                                            }
                                        }

                                    }
                                }
                            }
                        }
                        // Sellers only. The buyer tab is "enter your seller's code"
                        // and nothing else -- a test button there sidestepped it.
                        if (selectedTabIndex == 1) {
                        Spacer(modifier = Modifier.height(12.dp))
                        SellerFreeTrialCard(
                            remaining = viewModel.sellerFreeTestRemaining,
                            onStartBuyerTest = {
                                if (FirebaseAuth.getInstance().currentUser?.isAnonymous != false) {
                                    viewModel.prepareBusinessFreeTrialAfterLogin()
                                    onNavigateToLogin()
                                } else if (viewModel.sellerFreeTestRemaining > 0) {
                                    viewModel.startSellerFreeTest()
                                    onNavigateToAITryOn()
                                } else {
                                    Toast.makeText(context, context.getString(R.string.free_test_used_up), Toast.LENGTH_SHORT).show()
                                    onNavigateToPaywall()
                                }
                            },
                            onStartBusinessTest = {
                                if (FirebaseAuth.getInstance().currentUser?.isAnonymous != false) {
                                    viewModel.prepareBusinessFreeTrialAfterLogin()
                                    onNavigateToLogin()
                                } else {
                                    viewModel.startSellerFreeTest()
                                    onNavigateToSellerDashboard()
                                }
                            }
                        )
                        }
                        Spacer(modifier = Modifier.height(20.dp))
                    }
                }
                Spacer(modifier = Modifier.height(12.dp))
                Row(modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Outlined.History, contentDescription = null, tint = FashionPurple, modifier = Modifier.size(24.dp))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(text = stringResource(R.string.home_history).uppercase(), style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold, letterSpacing = 1.sp, color = MaterialTheme.colorScheme.onBackground))
                    }
                    if (savedTryOns.isNotEmpty()) {
                        Box(modifier = Modifier.clip(RoundedCornerShape(10.dp)).background(MaterialTheme.colorScheme.primaryContainer).padding(horizontal = 8.dp, vertical = 2.dp)) {
                            Text(text = "${savedTryOns.size} looks", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold))
                        }
                    }
                }
                Spacer(modifier = Modifier.height(12.dp))
                if (savedTryOns.isEmpty()) {
                    Box(modifier = Modifier.fillMaxWidth().padding(vertical = 40.dp), contentAlignment = Alignment.Center) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center, modifier = Modifier.padding(24.dp)) {
                            Box(modifier = Modifier.size(72.dp).clip(RoundedCornerShape(20.dp)).background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f)), contentAlignment = Alignment.Center) {
                                Icon(Icons.Outlined.History, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f), modifier = Modifier.size(36.dp))
                            }
                            Spacer(modifier = Modifier.height(16.dp))
                            Text(text = "No looks saved yet", style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold), color = MaterialTheme.colorScheme.onSurface)
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(text = "Create a new outfit and save it to build your exclusive luxury wardrobe log here.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
                        }
                    }
                } else {
                    val chunks = savedTryOns.chunked(2)
                    chunks.forEach { rowItems ->
                        Row(modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                            rowItems.forEach { item -> SavedTryOnCard(item = item, onShare = { viewModel.shareImage(context, item.base64Image) }, onDelete = { viewModel.deleteSavedTryOn(item) }, modifier = Modifier.weight(1f)) }
                            if (rowItems.size < 2) Spacer(modifier = Modifier.weight(1f))
                        }
                    }
                }
                Spacer(modifier = Modifier.height(60.dp))
            }
        }
    }
}

@Composable
private fun SellerFreeTrialCard(
    // Kept so the call site does not change. Previews no longer consume renders,
    // so there is no counter left to display.
    @Suppress("UNUSED_PARAMETER") remaining: Int,
    onStartBuyerTest: () -> Unit,
    onStartBusinessTest: () -> Unit
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = SuccessGreen.copy(alpha = 0.1f))
    ) {
        Column(modifier = Modifier.padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(text = "Preview mode: see the whole flow", fontWeight = FontWeight.ExtraBold, color = SuccessGreen)
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = "Walk through the buyer and seller experience exactly as it works. Images are generated only after you buy a package, so a preview costs you nothing.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center
            )
            Spacer(modifier = Modifier.height(12.dp))
            Button(
                onClick = onStartBuyerTest,
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.buttonColors(containerColor = SuccessGreen),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text("🧑 View Buyer Flow", fontWeight = FontWeight.Bold)
            }
            Spacer(modifier = Modifier.height(8.dp))
            OutlinedButton(
                onClick = onStartBusinessTest,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = SuccessGreen)
            ) {
                Icon(Icons.Default.Storefront, null, Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text("🏪 View Seller Dashboard", fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
fun HomePlanCard(title: String, priceText: String, captionText: String, isSelected: Boolean, hasBadge: Boolean, badgeText: String, onClick: () -> Unit) {
    val scale by animateFloatAsState(targetValue = if (isSelected) 1.02f else 1f, animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy), label = "PlanScale")
    Card(
        modifier = Modifier.fillMaxWidth().scale(scale).shadow(elevation = if (isSelected) 8.dp else 2.dp, shape = RoundedCornerShape(16.dp))
            .border(width = if (isSelected) 2.dp else 1.dp, brush = if (isSelected) FashionGradient else Brush.verticalGradient(listOf(TextDisabled.copy(alpha = 0.2f), TextDisabled.copy(alpha = 0.1f))), shape = RoundedCornerShape(16.dp))
            .clip(RoundedCornerShape(16.dp)).clickable(onClick = onClick),
        colors = CardDefaults.cardColors(containerColor = if (isSelected) MaterialTheme.colorScheme.surface else MaterialTheme.colorScheme.surface.copy(alpha = 0.5f))
    ) {
        Row(modifier = Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(modifier = Modifier.weight(1f)) {
                Text(title, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodyLarge)
                Text(priceText, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
                if (captionText.isNotBlank()) {
                    Text(captionText, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            RadioButton(selected = isSelected, onClick = onClick)
        }
    }
}

@Composable
private fun HowItWorksAfterPaymentCard(expanded: Boolean, onToggle: () -> Unit) {
    val gold = Color(0xFFFFC107)
    Card(
        modifier = Modifier.fillMaxWidth().border(1.dp, gold, RoundedCornerShape(16.dp)),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color(0xFF1E1E1E))
    ) {
        Column(Modifier.padding(16.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth().clickable(onClick = onToggle),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(Icons.Default.Info, contentDescription = null, tint = gold)
                Spacer(Modifier.width(10.dp))
                Text(
                    "What happens after you pay?",
                    modifier = Modifier.weight(1f),
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = gold
                )
                IconButton(onClick = onToggle) {
                    Icon(
                        if (expanded) Icons.Default.ExpandLess else Icons.Default.ExpandMore,
                        contentDescription = if (expanded) "Collapse details" else "Expand details",
                        tint = gold
                    )
                }
            }
            androidx.compose.animation.AnimatedVisibility(visible = expanded) {
                Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    Spacer(Modifier.height(2.dp))
                    BusinessHowItWorksStep(
                        icon = Icons.Default.Key,
                        title = "1. Get Your Seller Link & Codes",
                        description = "After payment, you get a unique public key (pk_live_...) and 500/1000/etc unique codes like WEAR-ABC123. You also get a smart download link: app.wearai.com/r?pk=YOUR_KEY"
                    )
                    BusinessHowItWorksStep(
                        icon = Icons.Default.Link,
                        title = "2. Put Link on Your Website",
                        description = "Add this link to your website: 'Find My Size with WearAI'. When your buyer clicks it, they download the app and automatically go under YOUR customer subset. Their email and body measurements are saved under your brand."
                    )
                    BusinessHowItWorksStep(
                        icon = Icons.Default.Email,
                        title = "3. Smart Size-Match Email Marketing (NEW!)",
                        description = "Later, when you add a new garment, just take a photo with WearAI camera. App detects its size (e.g., Chest 96cm). We automatically find all your previous buyers whose body measurements match this garment and send them an email: 'New drop in your size is here!' - You get more sales without ads."
                    )
                    Text(
                        "Buyers must register with email to redeem code. Their data stays under your store. GDPR compliant with consent checkbox.",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color(0xFFFFE082)
                    )
                }
            }
        }
    }
}

@Composable
private fun BusinessHowItWorksStep(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    title: String,
    description: String
) {
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.Top) {
        Icon(icon, contentDescription = null, tint = Color(0xFFFFC107), modifier = Modifier.padding(top = 2.dp).size(20.dp))
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = Color.White)
            Text(description, style = MaterialTheme.typography.bodySmall, color = Color(0xFFE0E0E0))
        }
    }
}

@Composable
fun SavedTryOnCard(item: SavedTryOn, onShare: () -> Unit, onDelete: () -> Unit, modifier: Modifier = Modifier) {
    val bitmap = remember(item.base64Image) {
        try {
            val decodedBytes = Base64.decode(item.base64Image, Base64.DEFAULT)
            BitmapFactory.decodeByteArray(decodedBytes, 0, decodedBytes.size)
        } catch (e: Exception) { null }
    }
    var isPressed by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(targetValue = if (isPressed) 0.97f else 1f, animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy), label = "CardPress")
    Card(
        modifier = modifier.fillMaxWidth().aspectRatio(0.72f).scale(scale).shadow(elevation = 6.dp, shape = RoundedCornerShape(20.dp)).clip(RoundedCornerShape(20.dp)).clickable { isPressed = !isPressed },
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            if (bitmap != null) {
                Image(bitmap = bitmap.asImageBitmap(), contentDescription = "Saved look", modifier = Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
            } else {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(modifier = Modifier.size(24.dp)) }
            }
            Box(modifier = Modifier.fillMaxWidth().align(Alignment.BottomCenter).background(Brush.verticalGradient(colors = listOf(Color.Transparent, Color.Black.copy(alpha = 0.8f)))).padding(8.dp)) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = onShare, modifier = Modifier.size(36.dp).clip(RoundedCornerShape(10.dp)).background(Color.White.copy(alpha = 0.2f))) { Icon(Icons.Default.Share, contentDescription = "Share look", tint = Color.White, modifier = Modifier.size(16.dp)) }
                    IconButton(onClick = onDelete, modifier = Modifier.size(36.dp).clip(RoundedCornerShape(10.dp)).background(Color.Black.copy(alpha = 0.4f))) { Icon(Icons.Default.Delete, contentDescription = "Delete look", tint = ErrorRed.copy(alpha = 0.8f), modifier = Modifier.size(16.dp)) }
                }
            }
        }
    }
}

object WalletHelper {
    private val KNOWN_WALLET_PACKAGES = listOf(
        "com.tronlinkpro", "com.tronlink.wallet", "com.wallet.crypto.trustapp", "vip.mytokenpocket", "im.token.app"
    )
    fun tryOpen(context: Context, address: String): Boolean {
        try { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("tron:$address"))); return true } catch (_: Exception) {}
        val pm = context.packageManager
        for (pkg in KNOWN_WALLET_PACKAGES) {
            val launch = pm.getLaunchIntentForPackage(pkg)
            if (launch != null) { try { context.startActivity(launch); return true } catch (_: Exception) {} }
        }
        return false
    }
}