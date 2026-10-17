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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.aistudio.fitmirror.qwertx.ui.theme.ErrorRed
import com.aistudio.fitmirror.qwertx.ui.theme.SuccessGreen
import com.aistudio.fitmirror.qwertx.R
import com.aistudio.fitmirror.qwertx.data.AppConfig
import com.aistudio.fitmirror.qwertx.data.GeminiMeasurementService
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
    var selectedDashboardTab by remember { mutableStateOf(0) }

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
                title = { Text(stringResource(R.string.seller_dashboard_title), fontWeight = FontWeight.Bold, letterSpacing = 1.sp) },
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
                Text(stringResource(R.string.available_credits, credits), fontWeight = FontWeight.Bold, fontSize = 18.sp)
                TextButton(onClick = { viewModel.loadSellerProfile() }) {
                    Text(stringResource(R.string.refresh_sync))
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            // The seller's own shareable link. Generating individual codes stays
            // on the single button further down the screen.
            SellerLinkCard(
                publicKey = sellerProfile?.publicKey ?: "",
                credits = credits,
                onRefreshLink = { viewModel.loadSellerProfile() }
            )

            Spacer(modifier = Modifier.height(12.dp))
            TabRow(selectedTabIndex = selectedDashboardTab) {
                Tab(selected = selectedDashboardTab == 0, onClick = { selectedDashboardTab = 0 }, text = { Text("Overview") })
                Tab(selected = selectedDashboardTab == 1, onClick = { selectedDashboardTab = 1 }, text = { Text("My Customers") })
            }

            if (selectedDashboardTab == 0) {
            Spacer(modifier = Modifier.height(16.dp))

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
                    modifier = Modifier.weight(1f)
                )
                IconButton(onClick = { showPageIdInfo = true }) {
                    Icon(Icons.Default.Info, "Info", tint = MaterialTheme.colorScheme.primary)
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            Button(
                onClick = {
                    prefs.edit().putString("seller_page_id", pageId.trim()).apply()
                    viewModel.saveSellerSocial(selectedPlatform, pageId.trim())
                    Toast.makeText(context, "Saved: $selectedPlatform @${pageId.trim()}", Toast.LENGTH_SHORT).show()
                },
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text(stringResource(R.string.save_id_bottom), fontSize = 12.sp)
            }

            Spacer(modifier = Modifier.height(16.dp))

            val canGenerate = credits > 0
            val countToGenerate = minOf(credits, 30)

            Button(
                onClick = { viewModel.generateReferralCodes() },
                modifier = Modifier.fillMaxWidth(),
                enabled = canGenerate && !isGeneratingReferralCodes,
                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.secondary)
            ) {
                Text(
                    if (isGeneratingReferralCodes) stringResource(R.string.generating_30_codes)
                    else if (credits >= 30) stringResource(R.string.generate_30_codes, credits)
                    else stringResource(R.string.generate_custom_codes, countToGenerate, credits)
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
            var showUsedCodes by remember { mutableStateOf(false) }

            // weight(1f), not fillMaxSize(): inside a Column the latter asks for
            // the whole screen height *after* the header, so the list ran off the
            // bottom edge and only its first card was ever visible.
            LazyColumn(
                modifier = Modifier.fillMaxWidth().weight(1f),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                // Used codes come first, collapsed. A seller can hold hundreds of
                // unused codes, so a used section placed after them sat at the end
                // of a 300-row scroll -- present, but unreachable. One collapsed
                // row at the top keeps both sections on the first screen.
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(stringResource(R.string.used_codes, usedCodes.size), fontWeight = FontWeight.Bold)
                        if (usedCodes.isNotEmpty()) {
                            TextButton(onClick = { showUsedCodes = !showUsedCodes }) {
                                Text(stringResource(if (showUsedCodes) R.string.hide_used_codes else R.string.show_used_codes))
                            }
                        }
                    }
                }
                if (usedCodes.isEmpty()) {
                    item {
                        Text(
                            stringResource(R.string.no_used_codes),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                } else if (showUsedCodes) {
                    items(usedCodes) { code -> SellerCodeCard(code) }
                }

                item {
                    Spacer(modifier = Modifier.height(12.dp))
                    Text(stringResource(R.string.available_codes, availableCodes.size), fontWeight = FontWeight.Bold)
                }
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
    var useRuler by remember { mutableStateOf(false) }
    var isSending by remember { mutableStateOf(false) }
    var campaignSent by remember { mutableStateOf(false) }
    var statusMessage by remember { mutableStateOf<String?>(null) }
    val photoPicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        selectedPhotoUri = uri
        campaignSent = false
        statusMessage = null
    }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(top = 20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text("Smart Size-Match Campaigns", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
        Text(
            "Upload a garment photo with an AA battery or 30 cm ruler visible to find customers in its size.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Card(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = Color(0xFF1E1E1E))
        ) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Only customers who opted in to seller emails are included.", style = MaterialTheme.typography.bodySmall)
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
                Text("Measurement reference", fontWeight = FontWeight.SemiBold)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    RadioButton(selected = !useRuler, onClick = { useRuler = false }, enabled = !isSending)
                    Text("AA battery (50.5 mm)", modifier = Modifier.clickable(enabled = !isSending) { useRuler = false })
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    RadioButton(selected = useRuler, onClick = { useRuler = true }, enabled = !isSending)
                    Text("30 cm ruler", modifier = Modifier.clickable(enabled = !isSending) { useRuler = true })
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
                            statusMessage = "Analyzing garment measurements..."
                            try {
                                val bitmap = withContext(Dispatchers.IO) {
                                    context.contentResolver.openInputStream(photoUri)?.use { BitmapFactory.decodeStream(it) }
                                } ?: throw IllegalStateException("Could not read the selected photo.")
                                val referenceType = if (useRuler) "ruler_30cm" else "battery_aa"
                                val measurements = GeminiMeasurementService(context)
                                    .analyzeGarmentImageForMeasurements(bitmap, referenceType)
                                    .getOrThrow()
                                val user = FirebaseAuth.getInstance().currentUser
                                    ?: throw IllegalStateException("Sign in as a seller to send campaigns.")
                                val token = user.getIdToken(false).await().token
                                    ?: throw IllegalStateException("Could not verify seller account.")

                                statusMessage = "Uploading garment photo..."
                                val photoUrl = ImageStorageRepository().uploadSellerProductPhoto(user.uid, photoUri)
                                    ?: throw IllegalStateException("Could not upload the garment photo.")

                                statusMessage = "Finding matching customers..."
                                val matchResponse = RetrofitClient.paymentApi.matchCustomers(
                                    "Bearer $token",
                                    MatchCustomersRequest(
                                        garment_size = mapOf("chest" to measurements.chest, "waist" to measurements.waist),
                                        photo_url = photoUrl
                                    )
                                )
                                val matchBody = matchResponse.body()
                                if (!matchResponse.isSuccessful || matchBody?.success != true || matchBody.garmentId.isNullOrBlank()) {
                                    throw IllegalStateException(matchBody?.error ?: "Could not find matching customers.")
                                }
                                val matchedCount = matchBody.matchCount ?: 0
                                if (matchedCount == 0) {
                                    statusMessage = "No opted-in customers match this garment size."
                                    return@launch
                                }

                                statusMessage = "Sending email campaign..."
                                val sendResponse = RetrofitClient.paymentApi.sendCampaign(
                                    "Bearer $token",
                                    SendCampaignRequest(garment_id = matchBody.garmentId, promo_text = promo)
                                )
                                val sendBody = sendResponse.body()
                                if (!sendResponse.isSuccessful || sendBody?.success != true) {
                                    throw IllegalStateException(sendBody?.error ?: "Could not send email campaign.")
                                }
                                campaignSent = true
                                statusMessage = "Campaign sent to ${sendBody.sentCount ?: matchedCount} matching customers."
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
                            isSending -> "Processing..."
                            campaignSent -> "Campaign Sent"
                            else -> "Analyze & Send Campaign"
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
            modifier = Modifier.padding(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                text = "Your Referral Link",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = "Share this link with your customers. They'll get a code instantly.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center
            )
            Spacer(modifier = Modifier.height(12.dp))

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
                    .padding(horizontal = 12.dp, vertical = 14.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = link,
                    style = MaterialTheme.typography.bodySmall,
                    color = Color.Black,
                    fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.Center
                )
            }

            Spacer(modifier = Modifier.height(12.dp))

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
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(10.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary)
                ) {
                    Icon(Icons.Default.ContentCopy, null, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Copy Link", fontSize = 12.sp, fontWeight = FontWeight.Bold)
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
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Icon(Icons.Default.Share, null, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Share", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
            }

            openCodes?.let { open ->
                Spacer(modifier = Modifier.height(10.dp))
                val statusText = if (isLoading) "Loading..." else "$open of $batchSize codes ready"
                val statusColor = if (open > 0) Color(0xFF3DDC84) else MaterialTheme.colorScheme.error
                Text(
                    text = statusText,
                    style = MaterialTheme.typography.bodySmall,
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
                // Only a redeemed code has a buyer behind it. Masked so the
                // seller can recognise the person without the list becoming an
                // exportable list of their customers' addresses.
                val buyerEmail = code.usedByEmail
                if (code.isUsed && !buyerEmail.isNullOrBlank()) {
                    Text(
                        maskEmail(buyerEmail),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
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

/**
 * `ehsaniiiii9271@gmail.com` -> `e........1@gmail.com`.
 *
 * The first and last character of the local part are enough for a seller to
 * recognise a customer they have spoken to, and not enough to reconstruct the
 * address. The dot run is capped at 8 so a long local part does not push the
 * domain off a narrow screen. Mirrors maskEmail in public/webapp/app.js.
 */
private fun maskEmail(email: String): String {
    val at = email.indexOf('@')
    if (at <= 0) return email
    val local = email.substring(0, at)
    val domain = email.substring(at)
    if (local.length <= 2) return local.take(1) + "***" + domain
    val dots = ".".repeat((local.length - 2).coerceIn(3, 8))
    return local.first().toString() + dots + local.last() + domain
}
