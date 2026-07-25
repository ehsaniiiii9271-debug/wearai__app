package com.aistudio.fitmirror.qwertx.ui.screens

import com.aistudio.fitmirror.qwertx.ui.theme.FashionGold
import androidx.compose.material.icons.filled.Star
import android.graphics.BitmapFactory
import android.util.Base64
import androidx.compose.foundation.border
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.*
import androidx.compose.animation.fadeIn
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material3.*
import androidx.compose.material3.TabRowDefaults.tabIndicatorOffset
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import android.provider.Settings
import android.net.Uri
import android.content.Intent
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.aistudio.fitmirror.qwertx.R
import com.aistudio.fitmirror.qwertx.data.SavedTryOn
import com.aistudio.fitmirror.qwertx.ui.components.FashionCard
import com.aistudio.fitmirror.qwertx.ui.components.FashionGradient
import com.aistudio.fitmirror.qwertx.ui.components.FashionGradientButton
import com.aistudio.fitmirror.qwertx.ui.theme.FashionPurple
import com.aistudio.fitmirror.qwertx.ui.theme.FashionPink
import kotlinx.coroutines.delay

data class HomeBusinessPlan(
    val id: String,
    val title: String,
    val priceText: String,
    val captionText: String,
    val badgeText: String? = null
)

val homeBusinessPlans = listOf(
    HomeBusinessPlan("pack_1", "Pack 1: 50 Codes", "$20", "One-time purchase"),
    HomeBusinessPlan("pack_2", "Pack 2: 100 Codes", "$40", "One-time purchase"),
    HomeBusinessPlan("pack_3", "Pack 3: 200 Codes", "$70", "One-time purchase"),
    HomeBusinessPlan("pack_4", "Pack 4: 500 Codes", "$120", "One-time purchase")
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    viewModel: TryOnViewModel,
    onNewTryOn: () -> Unit,
    onNavigateToSettings: () -> Unit,
    onNavigateToPaywall: () -> Unit,
    onNavigateToSellerDashboard: () -> Unit = {},
    onNavigateToSignatureWall: () -> Unit = {},
    onNavigateToWall: () -> Unit = {}
) {
    val isSubscribed by viewModel.isSubscribed.collectAsState()
    val savedTryOns by viewModel.savedTryOns.collectAsState()
    val context = LocalContext.current
    val scrollState = rememberScrollState()

    // Redesign State
    var selectedTabIndex by remember { mutableStateOf(0) }
    var selectedBusinessPlanIndex by remember { mutableStateOf(0) }
    var referralCode by remember { mutableStateOf("") }
    val referralMessage by viewModel.referralMessage.collectAsStateWithLifecycle(initialValue = null)

    var previewSignatures by remember { mutableStateOf<List<WallSignature>>(emptyList()) }
    LaunchedEffect(Unit) {
        val firestore = com.google.firebase.firestore.FirebaseFirestore.getInstance()
        firestore.collection("wall_signatures")
            .orderBy("createdAt", com.google.firebase.firestore.Query.Direction.DESCENDING)
            .limit(10)
            .get()
            .addOnSuccessListener { result ->
                val list = result.documents.mapNotNull { doc ->
                    try {
                        WallSignature(
                            sellerId = doc.getString("sellerId") ?: "",
                            pageId = doc.getString("pageId") ?: "",
                            signatureUrl = doc.getString("signatureUrl") ?: "",
                            frameImageUrl = doc.getString("frameImageUrl"),
                            tier = doc.getString("tier") ?: "standard"
                        )
                    } catch (e: Exception) {
                        null
                    }
                }
                previewSignatures = list
            }
            .addOnFailureListener {
                previewSignatures = emptyList()
            }
    }

    var showContent by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        showContent = true
    }

    Scaffold(
        topBar = {
            CenterAlignedTopAppBar(
                title = {
                    Text(
                        text = stringResource(R.string.home_title).uppercase(),
                        style = MaterialTheme.typography.titleLarge.copy(
                            fontWeight = FontWeight.ExtraBold,
                            letterSpacing = 2.sp,
                            color = MaterialTheme.colorScheme.onBackground
                        )
                    )
                },
                actions = {
                    if (!isSubscribed) {
                        Button(
                            onClick = onNavigateToPaywall,
                            modifier = Modifier
                                .padding(end = 8.dp)
                                .height(36.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = FashionGold,
                                contentColor = Color.White
                            ),
                            shape = RoundedCornerShape(12.dp),
                            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 0.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Star,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp),
                                tint = Color.White
                            )
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(
                                text = "PREMIUM",
                                fontWeight = FontWeight.ExtraBold,
                                style = MaterialTheme.typography.labelMedium
                            )
                        }
                    }
                    IconButton(
                        onClick = onNavigateToSettings,
                        modifier = Modifier
                            .padding(end = 8.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f))
                    ) {
                        Icon(
                            imageVector = Icons.Default.Settings,
                            contentDescription = stringResource(R.string.settings_title),
                            tint = MaterialTheme.colorScheme.primary
                        )
                    }
                },
                colors = TopAppBarDefaults.centerAlignedTopAppBarColors(
                    containerColor = Color.Transparent
                )
            )
        }
    ) { padding ->
        AnimatedVisibility(
            visible = showContent,
            enter = fadeIn(animationSpec = tween(600)) + slideInVertically(
                initialOffsetY = { 50 },
                animationSpec = tween(600)
            )
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(scrollState)
                    .padding(padding)
                    .padding(horizontal = 20.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                // 1. HERO SECTION & PREMIUM TABS
                FashionCard(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 12.dp),
                    borderColor = Color.White.copy(alpha = 0.15f)
                ) {
                    Column {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(160.dp)
                                .background(FashionGradient)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.AutoAwesome,
                                contentDescription = null,
                                tint = Color.White.copy(alpha = 0.15f),
                                modifier = Modifier
                                    .align(Alignment.CenterEnd)
                                    .offset(x = 20.dp, y = 10.dp)
                                    .size(120.dp)
                            )

                            Column(
                                modifier = Modifier
                                    .align(Alignment.BottomStart)
                                    .padding(20.dp)
                            ) {
                                Text(
                                    text = "Elevate Your Style",
                                    color = Color.White,
                                    style = MaterialTheme.typography.headlineSmall.copy(
                                        fontWeight = FontWeight.ExtraBold,
                                        letterSpacing = 0.5.sp
                                    )
                                )
                                Text(
                                    text = "Instantly try on any clothing using advanced AI.",
                                    color = Color.White.copy(alpha = 0.85f),
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }
                        }

                        // TABS
                        TabRow(
                            selectedTabIndex = selectedTabIndex,
                            containerColor = Color.Transparent,
                            contentColor = MaterialTheme.colorScheme.primary,
                            indicator = { tabPositions ->
                                TabRowDefaults.SecondaryIndicator(
                                    Modifier.tabIndicatorOffset(tabPositions[selectedTabIndex]),
                                    color = MaterialTheme.colorScheme.primary
                                )
                            },
                            divider = {}
                        ) {
                            Tab(
                                selected = selectedTabIndex == 0,
                                onClick = { selectedTabIndex = 0 },
                                text = { Text(stringResource(R.string.paywall_tab_buyer), fontWeight = FontWeight.Bold) }
                            )
                            Tab(
                                selected = selectedTabIndex == 1,
                                onClick = { selectedTabIndex = 1 },
                                text = { Text(stringResource(R.string.paywall_tab_business), fontWeight = FontWeight.Bold) }
                            )
                        }

                        Spacer(modifier = Modifier.height(16.dp))

                        // BENEFIT LIST
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 20.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            val features = if (selectedTabIndex == 0) listOf(
                                stringResource(R.string.paywall_feature_unlimited_previews),
                                stringResource(R.string.paywall_feature_ultra_high_res),
                                stringResource(R.string.paywall_feature_priority_queue),
                                stringResource(R.string.paywall_feature_save_unlimited)
                            ) else listOf(
                                stringResource(R.string.paywall_feature_generate_codes),
                                stringResource(R.string.paywall_feature_bulk_apis),
                                stringResource(R.string.paywall_feature_account_manager),
                                stringResource(R.string.paywall_feature_custom_branding)
                            )

                            features.forEach { feature ->
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Box(
                                        modifier = Modifier
                                            .size(20.dp)
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(FashionPink.copy(alpha = 0.15f)),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Icon(
                                            imageVector = Icons.Outlined.Check,
                                            contentDescription = null,
                                            tint = FashionPink,
                                            modifier = Modifier.size(12.dp)
                                        )
                                    }
                                    Spacer(modifier = Modifier.width(10.dp))
                                    Text(
                                        text = feature,
                                        style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.8f)
                                    )
                                }
                            }

                            if (selectedTabIndex == 1) {
                                Spacer(modifier = Modifier.height(16.dp))
                                homeBusinessPlans.forEachIndexed { index, plan ->
                                    PlanCard(
                                        title = plan.title,
                                        priceText = plan.priceText,
                                        captionText = plan.captionText,
                                        isSelected = selectedBusinessPlanIndex == index,
                                        hasBadge = plan.badgeText != null,
                                        badgeText = plan.badgeText ?: "",
                                        onClick = { selectedBusinessPlanIndex = index }
                                    )
                                    Spacer(modifier = Modifier.height(12.dp))
                                }
                            }
                        }

                        Spacer(modifier = Modifier.height(20.dp))

                        // REFERRAL CARD (Simplified inside the main card)
                        Box(
                            modifier = Modifier
                                .padding(horizontal = 20.dp)
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(16.dp))
                                .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f))
                                .padding(16.dp)
                        ) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text(
                                    text = "Have a referral code?",
                                    style = MaterialTheme.typography.labelLarge,
                                    fontWeight = FontWeight.Bold
                                )
                                Spacer(modifier = Modifier.height(8.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    OutlinedTextField(
                                        value = referralCode,
                                        onValueChange = { referralCode = it.uppercase() },
                                        placeholder = { Text("Enter Code", fontSize = 12.sp) },
                                        singleLine = true,
                                        modifier = Modifier.weight(1f).height(50.dp),
                                        textStyle = MaterialTheme.typography.bodySmall,
                                        shape = RoundedCornerShape(12.dp)
                                    )
                                    Button(
                                        onClick = { viewModel.redeemReferralCode(referralCode) },
                                        enabled = referralCode.isNotBlank(),
                                        shape = RoundedCornerShape(12.dp),
                                        modifier = Modifier.height(50.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.surfaceVariant, contentColor = MaterialTheme.colorScheme.onSurfaceVariant)
                                    ) {
                                        Text("Redeem", fontSize = 12.sp)
                                    }
                                }
                                if (referralMessage != null) {
                                    Text(
                                        text = referralMessage!!,
                                        color = if (referralMessage!!.contains("success", ignoreCase = true)) Color.Green else MaterialTheme.colorScheme.error,
                                        style = MaterialTheme.typography.labelSmall,
                                        modifier = Modifier.padding(top = 4.dp)
                                    )
                                }
                            }
                        }

                        Spacer(modifier = Modifier.height(20.dp))

                        // MAIN ACTION BUTTON
                        Box(modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp)) {
                            if (selectedTabIndex == 0) {
                                FashionGradientButton(
                                    text = "NEW TRY ON",
                                    icon = Icons.Outlined.AutoAwesome,
                                    onClick = onNewTryOn,
                                    modifier = Modifier.fillMaxWidth()
                                )
                            } else {
                                Button(
                                    onClick = { 
                                        if (isSubscribed) {
                                            onNavigateToSellerDashboard()
                                        } else {
                                            val planId = homeBusinessPlans[selectedBusinessPlanIndex].id
                                            val url = when (planId) {
                                                "pack_1" -> "https://nowpayments.io/payment/?iid=6312113338&paymentId=5038770754"
                                                "pack_2" -> "https://nowpayments.io/payment/?iid=4370155363&paymentId=5161932296"
                                                "pack_3" -> "https://nowpayments.io/payment/?iid=4614813144&paymentId=4430298515"
                                                "pack_4" -> "https://nowpayments.io/payment/?iid=5034946489&paymentId=4660584300"
                                                else -> "https://nowpayments.io/payment/?iid=6312113338&paymentId=5038770754"
                                            }
                                            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                                        }
                                    },
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = MaterialTheme.colorScheme.secondary,
                                        contentColor = MaterialTheme.colorScheme.onSecondary
                                    ),
                                    modifier = Modifier.fillMaxWidth().height(56.dp),
                                    shape = RoundedCornerShape(28.dp)
                                ) {
                                    Icon(Icons.Default.Storefront, contentDescription = null)
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(
                                        if (isSubscribed) "GO TO DASHBOARD" else "BUY CREDITS",
                                        fontWeight = FontWeight.ExtraBold,
                                        letterSpacing = 1.sp
                                    )
                                }
                            }
                        }
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))

                /*
                // "✍️ Signature on the wearAi Wall" Button
                OutlinedButton(
                    onClick = onNavigateToSignatureWall,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp),
                    shape = RoundedCornerShape(12.dp),
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFD4AF37)),
                    colors = ButtonDefaults.outlinedButtonColors(
                        containerColor = Color.Transparent,
                        contentColor = Color.White
                    )
                ) {
                    Icon(
                        imageVector = Icons.Default.Edit,
                        contentDescription = null,
                        tint = Color(0xFFD4AF37),
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = "✍️ Signature on the wearAi Wall",
                        color = Color.White,
                        fontWeight = FontWeight.Bold,
                        style = MaterialTheme.typography.bodyMedium
                    )
                }

                Spacer(modifier = Modifier.height(16.dp))
                */

                // 2. YOUR STYLE HISTORY TITLE
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = Icons.Outlined.History,
                            contentDescription = null,
                            tint = FashionPurple,
                            modifier = Modifier.size(24.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = stringResource(R.string.home_history).uppercase(),
                            style = MaterialTheme.typography.titleMedium.copy(
                                fontWeight = FontWeight.Bold,
                                letterSpacing = 1.sp,
                                color = MaterialTheme.colorScheme.onBackground
                            )
                        )
                    }
                    if (savedTryOns.isNotEmpty()) {
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(MaterialTheme.colorScheme.primaryContainer)
                                .padding(horizontal = 8.dp, vertical = 2.dp)
                        ) {
                            Text(
                                text = "${savedTryOns.size} looks",
                                color = MaterialTheme.colorScheme.primary,
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold)
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))

                // 3. GRID OF ITEMS WITH TRANSITIONS
                if (savedTryOns.isEmpty()) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 40.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.Center,
                            modifier = Modifier.padding(24.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(72.dp)
                                    .clip(RoundedCornerShape(20.dp))
                                    .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f)),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.History,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f),
                                    modifier = Modifier.size(36.dp)
                                )
                            }
                            Spacer(modifier = Modifier.height(16.dp))
                            Text(
                                text = "No looks saved yet",
                                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = "Create a new outfit and save it to build your exclusive luxury wardrobe log here.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                textAlign = TextAlign.Center
                            )
                        }
                    }
                } else {
                    val chunks = savedTryOns.chunked(2)
                    chunks.forEach { rowItems ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 8.dp),
                            horizontalArrangement = Arrangement.spacedBy(16.dp)
                        ) {
                            rowItems.forEach { item ->
                                SavedTryOnCard(
                                    item = item,
                                    onShare = { viewModel.shareImage(context, item.base64Image) },
                                    onDelete = { viewModel.deleteSavedTryOn(item) },
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            if (rowItems.size < 2) {
                                Spacer(modifier = Modifier.weight(1f))
                            }
                        }
                    }
                }
                Spacer(modifier = Modifier.height(24.dp))

                /*
                // FOUNDERS WALL SECTION
                val isFarsi = java.util.Locale.getDefault().language == "fa"
                val wallTitle = if (isFarsi) "دیوار برندها" else "Founders Wall"
                val wallSubtitle = if (previewSignatures.isEmpty()) {
                    if (isFarsi) "برندی هنوز ثبت نشده است" else "No brands registered yet"
                } else {
                    if (isFarsi) "${previewSignatures.size} برند روی دیوار" else "${previewSignatures.size} brand${if (previewSignatures.size != 1) "s" else ""} on the wall"
                }
                val viewAllText = if (isFarsi) "مشاهده همه" else "View All"

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(
                            text = wallTitle,
                            style = MaterialTheme.typography.titleMedium.copy(
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onBackground
                            )
                        )
                        Text(
                            text = wallSubtitle,
                            style = MaterialTheme.typography.bodySmall.copy(
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        )
                    }
                    TextButton(onClick = onNavigateToWall) {
                        Text(
                            text = viewAllText,
                            color = Color(0xFFD4AF37),
                            fontWeight = FontWeight.Bold
                        )
                    }
                }

                Spacer(modifier = Modifier.height(8.dp))

                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(200.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(Color(0xFF0B8A6E))
                        .clickable { onNavigateToWall() },
                    contentAlignment = Alignment.Center
                ) {
                    if (previewSignatures.isEmpty()) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text(
                                text = if (isFarsi) "اولین کسی باشید که دیوار را امضا می‌کند! ✍️" else "Be the first to sign the wall ✍️",
                                color = Color.White,
                                fontWeight = FontWeight.Bold,
                                style = MaterialTheme.typography.bodyMedium
                            )
                        }
                    } else {
                        androidx.compose.foundation.lazy.LazyRow(
                            contentPadding = PaddingValues(16.dp),
                            horizontalArrangement = Arrangement.spacedBy(16.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.fillMaxSize()
                        ) {
                            items(previewSignatures.size) { index ->
                                val sig = previewSignatures[index]
                                SignatureFrameCard(
                                    signature = sig,
                                    modifier = Modifier
                                        .width(130.dp)
                                        .height(90.dp)
                                        .graphicsLayer(scaleX = 0.85f, scaleY = 0.85f)
                                )
                            }
                        }
                    }
                }
                */

                Spacer(modifier = Modifier.height(60.dp))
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
                elevation = if (isSelected) 8.dp else 2.dp,
                shape = RoundedCornerShape(16.dp)
            )
            .border(
                width = if (isSelected) 2.dp else 1.dp,
                brush = if (isSelected) FashionGradient else Brush.verticalGradient(listOf(Color.LightGray.copy(alpha = 0.2f), Color.LightGray.copy(alpha = 0.1f))),
                shape = RoundedCornerShape(16.dp)
            )
            .clip(RoundedCornerShape(16.dp))
            .clickable(onClick = onClick),
        colors = CardDefaults.cardColors(
            containerColor = if (isSelected) MaterialTheme.colorScheme.surface else MaterialTheme.colorScheme.surface.copy(alpha = 0.5f)
        )
    ) {
        Row(
            modifier = Modifier.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(title, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodyLarge)
                Text(priceText, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
                Text(captionText, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            RadioButton(selected = isSelected, onClick = onClick)
        }
    }
}

@Composable
fun SavedTryOnCard(
    item: SavedTryOn,
    onShare: () -> Unit,
    onDelete: () -> Unit,
    modifier: Modifier = Modifier
) {
    val bitmap = remember(item.base64Image) {
        try {
            val decodedBytes = Base64.decode(item.base64Image, Base64.DEFAULT)
            BitmapFactory.decodeByteArray(decodedBytes, 0, decodedBytes.size)
        } catch (e: Exception) {
            null
        }
    }

    var isPressed by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(
        targetValue = if (isPressed) 0.97f else 1f,
        animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy),
        label = "CardPress"
    )

    Card(
        modifier = modifier
            .fillMaxWidth()
            .aspectRatio(0.72f)
            .scale(scale)
            .shadow(
                elevation = 6.dp,
                shape = RoundedCornerShape(20.dp)
            )
            .clip(RoundedCornerShape(20.dp))
            .clickable {
                isPressed = !isPressed
            },
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            if (bitmap != null) {
                Image(
                    bitmap = bitmap.asImageBitmap(),
                    contentDescription = "Saved look",
                    modifier = Modifier.fillMaxSize(),
                    contentScale = ContentScale.Crop
                )
            } else {
                Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = Alignment.Center
                ) {
                    CircularProgressIndicator(modifier = Modifier.size(24.dp))
                }
            }

            // High-end translucent action menu bar overlay at bottom
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .align(Alignment.BottomCenter)
                    .background(
                        Brush.verticalGradient(
                            colors = listOf(Color.Transparent, Color.Black.copy(alpha = 0.8f))
                        )
                    )
                    .padding(8.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(
                        onClick = onShare,
                        modifier = Modifier
                            .size(36.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color.White.copy(alpha = 0.2f))
                    ) {
                        Icon(
                            imageVector = Icons.Default.Share,
                            contentDescription = "Share look",
                            tint = Color.White,
                            modifier = Modifier.size(16.dp)
                        )
                    }
                    IconButton(
                        onClick = onDelete,
                        modifier = Modifier
                            .size(36.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color.Black.copy(alpha = 0.4f))
                    ) {
                        Icon(
                            imageVector = Icons.Default.Delete,
                            contentDescription = "Delete look",
                            tint = Color.Red.copy(alpha = 0.8f),
                            modifier = Modifier.size(16.dp)
                        )
                    }
                }
            }
        }
    }
}
