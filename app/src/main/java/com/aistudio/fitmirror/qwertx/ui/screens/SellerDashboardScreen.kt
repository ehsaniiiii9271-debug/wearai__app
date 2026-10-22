package com.aistudio.fitmirror.qwertx.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CenterAlignedTopAppBar
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.aistudio.fitmirror.qwertx.ui.theme.ErrorRed
import com.aistudio.fitmirror.qwertx.ui.theme.SuccessGreen
import com.aistudio.fitmirror.qwertx.R
import com.aistudio.fitmirror.qwertx.data.AppConfig
import com.aistudio.fitmirror.qwertx.data.ImageStorageRepository
import com.aistudio.fitmirror.qwertx.data.ReferralCode
import com.aistudio.fitmirror.qwertx.data.api.MatchCustomersRequest
import com.aistudio.fitmirror.qwertx.data.api.RetrofitClient
import com.aistudio.fitmirror.qwertx.data.api.SendCampaignRequest
import com.google.firebase.auth.FirebaseAuth
import coil.compose.AsyncImage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SellerDashboardScreen(
    viewModel: TryOnViewModel,
    onBack: () -> Unit,
    onNavigateToScanner: () -> Unit = {},
    onStartFreeTest: () -> Unit = {}
) {
    val context = LocalContext.current
    val referralCodes by viewModel.referralCodes.collectAsState()
    val sellerProfile by viewModel.sellerProfile.collectAsState()
    val referralMessage by viewModel.referralMessage.collectAsState()
    val isGeneratingReferralCodes by viewModel.isGeneratingReferralCodes.collectAsState()
    val inTest = viewModel.isSellerTestMode
    val prefs = context.getSharedPreferences("app_prefs", Context.MODE_PRIVATE)

    var pageId by remember { mutableStateOf(prefs.getString("seller_page_id", "") ?: "") }
    var showPageIdInfo by remember { mutableStateOf(false) }
    // Following @wearai is the price of having your handle printed on buyer
    // photos. Instagram has no API that lets us verify a follow, so this is a
    // self-declared gate: the field stays locked until the seller confirms.
    var followsWearAi by remember { mutableStateOf(prefs.getBoolean("seller_follows_wearai", false)) }
    var selectedDashboardTab by remember { mutableStateOf(0) }
    val socialScope = rememberCoroutineScope()

    val platforms = listOf(
        "Instagram", "YouTube", "TikTok", "Telegram",
        "WhatsApp", "Twitter / X", "Facebook", "Snapchat", "Website"
    )
    var selectedPlatform by remember { mutableStateOf("Instagram") }
    var platformMenuExpanded by remember { mutableStateOf(false) }
    var initializedFromProfile by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        viewModel.loadGeneratedReferralCodes()
        viewModel.loadSellerProfile()
    }

    LaunchedEffect(sellerProfile) {
        val p = sellerProfile
        if (!initializedFromProfile && p != null) {
            if (p.socialPlatform.isNotBlank()) selectedPlatform = p.socialPlatform
            if (p.socialHandle.isNotBlank()) pageId = p.socialHandle
            initializedFromProfile = true
        }
    }

    val credits = sellerProfile?.credits ?: 0

    Scaffold(
        topBar = {
            CenterAlignedTopAppBar(
                title = { Text(stringResource(R.string.seller_dashboard_title), fontWeight = FontWeight.Bold, fontSize = 15.sp, letterSpacing = 0.5.sp) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back")
                    }
                }
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(16.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(stringResource(R.string.available_credits, credits), fontWeight = FontWeight.Bold, fontSize = 15.sp)
                TextButton(onClick = { viewModel.loadSellerProfile() }, contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)) {
                    Text(stringResource(R.string.refresh_sync), fontSize = 12.sp)
                }
            }

            Spacer(modifier = Modifier.height(6.dp))

            // The seller's own shareable link. Generating individual codes stays
            // on the single button further down the screen.
            SellerLinkCard(
                publicKey = sellerProfile?.publicKey ?: "",
                credits = credits,
                onRefreshLink = { viewModel.loadSellerProfile() }
            )

            Spacer(modifier = Modifier.height(8.dp))
            TabRow(selectedTabIndex = selectedDashboardTab) {
                Tab(selected = selectedDashboardTab == 0, onClick = { selectedDashboardTab = 0 }, text = { Text("Overview") })
                Tab(selected = selectedDashboardTab == 1, onClick = { selectedDashboardTab = 1 }, text = { Text("My Customers") })
            }

            if (selectedDashboardTab == 0) {
            Spacer(modifier = Modifier.height(8.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Box {
                    OutlinedButton(
                        onClick = { platformMenuExpanded = true },
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Text(selectedPlatform, fontSize = 12.sp)
                        Icon(Icons.Default.ArrowDropDown, null, modifier = Modifier.size(18.dp))
                    }
                    DropdownMenu(
                        expanded = platformMenuExpanded,
                        onDismissRequest = { platformMenuExpanded = false }
                    ) {
                        platforms.forEach { platform ->
                            DropdownMenuItem(
                                text = { Text(platform) },
                                onClick = {
                                    selectedPlatform = platform
                                    platformMenuExpanded = false
                                }
                            )
                        }
                    }
                }
                OutlinedTextField(
                    value = pageId,
                    onValueChange = { pageId = it },
                    label = { Text(stringResource(R.string.page_id_label)) },
                    singleLine = true,
                    enabled = followsWearAi,
                    modifier = Modifier.weight(1f)
                )
                IconButton(onClick = { showPageIdInfo = true }) {
                    Icon(Icons.Default.Info, "Info", tint = MaterialTheme.colorScheme.primary)
                }
            }

            // The rationale lives in the (i) dialog next to the field, not as a
            // paragraph here: it pushed the Follow button and the code list down
            // the screen, and the seller only needs it once.
            if (!followsWearAi) {
                OutlinedButton(
                    onClick = {
                        context.startActivity(
                            Intent(Intent.ACTION_VIEW, Uri.parse(AppConfig.WEARAI_INSTAGRAM_URL))
                        )
                    },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Icon(Icons.Default.Share, null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Follow @${AppConfig.WEARAI_INSTAGRAM_HANDLE} on Instagram", fontSize = 12.sp)
                }
                Spacer(modifier = Modifier.height(6.dp))
                Button(
                    onClick = {
                        socialScope.launch {
                            val result = viewModel.markWearAiFollowed()
                            if (result.isSuccess) {
                                prefs.edit().putBoolean("seller_follows_wearai", true).apply()
                                followsWearAi = true
                            } else {
                                Toast.makeText(
                                    context,
                                    result.exceptionOrNull()?.localizedMessage ?: "Could not record the follow.",
                                    Toast.LENGTH_LONG
                                ).show()
                            }
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.secondary, contentColor = MaterialTheme.colorScheme.onSecondary)
                ) {
                    Text("I followed — unlock my Page ID", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    "Page ID stays disabled until you confirm.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.error
                )
            } else {
                Text(
                    "✓ Unlocked — your handle will appear on buyer photos.",
                    style = MaterialTheme.typography.bodySmall,
                    color = SuccessGreen,
                    fontWeight = FontWeight.Bold
                )
            }

            Spacer(modifier = Modifier.height(12.dp))

            Button(
                onClick = {
                    socialScope.launch {
                        val handle = pageId.trim()
                        val result = viewModel.saveSellerSocial(selectedPlatform, handle)
                        if (result.isSuccess) {
                            prefs.edit().putString("seller_page_id", handle).apply()
                            Toast.makeText(context, "Saved: $selectedPlatform @$handle", Toast.LENGTH_SHORT).show()
                        } else {
                            // The server refuses this when the follow flag is not set,
                            // so the message is the real reason, not a guess.
                            Toast.makeText(
                                context,
                                result.exceptionOrNull()?.localizedMessage ?: "Could not save your page ID.",
                                Toast.LENGTH_LONG
                            ).show()
                        }
                    }
                },
                enabled = followsWearAi,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text(stringResource(R.string.save_id_bottom), fontSize = 12.sp)
            }

            // Separates the profile block (page ID, follow gate) from the code
            // tools below, which act on credits rather than on the seller's identity.
            Spacer(modifier = Modifier.height(10.dp))
            HorizontalDivider(
                modifier = Modifier.fillMaxWidth(),
                thickness = 1.dp,
                color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.45f)
            )
            Spacer(modifier = Modifier.height(10.dp))

            val canGenerate = credits > 0
            val countToGenerate = minOf(credits, 100)

            Button(
                onClick = { viewModel.generateReferralCodes() },
                modifier = Modifier.fillMaxWidth(),
                enabled = canGenerate && !isGeneratingReferralCodes,
                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.secondary)
            ) {
                Text(
                    when {
                        isGeneratingReferralCodes -> stringResource(R.string.generating_30_codes)
                        // Say how many this press makes and how many are left, so a
                        // 500-credit pack does not look like it "only gave 100".
                        countToGenerate < credits -> stringResource(R.string.generate_batch_codes, countToGenerate, credits)
                        else -> stringResource(R.string.generate_all_codes, countToGenerate)
                    }
                )
            }

            if (!canGenerate) {
                Spacer(modifier = Modifier.height(6.dp))
                Text(
                    text = when {
                        inTest -> stringResource(R.string.free_test_generate_code_disabled)
                        else -> stringResource(R.string.generate_code_needs_pack)
                    },
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodySmall,
                    fontWeight = FontWeight.Bold
                )
            }

            Spacer(modifier = Modifier.height(12.dp))

            OutlinedButton(
                onClick = onNavigateToScanner,
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.primary)
            ) {
                Icon(Icons.Default.CameraAlt, null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text(stringResource(R.string.scan_size))
            }

            if (referralMessage != null) {
                Spacer(modifier = Modifier.height(10.dp))
                Text(
                    text = referralMessage!!,
                    color = if (referralMessage!!.contains("generated", ignoreCase = true) || referralMessage!!.contains("success", ignoreCase = true)) SuccessGreen
                    else MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodySmall,
                    fontWeight = FontWeight.Bold
                )
            }

            Spacer(modifier = Modifier.height(16.dp))

            // Split rather than one flat list: a seller handing codes out needs
            // the usable ones first, without scrolling past every redeemed
            // entry to find them.
            val availableCodes = referralCodes.filter { !it.isUsed }
            val usedCodes = referralCodes.filter { it.isUsed }
            var codesTab by remember { mutableStateOf(0) }

            // The list keeps its scroll offset when the tab changes, so switching
            // from a 354-code list that was scrolled down left the 8-code Used
            // list parked past its own end: the count said 8 and no card was
            // visible. Jump back to the top whenever the tab changes.
            val codesListState = rememberLazyListState()
            LaunchedEffect(codesTab) { codesListState.scrollToItem(0) }

            // Two tabs rather than one long list. In a left-to-right UI the
            // leftmost tab is the one people read first, so the codes a seller
            // still has to hand out go there; the history sits on the right.
            Spacer(modifier = Modifier.height(4.dp))
            TabRow(selectedTabIndex = codesTab) {
                Tab(
                    selected = codesTab == 0,
                    onClick = { codesTab = 0 },
                    text = { Text(stringResource(R.string.tab_available, availableCodes.size), fontSize = 13.sp) }
                )
                Tab(
                    selected = codesTab == 1,
                    onClick = { codesTab = 1 },
                    text = { Text(stringResource(R.string.tab_used, usedCodes.size), fontSize = 13.sp) }
                )
            }

            // weight(1f), not fillMaxSize(): inside a Column the latter asks for
            // the whole screen height *after* the header, so the list ran off the
            // bottom edge and only its first card was ever visible.
            LazyColumn(
                state = codesListState,
                modifier = Modifier.fillMaxWidth().weight(1f),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (codesTab == 0) {
                    if (availableCodes.isEmpty()) {
                        item {
                            Text(
                                stringResource(R.string.no_available_codes),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                    items(availableCodes) { code -> SellerCodeCard(code) }
                } else {
                    if (usedCodes.isEmpty()) {
                        item {
                            Text(
                                stringResource(R.string.no_used_codes),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                    items(usedCodes) { code -> SellerCodeCard(code) }
                }
            }
        } else {
            MyCustomersCampaignTab()
        }
        }
    }

    if (showPageIdInfo) {
        AlertDialog(
            onDismissRequest = { showPageIdInfo = false },
            title = { Text(stringResource(R.string.page_id_info_title)) },
            text = { Text(stringResource(R.string.page_id_info_text)) },
            confirmButton = {
                TextButton(onClick = { showPageIdInfo = false }) { Text("OK") }
            }
        )
    }
}

@Composable
private fun MyCustomersCampaignTab() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var selectedPhotoUri by remember { mutableStateOf<Uri?>(null) }
    var promotionText by remember { mutableStateOf("") }
    var isSending by remember { mutableStateOf(false) }
    var campaignSent by remember { mutableStateOf(false) }
    var statusMessage by remember { mutableStateOf<String?>(null) }

    // Who this campaign will actually reach. Read from /api/customers, which
    // lists the addresses the referral link has collected for this seller.
    var customerCount by remember { mutableStateOf<Int?>(null) }
    LaunchedEffect(Unit) {
        val user = FirebaseAuth.getInstance().currentUser ?: return@LaunchedEffect
        try {
            val token = user.getIdToken(false).await().token ?: return@LaunchedEffect
            val response = RetrofitClient.paymentApi.customers("Bearer $token")
            if (response.isSuccessful) customerCount = response.body()?.count
        } catch (_: Exception) {
            // Leave the count unknown; sending still reports the real number.
        }
    }
    val photoPicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        selectedPhotoUri = uri
        campaignSent = false
        statusMessage = null
    }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(top = 20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text("Email Campaigns", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
        Text(
            "Upload a garment photo, write your message, and it is emailed to everyone who signed in through your referral link.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Card(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = Color(0xFF1E1E1E))
        ) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    when (val n = customerCount) {
                        null -> "Loading your customers..."
                        0 -> "No customers yet. Share your referral link — everyone who signs in through it lands here."
                        1 -> "1 customer will receive this."
                        else -> "$n customers will receive this."
                    },
                    style = MaterialTheme.typography.bodySmall
                )
                OutlinedButton(
                    onClick = { photoPicker.launch("image/*") },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp),
                    enabled = !isSending
                ) {
                    Icon(Icons.Default.CameraAlt, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(if (selectedPhotoUri == null) "Upload Garment Photo" else "Choose Another Photo")
                }
                selectedPhotoUri?.let { uri ->
                    AsyncImage(
                        model = uri,
                        contentDescription = "Selected garment photo",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxWidth().height(190.dp)
                    )
                }
                OutlinedTextField(
                    value = promotionText,
                    onValueChange = { promotionText = it.take(2000) },
                    modifier = Modifier.fillMaxWidth(),
                    label = { Text("Promotion text") },
                    placeholder = { Text("Write a short message about this garment") },
                    minLines = 3,
                    maxLines = 5,
                    enabled = !isSending
                )
                Button(
                    onClick = {
                        val photoUri = selectedPhotoUri ?: return@Button
                        val promo = promotionText.trim()
                        if (promo.isEmpty()) {
                            statusMessage = "Enter promotion text before sending."
                            return@Button
                        }
                        scope.launch {
                            isSending = true
                            try {
                                val user = FirebaseAuth.getInstance().currentUser
                                    ?: throw IllegalStateException("Sign in as a seller to send campaigns.")
                                val token = user.getIdToken(false).await().token
                                    ?: throw IllegalStateException("Could not verify seller account.")

                                statusMessage = "Uploading photo..."
                                val photoUrl = ImageStorageRepository().uploadSellerProductPhoto(user.uid, photoUri)
                                    ?: throw IllegalStateException("Could not upload the garment photo.")

                                // No measurement step. The garment comes in several
                                // sizes anyway, so sizing it off one photo told the
                                // seller nothing they did not already know and cost
                                // a Gemini call that is not configured. The photo and
                                // the message go to every customer; they pick their
                                // size on the site.
                                statusMessage = "Sending email campaign..."
                                val sendResponse = RetrofitClient.paymentApi.sendCampaign(
                                    "Bearer $token",
                                    SendCampaignRequest(photo_url = photoUrl, promo_text = promo)
                                )
                                val sendBody = sendResponse.body()
                                if (!sendResponse.isSuccessful || sendBody?.success != true) {
                                    throw IllegalStateException(sendBody?.error ?: "Could not send email campaign.")
                                }
                                campaignSent = true
                                statusMessage = "Campaign sent to ${sendBody.sentCount ?: 0} customers."
                            } catch (error: Exception) {
                                statusMessage = error.localizedMessage ?: "Could not send email campaign."
                            } finally {
                                isSending = false
                            }
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp),
                    enabled = !isSending && !campaignSent && selectedPhotoUri != null && promotionText.isNotBlank(),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFFFC107), contentColor = Color(0xFF1E1E1E))
                ) {
                    Text(
                        when {
                            isSending -> "Sending..."
                            campaignSent -> "Campaign Sent"
                            else -> "Send Campaign"
                        },
                        fontWeight = FontWeight.Bold
                    )
                }
                statusMessage?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
            }
        }
    }
}

@Composable
fun SellerLinkCard(
    publicKey: String,
    credits: Int,
    onRefreshLink: () -> Unit = {}
) {
    val context = LocalContext.current
    val link = if (publicKey.isBlank()) "" else AppConfig.REFERRAL_LINK_BASE + publicKey

    // How many codes the link is holding right now. Read from the same /r endpoint
    // the buyers hit, so what the seller sees is what a buyer would find.
    var openCodes by remember { mutableStateOf<Int?>(null) }
    var batchSize by remember { mutableStateOf(10) }
    var isLoading by remember { mutableStateOf(false) }

    // credits is a key, not a dependency we read: it changes every time a code is
    // handed out, which is exactly when the batch counter needs re-reading.
    LaunchedEffect(publicKey, credits) {
        if (publicKey.isBlank()) {
            openCodes = null
            return@LaunchedEffect
        }
        isLoading = true
        try {
            val response = withContext(Dispatchers.IO) {
                RetrofitClient.paymentApi.linkStatus(publicKey, "json")
            }
            val body = response.body()
            if (response.isSuccessful && body?.success == true) {
                openCodes = body.openCodes ?: 0
                batchSize = body.batchSize ?: 10
            } else {
                openCodes = null
            }
        } catch (e: Exception) {
            // The link itself still works; just hide the counter.
            openCodes = null
        } finally {
            isLoading = false
        }
    }

    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f)
        )
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // Heading only. The two-line description under it cost about 40dp of
            // a phone screen and repeated what the Copy and Share buttons say.
            Text(
                text = "Your Referral Link",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface
            )
            Spacer(modifier = Modifier.height(8.dp))

            if (publicKey.isBlank()) {
                Text(
                    text = if (credits > 0) "Preparing your link..."
                    else "Buy a pack to get your referral link",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.error,
                    fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.Center
                )
                if (credits > 0) {
                    Spacer(modifier = Modifier.height(8.dp))
                    TextButton(onClick = onRefreshLink) {
                        Text("Refresh")
                    }
                }
                return@Column
            }

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(Color.White)
                    .padding(horizontal = 10.dp, vertical = 9.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = link,
                    style = MaterialTheme.typography.bodySmall,
                    fontSize = 11.sp,
                    color = Color.Black,
                    fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.Center,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Spacer(modifier = Modifier.height(8.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Button(
                    onClick = {
                        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                        clipboard.setPrimaryClip(ClipData.newPlainText("WearAI referral link", link))
                        Toast.makeText(context, "Link copied!", Toast.LENGTH_SHORT).show()
                    },
                    modifier = Modifier.weight(1f).height(36.dp),
                    shape = RoundedCornerShape(10.dp),
                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary)
                ) {
                    Icon(Icons.Default.ContentCopy, null, modifier = Modifier.size(14.dp))
                    Spacer(modifier = Modifier.width(5.dp))
                    Text("Copy Link", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                }

                OutlinedButton(
                    onClick = {
                        val sendIntent = Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(Intent.EXTRA_TEXT, link)
                        }
                        context.startActivity(
                            Intent.createChooser(sendIntent, "Share link")
                        )
                    },
                    modifier = Modifier.weight(1f).height(36.dp),
                    shape = RoundedCornerShape(10.dp),
                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp)
                ) {
                    Icon(Icons.Default.Share, null, modifier = Modifier.size(14.dp))
                    Spacer(modifier = Modifier.width(5.dp))
                    Text("Share", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                }
            }

            openCodes?.let { open ->
                Spacer(modifier = Modifier.height(6.dp))
                val statusText = if (isLoading) "Loading..." else "$open of $batchSize codes ready"
                val statusColor = if (open > 0) Color(0xFF3DDC84) else MaterialTheme.colorScheme.error
                Text(
                    text = statusText,
                    style = MaterialTheme.typography.bodySmall,
                    fontSize = 11.sp,
                    color = statusColor,
                    fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.Center
                )
            }
        }
    }
}


/**
 * One code in the seller's list.
 *
 * Shared by both sections so a redeemed code keeps the same shape as an unused
 * one -- the only differences are the status colour, the absence of a copy
 * button (copying a spent code is never useful) and the buyer line.
 */
@Composable
private fun SellerCodeCard(code: ReferralCode) {
    val context = LocalContext.current
    val copyToClipboard: () -> Unit = {
        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        clipboard.setPrimaryClip(ClipData.newPlainText("Referral Code", code.code))
        Toast.makeText(context, context.getString(R.string.code_copied), Toast.LENGTH_SHORT).show()
    }

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { copyToClipboard() },
        shape = RoundedCornerShape(8.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
    ) {
        Row(
            modifier = Modifier.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column {
                Text(code.code, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp, letterSpacing = 2.sp)
                Text(
                    if (code.isUsed) stringResource(R.string.status_used) else stringResource(R.string.status_active),
                    color = if (code.isUsed) ErrorRed else SuccessGreen,
                    style = MaterialTheme.typography.bodySmall
                )
                val date = SimpleDateFormat("MMM dd, yyyy", Locale.getDefault()).format(Date(code.createdAt))
                Text(stringResource(R.string.created, date), style = MaterialTheme.typography.bodySmall)
            }
            if (!code.isUsed) {
                IconButton(onClick = copyToClipboard) {
                    Icon(Icons.Default.ContentCopy, "Copy Code")
                }
            }
        }
    }
}
