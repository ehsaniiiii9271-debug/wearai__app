package com.aistudio.fitmirror.qwertx.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SellerDashboardScreen(viewModel: TryOnViewModel, onBack: () -> Unit) {
    val context = LocalContext.current
    val referralCodes by viewModel.referralCodes.collectAsState()
    val instagramPageId by viewModel.instagramPageId.collectAsState()
    val sellerProfile by viewModel.sellerProfile.collectAsState()
    
    var pageIdInput by remember { mutableStateOf(instagramPageId ?: "") }

    LaunchedEffect(Unit) {
        viewModel.loadGeneratedReferralCodes()
        viewModel.loadSellerProfile()
    }

    Scaffold(
        topBar = {
            CenterAlignedTopAppBar(
                title = { Text("SELLER DASHBOARD", fontWeight = FontWeight.Bold, letterSpacing = 1.sp) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back")
                    }
                }
            )
        }
    ) { padding ->
        Column(modifier = Modifier.fillMaxSize().padding(padding)) {
            
            Column(modifier = Modifier.padding(16.dp)) {
                OutlinedTextField(
                    value = pageIdInput,
                    onValueChange = { pageIdInput = it },
                    label = { Text("Your Instagram Page ID (e.g. @zara)") },
                    modifier = Modifier.fillMaxWidth()
                )
                
                Spacer(modifier = Modifier.height(8.dp))
                
                Button(
                    onClick = { 
                        if (pageIdInput.isNotEmpty()) {
                            viewModel.saveInstagramPageId(pageIdInput)
                            android.widget.Toast.makeText(context, "Page ID Saved!", android.widget.Toast.LENGTH_SHORT).show()
                        }
                    },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("SAVE PAGE ID")
                }
            }
            
            HorizontalDivider()
            
            if (instagramPageId.isNullOrEmpty()) {
                Box(modifier = Modifier.fillMaxSize().weight(1f), contentAlignment = Alignment.Center) {
                    Text("Please enter your Instagram Page ID to generate codes.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            } else {

                Column(modifier = Modifier.padding(16.dp)) {
                    val credits = sellerProfile?.credits ?: 0
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Available Credits: $credits", fontWeight = FontWeight.Bold, fontSize = 18.sp)
                        TextButton(onClick = { viewModel.loadSellerProfile() }) {
                            Text("Refresh Sync")
                        }
                    }
                    Spacer(modifier = Modifier.height(16.dp))
                    
                    var showRechargeSection by remember { mutableStateOf(credits == 0) }
                    
                    LaunchedEffect(credits) {
                        if (credits == 0) {
                            showRechargeSection = true
                        }
                    }
                    
                    if (credits > 0) {
                        Button(
                            onClick = { viewModel.generateReferralCode() },
                            modifier = Modifier.fillMaxWidth(),
                            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.secondary)
                        ) {
                            Text("GENERATE CODE ($credits LEFT)")
                        }
                        Spacer(modifier = Modifier.height(8.dp))
                        OutlinedButton(
                            onClick = { showRechargeSection = !showRechargeSection },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(if (showRechargeSection) "HIDE RECHARGE PLANS" else "RECHARGE BALANCE")
                        }
                    } else {
                        Button(
                            onClick = { showRechargeSection = !showRechargeSection },
                            modifier = Modifier.fillMaxWidth(),
                            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary)
                        ) {
                            Text("RECHARGE BALANCE")
                        }
                    }

                    if (showRechargeSection) {
                        Spacer(modifier = Modifier.height(24.dp))
                        Text(
                            text = "Buy Credits",
                            fontWeight = FontWeight.Bold,
                            fontSize = 22.sp,
                            color = MaterialTheme.colorScheme.primary
                        )
                        Spacer(modifier = Modifier.height(2.dp))
                        Text(
                            text = "One-time purchase, credits never expire",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Spacer(modifier = Modifier.height(12.dp))
                        
                        data class RechargePack(
                            val title: String,
                            val price: String,
                            val codes: String,
                            val url: String,
                            val isPopular: Boolean = false
                        )
                        
                        val packs = listOf(
                            RechargePack("Starter", "$20", "50 Premium Codes", "https://nowpayments.io/payment/?iid=6312113338&paymentId=5038770754"),
                            RechargePack("Popular", "$40", "100 Premium Codes", "https://nowpayments.io/payment/?iid=4370155363&paymentId=5161932296", isPopular = true),
                            RechargePack("Growth", "$70", "200 Premium Codes", "https://nowpayments.io/payment/?iid=4614813144&paymentId=4430298515"),
                            RechargePack("Agency", "$120", "500 Premium Codes", "https://nowpayments.io/payment/?iid=5034946489&paymentId=4660584300")
                        )
                        
                        packs.forEach { pack ->
                            Card(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 6.dp),
                                colors = if (pack.isPopular) {
                                    CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)
                                } else {
                                    CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
                                },
                                shape = RoundedCornerShape(16.dp),
                                border = if (pack.isPopular) {
                                    androidx.compose.foundation.BorderStroke(2.dp, MaterialTheme.colorScheme.primary)
                                } else null
                            ) {
                                Column(modifier = Modifier.padding(16.dp)) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Column {
                                            Row(verticalAlignment = Alignment.CenterVertically) {
                                                Text(
                                                    text = pack.title,
                                                    fontWeight = FontWeight.ExtraBold,
                                                    fontSize = 18.sp,
                                                    color = if (pack.isPopular) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface
                                                )
                                                if (pack.isPopular) {
                                                    Spacer(modifier = Modifier.width(8.dp))
                                                    Box(
                                                        modifier = Modifier
                                                            .background(MaterialTheme.colorScheme.primary, RoundedCornerShape(8.dp))
                                                            .padding(horizontal = 8.dp, vertical = 2.dp)
                                                    ) {
                                                        Text(
                                                            text = "MOST POPULAR",
                                                            color = MaterialTheme.colorScheme.onPrimary,
                                                            fontSize = 10.sp,
                                                            fontWeight = FontWeight.Bold
                                                        )
                                                    }
                                                }
                                            }
                                            Spacer(modifier = Modifier.height(4.dp))
                                            Text(
                                                text = pack.codes,
                                                style = MaterialTheme.typography.bodyMedium,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }
                                        
                                        Text(
                                            text = pack.price,
                                            fontWeight = FontWeight.Black,
                                            fontSize = 24.sp,
                                            color = if (pack.isPopular) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface
                                        )
                                    }
                                    Spacer(modifier = Modifier.height(12.dp))
                                    Button(
                                        onClick = {
                                            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(pack.url))
                                            context.startActivity(intent)
                                        },
                                        modifier = Modifier.fillMaxWidth(),
                                        colors = ButtonDefaults.buttonColors(
                                            containerColor = if (pack.isPopular) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.secondary
                                        ),
                                        shape = RoundedCornerShape(12.dp)
                                    ) {
                                        Text(
                                            text = "Buy for ${pack.price}",
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(16.dp))
                    Text("Generated Codes (${referralCodes.size})", fontWeight = FontWeight.Bold)
                    Spacer(modifier = Modifier.height(8.dp))

                    
                    LazyColumn(
                        modifier = Modifier.fillMaxSize().weight(1f),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(referralCodes) { code ->
                            Card(
                                modifier = Modifier.fillMaxWidth(),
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
                                            if (code.isUsed) "Status: USED" else "Status: ACTIVE", 
                                            color = if (code.isUsed) Color.Red else Color.Green,
                                            style = MaterialTheme.typography.bodySmall
                                        )
                                        val date = SimpleDateFormat("MMM dd, yyyy", Locale.getDefault()).format(Date(code.createdAt))
                                        Text("Created: $date", style = MaterialTheme.typography.bodySmall)
                                    }
                                    
                                    if (!code.isUsed) {
                                        IconButton(onClick = {
                                            val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                            val clip = ClipData.newPlainText("Referral Code", code.code)
                                            clipboard.setPrimaryClip(clip)
                                            android.widget.Toast.makeText(context, "Code Copied!", android.widget.Toast.LENGTH_SHORT).show()
                                        }) {
                                            Icon(Icons.Default.ContentCopy, "Copy Code")
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
