package com.aistudio.fitmirror.qwertx.ui.screens

import android.widget.Toast
import androidx.compose.animation.core.*
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.aistudio.fitmirror.qwertx.ui.theme.GoldPrimary
import com.aistudio.fitmirror.qwertx.ui.theme.LuxurySurface
import com.aistudio.fitmirror.qwertx.ui.theme.TealAccent
import com.aistudio.fitmirror.qwertx.ui.theme.TextSecondary
import coil.compose.AsyncImage
import com.aistudio.fitmirror.qwertx.R
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import java.util.Locale
import com.aistudio.fitmirror.qwertx.ui.theme.DeepSpaceBlue

// Data class for Signature details (vectorized)
data class WallSignature(
    val sellerId: String = "",
    val pageId: String = "",
    val signatureUrl: String = "", // backwards-compatibility if needed
    val frameImageUrl: String? = null,
    val tier: String = "standard", // "standard", "vip", "super_vip"
    val createdAt: Any? = null,
    val strokes: List<List<PointF>> = emptyList(), // list of strokes, where each stroke is list of normalized Points
    val storeUrl: String? = null,
    val instagramUrl: String? = null,
    val productImageBase64: String? = null,
    val color: Int = 0xFF111111.toInt(),
    val thickness: Float = 4f
)

@Suppress("UNCHECKED_CAST")
fun parseStrokes(rawStrokes: Any?): List<List<PointF>> {
    if (rawStrokes == null) return emptyList()
    val result = mutableListOf<List<PointF>>()
    try {
        if (rawStrokes is List<*>) {
            for (strokeObj in rawStrokes) {
                if (strokeObj is List<*>) {
                    val strokePoints = mutableListOf<PointF>()
                    for (pointObj in strokeObj) {
                        if (pointObj is Map<*, *>) {
                            val x = (pointObj["x"] as? Number)?.toFloat() ?: 0f
                            val y = (pointObj["y"] as? Number)?.toFloat() ?: 0f
                            strokePoints.add(PointF(x, y))
                        }
                    }
                    if (strokePoints.isNotEmpty()) {
                        result.add(strokePoints)
                    }
                }
            }
        }
    } catch (e: Exception) {
        e.printStackTrace()
    }
    return result
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WallScreen(
    onBack: () -> Unit,
    onNavigateToSign: () -> Unit
) {
    val context = LocalContext.current
    val firestore = FirebaseFirestore.getInstance()
    var signatures by remember { mutableStateOf<List<WallSignature>>(emptyList()) }
    var isLoading by remember { mutableStateOf(true) }
    var activeSignatureForRedirection by remember { mutableStateOf<WallSignature?>(null) }

    val currentLang = Locale.getDefault().language
    val isFarsi = currentLang == "fa"

    // Load signatures from Firestore
    LaunchedEffect(Unit) {
        firestore.collection("wall_signatures")
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .get()
            .addOnSuccessListener { result ->
                val list = result.documents.mapNotNull { doc ->
                    try {
                        val rawStrokes = doc.get("strokes")
                        val strokesList = parseStrokes(rawStrokes)
                        WallSignature(
                            sellerId = doc.getString("sellerId") ?: "",
                            pageId = doc.getString("pageId") ?: "",
                            signatureUrl = doc.getString("signatureUrl") ?: "",
                            frameImageUrl = doc.getString("frameImageUrl"),
                            tier = doc.getString("tier") ?: "standard",
                            createdAt = doc.get("createdAt"),
                            strokes = strokesList,
                            storeUrl = doc.getString("storeUrl"),
                            instagramUrl = doc.getString("instagramUrl"),
                            productImageBase64 = doc.getString("productImageBase64"),
                            color = (doc.getLong("color")?.toInt()) ?: 0xFF111111.toInt(),
                            thickness = (doc.getDouble("thickness")?.toFloat()) ?: 4f
                        )
                    } catch (e: Exception) {
                        null
                    }
                }
                signatures = list
                isLoading = false
            }
            .addOnFailureListener {
                isLoading = false
                signatures = emptyList()
            }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        text = if (isFarsi) "دیوار برندهای wearAi" else "wearAi Founders Wall",
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        color = Color.White
                    )
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                            contentDescription = "Back",
                            tint = Color.White
                        )
                    }
                },
                actions = {
                    IconButton(onClick = onNavigateToSign) {
                        Icon(
                            imageVector = Icons.Default.Add,
                            contentDescription = "Sign Wall",
                            tint = Color.White
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = DeepSpaceBlue // cosmic theme color
                )
            )
        },
        containerColor = DeepSpaceBlue // flat teal green wallColor -> DeepSpaceBlue
    ) { padding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .background(DeepSpaceBlue)
        ) {
            if (isLoading) {
                Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = Alignment.Center
                ) {
                    CircularProgressIndicator(color = GoldPrimary)
                }
            } else {
                // INFINITE ZOOMABLE/PANNABLE CONTAINER
                var scale by remember { mutableStateOf(1f) }
                var offset by remember { mutableStateOf(Offset.Zero) }

                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .pointerInput(Unit) {
                            detectTransformGestures { _, pan, zoom, _ ->
                                scale = (scale * zoom).coerceIn(0.4f, 4.0f)
                                offset += pan
                            }
                        }
                ) {
                    // Generous 2D virtual canvas space: 3000.dp width, 3000.dp height
                    Box(
                        modifier = Modifier
                            .size(3000.dp, 3000.dp)
                            .graphicsLayer(
                                scaleX = scale,
                                scaleY = scale,
                                translationX = offset.x,
                                translationY = offset.y
                            )
                            .background(TealAccent)
                    ) {
                        // Elegant main gold-accented plaque representing the wall's purpose
                        Card(
                            modifier = Modifier
                                .offset(x = 1320.dp, y = 80.dp)
                                .size(360.dp, 80.dp),
                            colors = CardDefaults.cardColors(
                                containerColor = LuxurySurface
                            ),
                            shape = RoundedCornerShape(8.dp),
                            border = BorderStroke(2.dp, GoldPrimary)
                        ) {
                            Box(
                                modifier = Modifier.fillMaxSize(),
                                contentAlignment = Alignment.Center
                            ) {
                                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                    Text(
                                        text = if (isFarsi) "دیوار برندهای wearAi" else "wearAi Founders Wall",
                                        color = GoldPrimary,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 18.sp
                                    )
                                    Text(
                                        text = if (isFarsi) "امضای بی‌نهایت برداری" else "Infinite Quality Vector Signatures",
                                        color = Color.White.copy(alpha = 0.7f),
                                        fontSize = 12.sp
                                    )
                                }
                            }
                        }

                        // Staggered layout configuration
                        val columns = 8
                        val colWidth = 280.dp
                        val rowHeight = 240.dp
                        val startX = 200.dp
                        val startY = 220.dp

                        // Display existing user signatures first (ordered: standard -> vip -> super_vip)
                        // This makes Billboards draw LAST, keeping them on top of other frames.
                        val orderedSignatures = remember(signatures) {
                            signatures.sortedWith(compareBy {
                                when (it.tier) {
                                    "standard" -> 1
                                    "vip" -> 2
                                    "super_vip" -> 3
                                    else -> 4
                                }
                            })
                        }

                        // We render dynamic frames
                        orderedSignatures.forEachIndexed { index, sig ->
                            val col = index % columns
                            val row = index / columns

                            val rotationOffset = remember(index) { ((index * 7) % 11 - 5).toFloat() } // -5 to +5 degrees
                            val jitterX = remember(index) { ((index * 13) % 40 - 20).dp }
                            val jitterY = remember(index) { ((index * 17) % 30 - 15).dp }

                            val cardX = startX + (col * colWidth.value).dp + jitterX
                            val cardY = startY + (row * rowHeight.value).dp + jitterY

                            Box(
                                modifier = Modifier
                                    .offset(x = cardX, y = cardY)
                                    .rotate(rotationOffset)
                                    .clickable {
                                        activeSignatureForRedirection = sig
                                    }
                            ) {
                                SignatureFrameCard(
                                    signature = sig
                                )
                            }
                        }

                        // Render some beautiful empty placeholder spots starting after the active ones
                        val basePlaceholderCount = 12
                        val totalSlots = maxOf(basePlaceholderCount, orderedSignatures.size + 6)
                        val placeholdersRange = orderedSignatures.size until totalSlots

                        placeholdersRange.forEach { index ->
                            val col = index % columns
                            val row = index / columns

                            val rotationOffset = remember(index) { ((index * 5) % 9 - 4).toFloat() }
                            val jitterX = remember(index) { ((index * 11) % 30 - 15).dp }
                            val jitterY = remember(index) { ((index * 19) % 24 - 12).dp }

                            val cardX = startX + (col * colWidth.value).dp + jitterX
                            val cardY = startY + (row * rowHeight.value).dp + jitterY

                            Box(
                                modifier = Modifier
                                    .offset(x = cardX, y = cardY)
                                    .rotate(rotationOffset)
                            ) {
                                Card(
                                    modifier = Modifier.size(160.dp, 110.dp),
                                    colors = CardDefaults.cardColors(
                                        containerColor = Color.White.copy(alpha = 0.08f)
                                    ),
                                    shape = RoundedCornerShape(8.dp),
                                    border = BorderStroke(1.5.dp, GoldPrimary.copy(alpha = 0.3f))
                                ) {
                                    Box(
                                        modifier = Modifier.fillMaxSize(),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = if (isFarsi) "محل امضای شما" else "Your Brand Here",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = Color.White.copy(alpha = 0.4f),
                                            textAlign = TextAlign.Center
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (activeSignatureForRedirection != null) {
        val sig = activeSignatureForRedirection!!
        val uriHandler = LocalUriHandler.current

        AlertDialog(
            onDismissRequest = { activeSignatureForRedirection = null },
            title = {
                Text(
                    text = if (isFarsi) "انتخاب مقصد ارتباطی" else "Choose Redirection Target",
                    fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth()
                )
            },
            text = {
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text(
                        text = if (isFarsi)
                            "برای مشاهده اطلاعات ${sig.pageId} یکی از گزینه‌های زیر را انتخاب کنید:"
                            else "Select one of the options below to connect with ${sig.pageId}:",
                        style = MaterialTheme.typography.bodyMedium,
                        textAlign = TextAlign.Center
                    )

                    // Button 1: Instagram (always available, formats page ID if instagramUrl is empty)
                    Button(
                        onClick = {
                            val targetUrl = if (!sig.instagramUrl.isNullOrBlank()) {
                                sig.instagramUrl
                            } else {
                                "https://instagram.com/${sig.pageId.removePrefix("@")}"
                            }
                            try {
                                val builder = androidx.browser.customtabs.CustomTabsIntent.Builder()
                                val customTabsIntent = builder.build()
                                customTabsIntent.launchUrl(context, android.net.Uri.parse(targetUrl))
                            } catch (e: Exception) {
                                try {
                                    uriHandler.openUri(targetUrl)
                                } catch (e2: Exception) {
                                    Toast.makeText(context, "Cannot open: $targetUrl", Toast.LENGTH_SHORT).show()
                                }
                            }
                            activeSignatureForRedirection = null
                        },
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFE1306C)) // Instagram Pink-Red
                    ) {
                        Text(text = if (isFarsi) "پیج اینستاگرام" else "Instagram Page")
                    }

                    // Button 2: Website (only if provided)
                    if (!sig.storeUrl.isNullOrBlank()) {
                        Button(
                            onClick = {
                                try {
                                    val builder = androidx.browser.customtabs.CustomTabsIntent.Builder()
                                    val customTabsIntent = builder.build()
                                    customTabsIntent.launchUrl(context, android.net.Uri.parse(sig.storeUrl))
                                } catch (e: Exception) {
                                    try {
                                        uriHandler.openUri(sig.storeUrl)
                                    } catch (e2: Exception) {
                                        Toast.makeText(context, "Cannot open: ${sig.storeUrl}", Toast.LENGTH_SHORT).show()
                                    }
                                }
                                activeSignatureForRedirection = null
                            },
                            modifier = Modifier.fillMaxWidth(),
                            colors = ButtonDefaults.buttonColors(containerColor = TealAccent)
                        ) {
                            Text(text = if (isFarsi) "وب‌سایت رسمی" else "Official Website")
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { activeSignatureForRedirection = null }) {
                    Text(text = if (isFarsi) "بستن" else "Close", color = TextSecondary)
                }
            }
        )
    }
}

@Composable
fun SignatureFrameCard(
    signature: WallSignature,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val isStandard = signature.tier == "standard"
    val isVip = signature.tier == "vip"
    val isSuperVip = signature.tier == "super_vip"

    // Card frame sizes according to tiers
    val cardSize = when {
        isSuperVip -> DpSize(320.dp, 220.dp) // Royal Billboard (Huge!)
        isVip -> DpSize(192.dp, 132.dp)      // Icon Gold (1.2x bigger)
        else -> DpSize(160.dp, 110.dp)       // Standard FISKBO
    }

    // Website Link redirection
    val uriHandler = LocalUriHandler.current
    val clickableModifier = if (isSuperVip && !signature.storeUrl.isNullOrBlank()) {
        Modifier.clickable {
            try {
                val builder = androidx.browser.customtabs.CustomTabsIntent.Builder()
                val customTabsIntent = builder.build()
                customTabsIntent.launchUrl(context, android.net.Uri.parse(signature.storeUrl))
            } catch (e: Exception) {
                try {
                    uriHandler.openUri(signature.storeUrl)
                } catch (e2: Exception) {
                    Toast.makeText(context, "Cannot open link: ${signature.storeUrl}", Toast.LENGTH_SHORT).show()
                }
            }
        }
    } else {
        Modifier
    }

    // Pulse pulse heartbeat animation for Tier 3 Royal Billboard
    val infiniteTransition = rememberInfiniteTransition(label = "pulse")
    val pulseScale by if (isSuperVip) {
        infiniteTransition.animateFloat(
            initialValue = 0.98f,
            targetValue = 1.02f,
            animationSpec = infiniteRepeatable(
                animation = tween(1200, easing = FastOutSlowInEasing),
                repeatMode = RepeatMode.Reverse
            ),
            label = "scale"
        )
    } else {
        remember { mutableStateOf(1.0f) }
    }

    val finalModifier = modifier
        .size(cardSize)
        .graphicsLayer(
            scaleX = pulseScale,
            scaleY = pulseScale
        )
        .shadow(
            elevation = when {
                isSuperVip -> 16.dp
                isVip -> 8.dp
                else -> 4.dp
            },
            shape = RoundedCornerShape(8.dp)
        )
        .then(clickableModifier)

    // Fiskbo Style Frame Drawing
    Box(
        modifier = finalModifier
            .background(Color.White, RoundedCornerShape(8.dp))
            .border(
                border = BorderStroke(
                    width = if (isSuperVip) 12.dp else if (isVip) 8.dp else 6.dp,
                    color = Color.White
                ),
                shape = RoundedCornerShape(8.dp)
            )
    ) {
        // Inner Fine Bevel/Line
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(if (isSuperVip) 12.dp else if (isVip) 8.dp else 6.dp)
                .background(Color(0xFFFBFBFA))
                .border(
                    border = BorderStroke(
                        width = if (isSuperVip) 3.1.dp else if (isVip) 2.dp else 1.dp,
                        color = when {
                            isSuperVip -> GoldPrimary // Royal Gold inner border
                            isVip -> GoldPrimary      // Icon Gold inner border
                            else -> Color(0xFFE2E2E1)       // Fiskbo grey border
                        }
                    )
                )
        ) {
            // Gold nail on top for VIP ($1000) and Billboard ($10000)
            if (isVip || isSuperVip) {
                Box(
                    modifier = Modifier
                        .size(10.dp)
                        .clip(CircleShape)
                        .background(
                            brush = androidx.compose.ui.graphics.Brush.radialGradient(
                                colors = listOf(Color(0xFFFFF2B2), GoldPrimary)
                            )
                        )
                        .align(Alignment.TopCenter)
                        .offset(y = (-5).dp)
                )
            }

            // Real-time crisp rendering of vector strokes
            if (signature.strokes.isNotEmpty()) {
                androidx.compose.foundation.Canvas(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(horizontal = 14.dp, vertical = 14.dp)
                ) {
                    val w = size.width
                    val h = size.height

                    signature.strokes.forEach { stroke ->
                        if (stroke.size >= 2) {
                            val path = Path()
                            path.moveTo(stroke[0].x * w, stroke[0].y * h)
                            for (i in 1 until stroke.size) {
                                val p0 = stroke[i - 1]
                                val p1 = stroke[i]
                                val xc = ((p0.x + p1.x) / 2) * w
                                val yc = ((p0.y + p1.y) / 2) * h
                                path.quadraticTo(p0.x * w, p0.y * h, xc, yc)
                            }
                            path.lineTo(stroke.last().x * w, stroke.last().y * h)

                            drawPath(
                                path = path,
                                color = Color(signature.color.takeIf { it != 0 } ?: 0xFF111111.toInt()),
                                style = Stroke(
                                    width = (signature.thickness.takeIf { it > 0f } ?: 4f) * density,
                                    cap = StrokeCap.Round,
                                    join = StrokeJoin.Round
                                )
                            )
                        } else if (stroke.size == 1) {
                            drawCircle(
                                color = Color(signature.color.takeIf { it != 0 } ?: 0xFF111111.toInt()),
                                radius = ((signature.thickness.takeIf { it > 0f } ?: 4f) * density) / 2f,
                                center = Offset(stroke[0].x * w, stroke[0].y * h)
                            )
                        }
                    }
                }
            } else {
                // Beautiful Cursive System Handwriting Style Backup Signature
                val signatureName = signature.pageId.removePrefix("@").replace("_", " ").replace(".", " ")
                    .split(" ")
                    .joinToString(" ") { it.replaceFirstChar { char -> char.uppercase() } }
                Text(
                    text = signatureName,
                    fontFamily = androidx.compose.ui.text.font.FontFamily.Cursive,
                    fontSize = if (isSuperVip) 32.sp else 22.sp,
                    fontWeight = FontWeight.Bold,
                    fontStyle = androidx.compose.ui.text.font.FontStyle.Italic,
                    color = Color(0xFF2C2C2C),
                    textAlign = TextAlign.Center,
                    modifier = Modifier
                        .align(Alignment.Center)
                        .padding(horizontal = 8.dp)
                        .rotate(-6f)
                )
            }

            // Displays page ID brand label at bottom center
            Text(
                text = signature.pageId.ifEmpty { "@anonymous" },
                style = MaterialTheme.typography.labelSmall.copy(
                    fontSize = if (isSuperVip) 11.sp else 9.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 0.5.sp
                ),
                color = if (isVip || isSuperVip) GoldPrimary else TextSecondary,
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 4.dp),
                maxLines = 1
            )

            // Crown or Diamond premium badge for Gold / Billboard
            if (isVip || isSuperVip) {
                Box(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(4.dp)
                        .background(GoldPrimary, RoundedCornerShape(4.dp))
                        .padding(horizontal = 4.dp, vertical = 2.dp)
                ) {
                    Text(
                        text = if (isSuperVip) "💎 BILLBOARD" else "👑 ICON",
                        fontSize = 7.sp,
                        color = Color.White,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }
    }
}
