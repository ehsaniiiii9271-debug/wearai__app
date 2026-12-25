package com.aistudio.fitmirror.qwertx.ui.screens

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.*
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
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material3.*
import androidx.compose.material3.TabRowDefaults.tabIndicatorOffset
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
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
import com.aistudio.fitmirror.qwertx.ui.PaymentFlowState
import com.aistudio.fitmirror.qwertx.ui.PaymentViewModel
import com.aistudio.fitmirror.qwertx.ui.components.FashionGradient
import com.aistudio.fitmirror.qwertx.ui.components.FashionGradientButton
import com.aistudio.fitmirror.qwertx.ui.theme.FashionPink
import com.aistudio.fitmirror.qwertx.ui.theme.FashionPurple
import com.aistudio.fitmirror.qwertx.ui.theme.GoldGradient
import com.aistudio.fitmirror.qwertx.ui.theme.SuccessGreen
import com.aistudio.fitmirror.qwertx.ui.theme.TextDisabled
import com.google.firebase.auth.FirebaseAuth

private fun formatCoin(c: String): String = when (c.lowercase()) {
    "usdttrc20", "usdttrx", "trc20" -> "USDT (TRC20)"
    "usdterc20", "erc20" -> "USDT (ERC20)"
    "eth" -> "ETH"; "trx" -> "TRX"
    else -> c.uppercase()
}
private fun formatAmount(v: Double): String = if (v == v.toLong().toDouble()) v.toLong().toString() else v.toString()

data class SubPlan(val id: String, val titleRes: Int, val priceText: String, val captionRes: Int, val badgeText: String? = null, val originalPriceText: String? = null)

val businessPlans = listOf(
    SubPlan("pack_1", R.string.pack_1_title, "$20", 0),
    SubPlan("pack_2", R.string.pack_2_title, "$40", 0),
    SubPlan("pack_3", R.string.pack_3_title, "$70", 0),
    SubPlan("pack_4", R.string.pack_4_title, "$120", 0)
)

@Composable
fun PaywallScreen(
    viewModel: TryOnViewModel,
    onClose: () -> Unit,
    onNavigateToLogin: () -> Unit = onClose,
    onNavigateToSellerDashboard: () -> Unit = onClose,
    paymentViewModel: PaymentViewModel = viewModel()
) {
    var selectedTabIndex by remember { mutableStateOf(0) }
    var selectedBusinessPlanIndex by remember { mutableStateOf(0) }
    val scrollState = rememberScrollState()
    val context = LocalContext.current
    val clipboardManager = LocalClipboardManager.current
    val isLoadingPayment by paymentViewModel.isLoading.collectAsStateWithLifecycle()
    val flowState by paymentViewModel.flowState.collectAsStateWithLifecycle()
    var showManualGuide by remember { mutableStateOf(false) }

    var showContent by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { showContent = true }
    LaunchedEffect(flowState) {
        if (flowState is PaymentFlowState.Success) { viewModel.loadSellerProfile(); viewModel.loadUserProfile() }
        if (flowState !is PaymentFlowState.WaitingForPayment) showManualGuide = false
    }

    Scaffold(containerColor = MaterialTheme.colorScheme.background) { padding ->
        AnimatedVisibility(visible = showContent, enter = fadeIn(animationSpec = tween(600)) + slideInVertically(initialOffsetY = { 60 }, animationSpec = tween(600))) {
            Column(modifier = Modifier.fillMaxSize().padding(padding).verticalScroll(scrollState).padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Spacer(modifier = Modifier.height(16.dp))
                Box(modifier = Modifier.size(64.dp).clip(RoundedCornerShape(18.dp)).background(Brush.horizontalGradient(listOf(FashionPurple.copy(alpha = 0.15f), FashionPink.copy(alpha = 0.15f)))), contentAlignment = Alignment.Center) {
                    Icon(Icons.Default.Star, contentDescription = "Star icon", tint = MaterialTheme.colorScheme.tertiary, modifier = Modifier.size(32.dp))
                }
                Spacer(modifier = Modifier.height(16.dp))
                if (selectedTabIndex == 1) {
                    Text(text = stringResource(R.string.paywall_header), style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.ExtraBold, letterSpacing = 2.sp, color = MaterialTheme.colorScheme.primary), textAlign = TextAlign.Center)
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(text = stringResource(R.string.paywall_headline), style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.ExtraBold, lineHeight = 32.sp), textAlign = TextAlign.Center, color = MaterialTheme.colorScheme.onBackground)
                    Spacer(modifier = Modifier.height(12.dp))
                    Text(text = stringResource(R.string.paywall_subheadline), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center, modifier = Modifier.padding(horizontal = 16.dp))
                } else {
                    // After the 10 free try-ons nothing is offered for now -- no
                    // pack, no price. Just the message.
                    Text(text = stringResource(R.string.paywall_buyer_title), style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.ExtraBold, lineHeight = 32.sp), textAlign = TextAlign.Center, color = MaterialTheme.colorScheme.onBackground)
                    Spacer(modifier = Modifier.height(12.dp))
                    Text(text = stringResource(R.string.paywall_buyer_nothing), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center, modifier = Modifier.padding(horizontal = 16.dp))
                }
                Spacer(modifier = Modifier.height(24.dp))
                TabRow(selectedTabIndex = selectedTabIndex, containerColor = Color.Transparent, contentColor = MaterialTheme.colorScheme.primary, indicator = { tabPositions -> TabRowDefaults.SecondaryIndicator(Modifier.tabIndicatorOffset(tabPositions[selectedTabIndex]), color = MaterialTheme.colorScheme.primary) }) {
                    Tab(selected = selectedTabIndex == 0, onClick = { selectedTabIndex = 0 }, text = { Text(stringResource(R.string.paywall_tab_buyer)) })
                    Tab(selected = selectedTabIndex == 1, onClick = { selectedTabIndex = 1 }, text = { Text(stringResource(R.string.paywall_tab_business)) })
                }
                Spacer(modifier = Modifier.height(24.dp))
                if (selectedTabIndex == 1) {
                    Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                        listOf(R.string.paywall_feature_generate_codes, R.string.paywall_feature_bulk_apis, R.string.paywall_feature_account_manager, R.string.paywall_feature_custom_branding).forEach { featureRes ->
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                                Box(modifier = Modifier.size(24.dp).clip(RoundedCornerShape(12.dp)).background(Brush.horizontalGradient(listOf(FashionPurple.copy(alpha = 0.12f), FashionPink.copy(alpha = 0.12f)))), contentAlignment = Alignment.Center) { Icon(Icons.Outlined.Check, contentDescription = "Check icon", tint = MaterialTheme.colorScheme.secondary, modifier = Modifier.size(14.dp)) }
                                Spacer(modifier = Modifier.width(12.dp))
                                Text(text = stringResource(featureRes), style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium), color = MaterialTheme.colorScheme.onBackground)
                            }
                        }
                    }
                    Spacer(modifier = Modifier.height(24.dp))
                    Text(text = stringResource(R.string.paywall_business_photo_plans), style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary, letterSpacing = 1.sp), modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp), textAlign = TextAlign.Left)
                    Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                        businessPlans.forEachIndexed { index, plan ->
                            InternalPlanCard(titleRes = plan.titleRes, priceText = plan.priceText, captionRes = plan.captionRes, isSelected = selectedBusinessPlanIndex == index, hasBadge = plan.badgeText != null, badgeText = plan.badgeText ?: "", originalPriceText = plan.originalPriceText, onClick = { selectedBusinessPlanIndex = index })
                        }
                    }
                }
                Spacer(modifier = Modifier.height(32.dp))
                if (selectedTabIndex == 1) when (val flow = flowState) {
                    is PaymentFlowState.Creating -> {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) { CircularProgressIndicator(color = MaterialTheme.colorScheme.primary); Spacer(modifier = Modifier.height(8.dp)); Text(stringResource(R.string.creating_payment)) }
                        }
                        is PaymentFlowState.WaitingForPayment -> {
                            val coinLabel = formatCoin(flow.payCurrency)
                            val amountText = formatAmount(flow.payAmount)
                            val pulse = rememberInfiniteTransition(label = "pulse")
                            val pulseAlpha by pulse.animateFloat(initialValue = 0.45f, targetValue = 1f, animationSpec = infiniteRepeatable(tween(850), RepeatMode.Reverse), label = "pulseAlpha")
                            Card(modifier = Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer), shape = RoundedCornerShape(20.dp)) {
                                Column(modifier = Modifier.padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                    Text(stringResource(R.string.awaiting_payment), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                                    Spacer(modifier = Modifier.height(12.dp))
                                    Text(text = stringResource(R.string.send_exact_amount, amountText, coinLabel), textAlign = TextAlign.Center, style = MaterialTheme.typography.bodyMedium)
                                    Spacer(modifier = Modifier.height(12.dp))
                                    Text(text = flow.payAddress, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surface, RoundedCornerShape(12.dp)).padding(12.dp))
                                    Spacer(modifier = Modifier.height(12.dp))
                                    Text(text = stringResource(R.string.exact_amount, amountText, coinLabel), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold, color = MaterialTheme.colorScheme.primary, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surface, RoundedCornerShape(12.dp)).padding(12.dp))
                                    Spacer(modifier = Modifier.height(14.dp))
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Button(onClick = { clipboardManager.setText(AnnotatedString(flow.payAddress)); Toast.makeText(context, context.getString(R.string.address_copied), Toast.LENGTH_SHORT).show() }, modifier = Modifier.weight(1f)) { Icon(Icons.Default.ContentCopy, null, Modifier.size(16.dp)); Spacer(Modifier.width(4.dp)); Text(stringResource(R.string.copy_address_btn)) }
                                        OutlinedButton(onClick = { clipboardManager.setText(AnnotatedString(amountText)); Toast.makeText(context, context.getString(R.string.amount_copied), Toast.LENGTH_LONG).show() }, modifier = Modifier.weight(1f)) { Icon(Icons.Default.ContentCopy, null, Modifier.size(16.dp)); Spacer(Modifier.width(4.dp)); Text(stringResource(R.string.copy_amount_btn)) }
                                    }
                                    Spacer(modifier = Modifier.height(10.dp))
                                    OutlinedButton(onClick = {
                                        val opened = WalletHelper.tryOpen(context, flow.payAddress)
                                        clipboardManager.setText(AnnotatedString(flow.payAddress))
                                        if (opened) Toast.makeText(context, context.getString(R.string.wallet_opened_message), Toast.LENGTH_LONG).show()
                                        else { showManualGuide = true; Toast.makeText(context, context.getString(R.string.no_wallet_detected), Toast.LENGTH_SHORT).show() }
                                    }, modifier = Modifier.fillMaxWidth()) { Icon(Icons.Default.OpenInNew, null, Modifier.size(16.dp)); Spacer(Modifier.width(6.dp)); Text(stringResource(R.string.open_wallet, coinLabel.substringBefore(" "))) }
                                    Spacer(modifier = Modifier.height(12.dp))
                                    Text(text = stringResource(R.string.wallet_warning), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.error, textAlign = TextAlign.Center)
                                    Spacer(modifier = Modifier.height(16.dp))
                                    CircularProgressIndicator(color = MaterialTheme.colorScheme.primary, modifier = Modifier.size(24.dp).alpha(pulseAlpha), strokeWidth = 2.dp)
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Text(stringResource(R.string.checking_every_5_seconds), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Spacer(modifier = Modifier.height(8.dp))
                                    TextButton(onClick = { paymentViewModel.reset() }) { Text(stringResource(R.string.cancel)) }
                                }
                            }
                            AnimatedVisibility(visible = showManualGuide, enter = fadeIn(tween(300)) + slideInVertically(tween(300))) {
                                Card(Modifier.fillMaxWidth().padding(top = 10.dp), shape = RoundedCornerShape(16.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f))) {
                                    Column(Modifier.padding(14.dp)) {
                                        Text(stringResource(R.string.open_wallet_manually), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.ExtraBold)
                                        Spacer(Modifier.height(6.dp))
                                        Text(stringResource(R.string.step_1), style = MaterialTheme.typography.bodySmall)
                                        Text(stringResource(R.string.step_2), style = MaterialTheme.typography.bodySmall)
                                        Text(stringResource(R.string.step_3, amountText, coinLabel), style = MaterialTheme.typography.bodySmall)
                                    }
                                }
                            }
                        }
                        is PaymentFlowState.Success -> {
                        Card(modifier = Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer), shape = RoundedCornerShape(20.dp)) {
                            Column(modifier = Modifier.padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                Icon(Icons.Default.CheckCircle, contentDescription = "Success", tint = SuccessGreen, modifier = Modifier.size(64.dp))
                                Spacer(modifier = Modifier.height(16.dp))
                                Text(stringResource(R.string.payment_confirmed), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                                Spacer(modifier = Modifier.height(8.dp))
                                if (selectedTabIndex == 0) {
                                    if (!flow.code.isNullOrBlank()) {
                                        Text(stringResource(R.string.paywall_buyer_code_label), textAlign = TextAlign.Center)
                                        Spacer(modifier = Modifier.height(4.dp))
                                        Text(text = flow.code!!, style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.ExtraBold, letterSpacing = 2.sp), color = MaterialTheme.colorScheme.primary, textAlign = TextAlign.Center)
                                        Spacer(modifier = Modifier.height(8.dp))
                                    }
                                    Text(stringResource(R.string.paywall_buyer_added), textAlign = TextAlign.Center)
                                    Spacer(modifier = Modifier.height(24.dp))
                                    FashionGradientButton(text = stringResource(R.string.paywall_buyer_start), onClick = { paymentViewModel.reset(); onClose() }, modifier = Modifier.fillMaxWidth())
                                } else {
                                    Text(stringResource(R.string.credits_added), textAlign = TextAlign.Center)
                                    Spacer(modifier = Modifier.height(24.dp))
                                    FashionGradientButton(text = stringResource(R.string.go_to_seller_dashboard), onClick = onNavigateToSellerDashboard, modifier = Modifier.fillMaxWidth())
                                    Spacer(modifier = Modifier.height(8.dp))
                                    TextButton(onClick = { paymentViewModel.reset(); onClose() }) { Text(stringResource(R.string.close)) }
                                }
                            }
                        }
                    }
                    is PaymentFlowState.Error -> {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) { Text(text = flow.message, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.Center); Spacer(modifier = Modifier.height(16.dp)); Button(onClick = { paymentViewModel.reset() }) { Text(stringResource(R.string.try_again)) } }
                    }
                    else -> {
                        val isLoggedIn = FirebaseAuth.getInstance().currentUser?.isAnonymous == false
                        if (isLoggedIn) {
                            FashionGradientButton(text = stringResource(if (selectedTabIndex == 0) R.string.paywall_buyer_buy else R.string.paywall_buy_credits), loading = isLoadingPayment, onClick = {
                                val uid = FirebaseAuth.getInstance().currentUser?.uid ?: ""
                                if (selectedTabIndex == 0) {
                                    paymentViewModel.createPayment(context, "7", "buyer_code_7", uid)
                                } else {
                                    val plan = businessPlans[selectedBusinessPlanIndex]
                                    val amount = when (plan.id) { "pack_1" -> "20"; "pack_2" -> "40"; "pack_3" -> "70"; "pack_4" -> "120"; else -> "20" }
                                    paymentViewModel.createPayment(context, amount, plan.id, uid)
                                }
                            }, modifier = Modifier.fillMaxWidth())
                        } else {
                            FashionGradientButton(text = stringResource(R.string.paywall_login_to_buy), onClick = {
                                if (selectedTabIndex == 0) {
                                    viewModel.preparePackPurchaseAfterLogin("buyer_code_7", "7")
                                } else {
                                    val plan = businessPlans[selectedBusinessPlanIndex]
                                    val amount = when (plan.id) { "pack_1" -> "20"; "pack_2" -> "40"; "pack_3" -> "70"; "pack_4" -> "120"; else -> "20" }
                                    viewModel.preparePackPurchaseAfterLogin(plan.id, amount)
                                }
                                onNavigateToLogin()
                            }, modifier = Modifier.fillMaxWidth())
                            Spacer(modifier = Modifier.height(8.dp))
                            Text(stringResource(R.string.paywall_must_be_logged_in), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.error, textAlign = TextAlign.Center)
                        }
                    }
                }
                Spacer(modifier = Modifier.height(16.dp))
                val prefs = context.getSharedPreferences("app_prefs", Context.MODE_PRIVATE)
                val pendingCode = remember { prefs.getString("pending_referral_code", "") ?: "" }
                var referralCode by remember { mutableStateOf(pendingCode) }
                val referralMessage by viewModel.referralMessage.collectAsStateWithLifecycle(initialValue = null)

                LaunchedEffect(pendingCode) {
                    if (pendingCode.isNotEmpty()) {
                        val uid = FirebaseAuth.getInstance().currentUser?.uid
                        viewModel.redeemReferralCode(pendingCode, uid)
                        prefs.edit().remove("pending_referral_code").apply()
                    }
                }
                Card(modifier = Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f)), shape = RoundedCornerShape(16.dp)) {
                    Column(modifier = Modifier.padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        if (selectedTabIndex == 0) {
                            Text(text = stringResource(R.string.paywall_have_referral_code), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                            Spacer(modifier = Modifier.height(8.dp))
                            Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(value = referralCode, onValueChange = { referralCode = it.uppercase() }, placeholder = { Text(stringResource(R.string.paywall_enter_code)) }, singleLine = true, modifier = Modifier.weight(1f), colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = MaterialTheme.colorScheme.primary, unfocusedBorderColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.3f)))
                                Button(onClick = { viewModel.redeemReferralCode(referralCode) }, enabled = referralCode.isNotBlank()) { Text(stringResource(R.string.paywall_redeem)) }
                            }
                        }
                        if (referralMessage != null) {
                            Spacer(modifier = Modifier.height(8.dp))
                            Text(text = referralMessage!!, color = if (referralMessage!!.contains("success", ignoreCase = true)) SuccessGreen else MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall, textAlign = TextAlign.Center)
                        }
                    }
                }
                Spacer(modifier = Modifier.height(16.dp))
                TextButton(onClick = onClose, modifier = Modifier.fillMaxWidth()) { Text(text = stringResource(R.string.paywall_not_now), style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold, letterSpacing = 1.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)) }
                Spacer(modifier = Modifier.height(16.dp))
            }
        }
    }
}

@Composable
fun InternalPlanCard(titleRes: Int, priceText: String, captionRes: Int, isSelected: Boolean, hasBadge: Boolean, badgeText: String, originalPriceText: String? = null, onClick: () -> Unit) {
    val scale by animateFloatAsState(targetValue = if (isSelected) 1.02f else 1f, animationSpec = tween(150), label = "PlanScale")
    Card(
        modifier = Modifier.fillMaxWidth().scale(scale).shadow(elevation = if (isSelected) 10.dp else 2.dp, shape = RoundedCornerShape(20.dp))
            .border(width = if (isSelected) 2.dp else 1.dp, brush = if (isSelected) FashionGradient else Brush.verticalGradient(listOf(TextDisabled.copy(alpha = 0.2f), TextDisabled.copy(alpha = 0.1f))), shape = RoundedCornerShape(20.dp))
            .clip(RoundedCornerShape(20.dp)).clickable(onClick = onClick),
        colors = CardDefaults.cardColors(containerColor = if (isSelected) MaterialTheme.colorScheme.surface else MaterialTheme.colorScheme.surface.copy(alpha = 0.5f))
    ) {
        Box(modifier = Modifier.fillMaxWidth().padding(20.dp)) {
            Column {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(text = stringResource(titleRes), style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold, color = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface))
                    RadioButton(selected = isSelected, onClick = onClick, colors = RadioButtonDefaults.colors(selectedColor = MaterialTheme.colorScheme.secondary))
                }
                Spacer(modifier = Modifier.height(4.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(text = priceText, style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.ExtraBold), color = MaterialTheme.colorScheme.onSurface)
                    if (originalPriceText != null) { Spacer(modifier = Modifier.width(8.dp)); Text(text = originalPriceText, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold, textDecoration = androidx.compose.ui.text.style.TextDecoration.LineThrough), color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f)) }
                }
                val caption = if (captionRes != 0) stringResource(captionRes) else ""
                if (caption.isNotBlank()) {
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(text = caption, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            if (hasBadge) {
                Box(modifier = Modifier.align(Alignment.TopEnd).offset(x = (-32).dp, y = (-12).dp).clip(RoundedCornerShape(8.dp)).background(GoldGradient).padding(horizontal = 8.dp, vertical = 4.dp)) {
                    Text(text = badgeText, color = Color(0xFF1A1300), style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.ExtraBold, fontSize = 9.sp))
                }
            }
        }
    }
}