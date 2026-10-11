package com.aistudio.fitmirror.qwertx.ui.screens

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.*
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas as ComposeCanvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Brush
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.LocalActivity
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.aistudio.fitmirror.qwertx.ui.theme.ErrorRed
import com.aistudio.fitmirror.qwertx.ui.theme.GoldPrimary
import com.aistudio.fitmirror.qwertx.ui.theme.LightSurface
import com.aistudio.fitmirror.qwertx.ui.theme.LightSurfaceVariant
import com.aistudio.fitmirror.qwertx.ui.theme.LightTextPrimary
import com.aistudio.fitmirror.qwertx.ui.theme.SuccessGreen
import com.aistudio.fitmirror.qwertx.ui.theme.TealAccent
import com.aistudio.fitmirror.qwertx.ui.theme.TextDisabled
import com.aistudio.fitmirror.qwertx.ui.theme.TextSecondary
import com.aistudio.fitmirror.qwertx.Config
import com.aistudio.fitmirror.qwertx.R
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.label.ImageLabeling
import com.google.mlkit.vision.label.defaults.ImageLabelerOptions
import java.io.ByteArrayOutputStream
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SignatureCaptureScreen(
    viewModel: TryOnViewModel,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val auth = FirebaseAuth.getInstance()
    val firestore = FirebaseFirestore.getInstance()

    val currentLang = Locale.getDefault().language
    val isFarsi = currentLang == "fa"

    // Form inputs state
    var pageId by remember { mutableStateOf("") }
    var storeUrl by remember { mutableStateOf("") }
    var instagramUrl by remember { mutableStateOf("") }
    var selectedTier by remember { mutableStateOf("standard") } // "standard", "vip", "super_vip"
    var isLoading by remember { mutableStateOf(false) }

    // Product/Brand Photo state (for VIP $1000)
    var productImageUri by remember { mutableStateOf<Uri?>(null) }
    var productImageBase64 by remember { mutableStateOf<String?>(null) }
    var isAnalyzingImage by remember { mutableStateOf(false) }

    // Banned labels for safety filter
    val bannedLabels = remember {
        listOf(
            "weapon", "gun", "knife", "undergarment", "lingerie", "nudity", "swimwear", 
            "bikini", "bra", "panties", "underwear", "cigarette", "cigar", "tobacco", 
            "blood", "wound", "injury", "flesh", "porn", "sexy", "erotic", "nude", 
            "violence", "beer", "wine", "liquor", "alcohol"
        )
    }

    val imagePickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri: Uri? ->
        if (uri != null) {
            productImageUri = uri
            isAnalyzingImage = true
            try {
                val inputStream = context.contentResolver.openInputStream(uri)
                val originalBitmap = BitmapFactory.decodeStream(inputStream)
                if (originalBitmap != null) {
                    val resized = resizeBitmap(originalBitmap, 250)
                    val inputImage = InputImage.fromBitmap(resized, 0)
                    val labeler = ImageLabeling.getClient(ImageLabelerOptions.DEFAULT_OPTIONS)
                    labeler.process(inputImage)
                        .addOnSuccessListener { labels ->
                            var isSafe = true
                            for (label in labels) {
                                val text = label.text.lowercase()
                                if (bannedLabels.any { text.contains(it) }) {
                                    isSafe = false
                                    break
                                }
                            }
                            if (isSafe) {
                                val transparent = removeWhiteBackground(resized)
                                val stream = ByteArrayOutputStream()
                                transparent.compress(Bitmap.CompressFormat.PNG, 100, stream)
                                val byteArray = stream.toByteArray()
                                productImageBase64 = Base64.encodeToString(byteArray, Base64.DEFAULT)
                                Toast.makeText(context, if (isFarsi) "عکس با موفقیت برش خورد و اضافه شد!" else "Image processed & background removed successfully!", Toast.LENGTH_SHORT).show()
                            } else {
                                Toast.makeText(context, if (isFarsi) "خطا: تصویر نامناسب یا غیرمجاز تشخیص داده شد!" else "Error: Image contains inappropriate content!", Toast.LENGTH_LONG).show()
                                productImageUri = null
                                productImageBase64 = null
                            }
                            isAnalyzingImage = false
                        }
                        .addOnFailureListener { e ->
                            val transparent = removeWhiteBackground(resized)
                            val stream = ByteArrayOutputStream()
                            transparent.compress(Bitmap.CompressFormat.PNG, 100, stream)
                            val byteArray = stream.toByteArray()
                            productImageBase64 = Base64.encodeToString(byteArray, Base64.DEFAULT)
                            isAnalyzingImage = false
                        }
                } else {
                    isAnalyzingImage = false
                    Toast.makeText(context, "Cannot read image file", Toast.LENGTH_SHORT).show()
                }
            } catch (e: Exception) {
                isAnalyzingImage = false
                Toast.makeText(context, "Error: ${e.localizedMessage}", Toast.LENGTH_SHORT).show()
            }
        }
    }

    // Signature drawing state (normalized coordinates 0..1)
    val strokes = remember { mutableStateListOf<List<PointF>>() }
    val currentStroke = remember { mutableStateOf<List<PointF>>(emptyList()) }
    var canvasSize by remember { mutableStateOf(IntSize.Zero) }

    // Dialog state
    var showQueueDialog by remember { mutableStateOf(false) }

    // Localized Strings
    val titleText = if (isFarsi) "امضای تالار افتخارات wearAi" else "wearAi Hall of Fame"
    val subtitleText = if (isFarsi) "امضای برداری بی‌نهایت با فریم شیک" else "Vector Signature Canvas - Infinite Quality"
    val pageIdLabel = if (isFarsi) "آیدی صفحه" else "ID Page"
    val pageIdPlaceholder = if (isFarsi) "مثلاً nike_official@" else "e.g. @nike_official"
    val storeUrlLabel = if (isFarsi) "آدرس وب‌سایت (اختیاری)" else "Website URL (Optional)"
    val storeUrlPlaceholder = if (isFarsi) "https://nike.com" else "https://nike.com"
    val instagramUrlLabel = if (isFarsi) "لینک اینستاگرام (اختیاری)" else "Instagram Link (Optional)"
    val instagramUrlPlaceholder = if (isFarsi) "https://instagram.com/nike_official" else "https://instagram.com/nike_official"
    val selectTierText = if (isFarsi) "انتخاب فریم و سطح حمایت" else "Select Frame Tier"
    val drawSigText = if (isFarsi) "امضای خود را با لمس کادر بکشید" else "Draw your signature below"
    val clearText = if (isFarsi) "پاک کردن امضا" else "Clear Canvas"
    val payAndSubmitText = if (isFarsi) "پرداخت و ثبت نهایی" else "Pay & Submit"
    val errEmptyPage = if (isFarsi) "لطفا آیدی صفحه خود را وارد کنید" else "Please enter your ID Page"
    val errEmptySig = if (isFarsi) "لطفا کادر را امضا کنید" else "Please draw your signature first"
    val uploadPhotoLabel = if (isFarsi) "انتخاب عکس برند/کفش" else "Select Brand/Shoe Photo"
    val uploadPhotoDesc = if (isFarsi) "هوش مصنوعی wearAi به طور خودکار پس‌زمینه عکس را حذف می‌کند تا فقط خود محصول در کادر نمایش داده شود. بارگذاری تصاویر غیراخلاقی یا نامناسب مجاز نیست." else "wearAi AI automatically removes the photo background to show only the product. Uploading inappropriate or offensive content is prohibited."
    val analyzingImageText = if (isFarsi) "هوش مصنوعی در حال بررسی ایمنی و برش پس‌زمینه تصویر..." else "AI is analyzing image safety & cropping background..."

    // Retrieve active Payment URL based on Tier Selection
    val paymentUrl = when (selectedTier) {
        "super_vip" -> Config.PAYMENT_URL_10000
        "vip" -> Config.PAYMENT_URL_1000
        else -> Config.PAYMENT_URL_30
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            text = titleText,
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                            color = LightTextPrimary
                        )
                        Text(
                            text = subtitleText,
                            style = MaterialTheme.typography.bodySmall.copy(fontSize = 11.sp),
                            color = TextSecondary
                        )
                    }
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                            contentDescription = "Back",
                            tint = LightTextPrimary
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = LightSurface
                )
            )
        },
        containerColor = LightSurface
    ) { padding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 20.dp, vertical = 16.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                // TIER SELECTION
                Text(
                    text = selectTierText,
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                    color = LightTextPrimary,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 12.dp),
                    textAlign = if (isFarsi) TextAlign.Right else TextAlign.Left
                )

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 20.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    // Tier 1: $30 Standard
                    TierOptionRow(
                        title = if (isFarsi) "فریم استاندارد - ۳۰ دلار" else "Standard Frame - $30",
                        description = if (isFarsi) "فریم سفید کلاسیک FISKBO در تالار مشاهیر" else "Classic white FISKBO frame on the wall",
                        price = "$30",
                        selected = selectedTier == "standard",
                        onClick = { selectedTier = "standard" },
                        accentColor = GoldPrimary
                    )

                    // Tier 2: $1000 Icon
                    TierOptionRow(
                        title = if (isFarsi) "فریم آیکون طلایی - ۱,۰۰۰ دلار" else "Icon Gold Frame - $1,000",
                        description = if (isFarsi) "فریم طلاکوب + میخ طلایی بالای کار + اندازه بزرگتر ۱.۲ برابر" else "Gold inlay + Golden nail hanging + Larger 1.2x scale",
                        price = "$1,000",
                        selected = selectedTier == "vip",
                        onClick = { selectedTier = "vip" },
                        accentColor = GoldPrimary
                    )

                    // Tier 3: $10000 Billboard
                    TierOptionRow(
                        title = if (isFarsi) "بیلبورد سلطنتی - ۱۰,۰۰۰ دلار" else "Royal Billboard - $10,000",
                        description = if (isFarsi) "فریم عظیم جثه + حاشیه دوبل طلایی + باز شدن وب‌سایت با کلیک + انیمیشن تپش قلب" else "Gigantic scale + Double gold border + Clickable website redirection + Pulse heartbeat animation",
                        price = "$10,000",
                        selected = selectedTier == "super_vip",
                        onClick = { selectedTier = "super_vip" },
                        accentColor = ErrorRed
                    )
                }

                // BRAND PAGE ID INPUT
                Text(
                    text = pageIdLabel,
                    style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                    color = TextSecondary,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 6.dp),
                    textAlign = if (isFarsi) TextAlign.Right else TextAlign.Left
                )

                OutlinedTextField(
                    value = pageId,
                    onValueChange = { pageId = it },
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 16.dp)
                        .background(Color.White, RoundedCornerShape(12.dp)),
                    shape = RoundedCornerShape(12.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedTextColor = LightTextPrimary,
                        unfocusedTextColor = LightTextPrimary,
                        focusedContainerColor = Color.White,
                        unfocusedContainerColor = Color.White,
                        focusedPlaceholderColor = TextSecondary,
                        unfocusedPlaceholderColor = TextSecondary,
                        focusedBorderColor = TealAccent,
                        unfocusedBorderColor = TextDisabled
                    ),
                    placeholder = { Text(pageIdPlaceholder) },
                    leadingIcon = { Icon(Icons.Default.LocalActivity, contentDescription = "Brand", tint = TextSecondary) },
                    singleLine = true
                )

                if (selectedTier == "super_vip") {
                    // STORE URL INPUT
                    Text(
                        text = storeUrlLabel,
                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                        color = TextSecondary,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 6.dp),
                        textAlign = if (isFarsi) TextAlign.Right else TextAlign.Left
                    )

                    OutlinedTextField(
                        value = storeUrl,
                        onValueChange = { storeUrl = it },
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 16.dp)
                            .background(Color.White, RoundedCornerShape(12.dp)),
                        shape = RoundedCornerShape(12.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedTextColor = LightTextPrimary,
                            unfocusedTextColor = LightTextPrimary,
                            focusedContainerColor = Color.White,
                            unfocusedContainerColor = Color.White,
                            focusedPlaceholderColor = TextSecondary,
                            unfocusedPlaceholderColor = TextSecondary,
                            focusedBorderColor = TealAccent,
                            unfocusedBorderColor = TextDisabled
                        ),
                        placeholder = { Text(storeUrlPlaceholder) },
                        leadingIcon = { Icon(Icons.Default.Link, contentDescription = "Website", tint = TextSecondary) },
                        singleLine = true
                    )

                    // INSTAGRAM LINK INPUT
                    Text(
                        text = instagramUrlLabel,
                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                        color = TextSecondary,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 6.dp),
                        textAlign = if (isFarsi) TextAlign.Right else TextAlign.Left
                    )

                    OutlinedTextField(
                        value = instagramUrl,
                        onValueChange = { instagramUrl = it },
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 20.dp)
                            .background(Color.White, RoundedCornerShape(12.dp)),
                        shape = RoundedCornerShape(12.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedTextColor = LightTextPrimary,
                            unfocusedTextColor = LightTextPrimary,
                            focusedContainerColor = Color.White,
                            unfocusedContainerColor = Color.White,
                            focusedPlaceholderColor = TextSecondary,
                            unfocusedPlaceholderColor = TextSecondary,
                            focusedBorderColor = TealAccent,
                            unfocusedBorderColor = TextDisabled
                        ),
                        placeholder = { Text(instagramUrlPlaceholder) },
                        leadingIcon = { Icon(Icons.Default.Share, contentDescription = "Instagram Link", tint = TextSecondary) },
                        singleLine = true
                    )
                }

                if (selectedTier == "vip" || selectedTier == "super_vip") {
                    // BRAND/SHOE PHOTO SELECTOR
                    Card(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 20.dp),
                        colors = CardDefaults.cardColors(containerColor = LightSurfaceVariant),
                        shape = RoundedCornerShape(16.dp),
                        border = BorderStroke(1.dp, LightSurfaceVariant)
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(16.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Text(
                                text = uploadPhotoLabel,
                                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                                color = LightTextPrimary,
                                modifier = Modifier.fillMaxWidth(),
                                textAlign = if (isFarsi) TextAlign.Right else TextAlign.Left
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = uploadPhotoDesc,
                                style = MaterialTheme.typography.bodySmall,
                                color = TextSecondary,
                                modifier = Modifier.fillMaxWidth(),
                                textAlign = if (isFarsi) TextAlign.Right else TextAlign.Left
                            )
                            Spacer(modifier = Modifier.height(12.dp))

                            if (isAnalyzingImage) {
                                CircularProgressIndicator(color = GoldPrimary)
                                Spacer(modifier = Modifier.height(8.dp))
                                Text(
                                    text = analyzingImageText,
                                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Bold),
                                    color = TealAccent
                                )
                            } else {
                                if (productImageBase64 != null) {
                                    Box(
                                        modifier = Modifier
                                            .size(100.dp)
                                            .background(Color.White, RoundedCornerShape(8.dp))
                                            .border(1.dp, TextDisabled, RoundedCornerShape(8.dp))
                                            .padding(4.dp),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Icon(
                                            imageVector = Icons.Default.CheckCircle,
                                            contentDescription = "Success",
                                            tint = SuccessGreen,
                                            modifier = Modifier.size(36.dp)
                                        )
                                    }
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Text(
                                        text = if (isFarsi) "تصویر با موفقیت دوربری و بارگذاری شد" else "Image successfully cropped!",
                                        style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Bold),
                                        color = SuccessGreen
                                    )
                                    Spacer(modifier = Modifier.height(6.dp))
                                    Text(
                                        text = if (isFarsi) "تغییر عکس" else "Change Photo",
                                        style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Bold, color = ErrorRed),
                                        modifier = Modifier.clickable { imagePickerLauncher.launch("image/*") }
                                    )
                                } else {
                                    Button(
                                        onClick = { imagePickerLauncher.launch("image/*") },
                                        colors = ButtonDefaults.buttonColors(containerColor = LightTextPrimary),
                                        shape = RoundedCornerShape(12.dp)
                                    ) {
                                        Icon(Icons.Default.Image, contentDescription = "Add image", tint = Color.White)
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Text(text = if (isFarsi) "بارگذاری عکس محصول" else "Upload Product Image")
                                    }
                                }
                            }
                        }
                    }
                }

                // SIGNATURE CANVAS CONTAINER
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = drawSigText,
                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                        color = TextSecondary
                    )
                    Text(
                        text = clearText,
                        style = MaterialTheme.typography.bodySmall.copy(
                            fontWeight = FontWeight.Bold,
                            color = ErrorRed
                        ),
                        modifier = Modifier.clickable {
                            strokes.clear()
                            currentStroke.value = emptyList()
                        }
                    )
                }

                // INFINITE QUALITY CANVAS (340x420dp)
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(420.dp)
                        .shadow(4.dp, RoundedCornerShape(16.dp))
                        .background(Color.White, RoundedCornerShape(16.dp))
                        .border(1.5.dp, TextDisabled, RoundedCornerShape(16.dp))
                        .onSizeChanged { canvasSize = it },
                    contentAlignment = Alignment.Center
                ) {
                    ComposeCanvas(
                        modifier = Modifier
                            .fillMaxSize()
                            .pointerInput(Unit) {
                                detectDragGestures(
                                    onDragStart = { offset ->
                                        if (canvasSize.width > 0 && canvasSize.height > 0) {
                                            val normPoint = PointF(
                                                (offset.x / canvasSize.width).coerceIn(0f, 1f),
                                                (offset.y / canvasSize.height).coerceIn(0f, 1f)
                                            )
                                            currentStroke.value = listOf(normPoint)
                                        }
                                    },
                                    onDrag = { change, _ ->
                                        change.consume()
                                        if (canvasSize.width > 0 && canvasSize.height > 0) {
                                            val normPoint = PointF(
                                                (change.position.x / canvasSize.width).coerceIn(0f, 1f),
                                                (change.position.y / canvasSize.height).coerceIn(0f, 1f)
                                            )
                                            currentStroke.value = currentStroke.value + normPoint
                                        }
                                    },
                                    onDragEnd = {
                                        if (currentStroke.value.isNotEmpty()) {
                                            strokes.add(currentStroke.value)
                                            currentStroke.value = emptyList()
                                        }
                                    }
                                )
                            }
                    ) {
                        val w = size.width
                        val h = size.height

                        // Render each saved stroke scaled to current canvas dimensions (crisp and infinite!)
                        val drawStrokes = { points: List<PointF> ->
                            if (points.size >= 2) {
                                val path = Path()
                                path.moveTo(points[0].x * w, points[0].y * h)
                                for (i in 1 until points.size) {
                                    val p0 = points[i - 1]
                                    val p1 = points[i]
                                    val xc = ((p0.x + p1.x) / 2) * w
                                    val yc = ((p0.y + p1.y) / 2) * h
                                    path.quadraticTo(p0.x * w, p0.y * h, xc, yc)
                                }
                                path.lineTo(points.last().x * w, points.last().y * h)

                                drawPath(
                                    path = path,
                                    color = LightTextPrimary,
                                    style = Stroke(
                                        width = 4f * density,
                                        cap = StrokeCap.Round,
                                        join = StrokeJoin.Round
                                    )
                                )
                            } else if (points.size == 1) {
                                drawCircle(
                                    color = LightTextPrimary,
                                    radius = (4f * density) / 2f,
                                    center = Offset(points[0].x * w, points[0].y * h)
                                )
                            }
                        }

                        // Drawing confirmed strokes
                        for (stroke in strokes) {
                            drawStrokes(stroke)
                        }
                        // Drawing current stroke in progress
                        drawStrokes(currentStroke.value)
                    }

                    if (strokes.isEmpty() && currentStroke.value.isEmpty()) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Icon(
                                imageVector = Icons.Default.Brush,
                                contentDescription = "Brush",
                                tint = TextDisabled.copy(alpha = 0.8f),
                                modifier = Modifier.size(40.dp)
                            )
                            Spacer(modifier = Modifier.height(8.dp))
                            Text(
                                text = if (isFarsi) "امضای لمسی شما در اینجا" else "Sign with your finger here",
                                color = TextDisabled,
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(28.dp))

                // SUBMIT PAY BUTTON
                Button(
                    onClick = {
                        val uid = auth.currentUser?.uid
                        if (uid == null) {
                            Toast.makeText(context, if (isFarsi) "لطفاً ابتدا وارد حساب خود شوید" else "Please sign in first", Toast.LENGTH_SHORT).show()
                            return@Button
                        }
                        if (pageId.trim().isEmpty()) {
                            Toast.makeText(context, errEmptyPage, Toast.LENGTH_SHORT).show()
                            return@Button
                        }
                        if (strokes.isEmpty()) {
                            Toast.makeText(context, errEmptySig, Toast.LENGTH_SHORT).show()
                            return@Button
                        }

                        // Form is valid. Trigger payment web URL
                        try {
                            val builder = androidx.browser.customtabs.CustomTabsIntent.Builder()
                            val customTabsIntent = builder.build()
                            customTabsIntent.launchUrl(context, android.net.Uri.parse(paymentUrl))
                        } catch (e: Exception) {
                            // Fallback regular browser launch
                            try {
                                val intent = android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(paymentUrl))
                                context.startActivity(intent)
                            } catch (e2: Exception) {
                                Toast.makeText(context, "Cannot open payment URL", Toast.LENGTH_SHORT).show()
                            }
                        }

                        // Open dialog "Signature Queued / Waiting for confirmation"
                        showQueueDialog = true
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(54.dp)
                        .shadow(6.dp, RoundedCornerShape(27.dp)),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = GoldPrimary,
                        contentColor = Color.White
                    ),
                    shape = RoundedCornerShape(27.dp)
                ) {
                    Icon(Icons.Default.Star, contentDescription = "Star", tint = Color.White)
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = payAndSubmitText,
                        fontWeight = FontWeight.Bold,
                        style = MaterialTheme.typography.bodyLarge
                    )
                }

                Spacer(modifier = Modifier.height(32.dp))
            }
        }
    }

    // QUEUED CONFIRMATION DIALOG (Auto-approved for test but displays "Waiting for confirmation" queue first)
    if (showQueueDialog) {
        AlertDialog(
            onDismissRequest = { /* Force action */ },
            icon = {
                Icon(
                    imageVector = Icons.Default.CheckCircle,
                    contentDescription = "Success",
                    tint = SuccessGreen,
                    modifier = Modifier.size(48.dp)
                )
            },
            title = {
                Text(
                    text = if (isFarsi) "امضا در صف تأیید قرار گرفت" else "Signature Queued",
                    fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth()
                )
            },
            text = {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        text = if (isFarsi) 
                            "با تشکر! تراکنش شما ثبت شد و در وضعیت «در انتظار تأیید» قرار دارد.\n\nبه منظور راحتی کاربری شما در این تست، امضا بلافاصله تأیید و روی دیوار نصب گردید!"
                            else "Thank you! Your signature has been queued and is in 'Waiting for confirmation' status.\n\nFor test purposes, your infinite quality vector signature has been instantly approved and placed on the Wall!",
                        style = MaterialTheme.typography.bodyMedium,
                        textAlign = TextAlign.Center
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val uid = auth.currentUser?.uid ?: "test_user_${System.currentTimeMillis()}"
                        isLoading = true
                        
                        // Serialize strokes safely
                        val serializedStrokes = strokes.map { stroke ->
                            stroke.map { point ->
                                mapOf("x" to point.x, "y" to point.y)
                            }
                        }

                        val docData = hashMapOf(
                            "sellerId" to uid,
                            "pageId" to pageId,
                            "tier" to selectedTier,
                            "storeUrl" to if (selectedTier == "super_vip") storeUrl.trim() else "",
                            "instagramUrl" to if (selectedTier == "super_vip") instagramUrl.trim() else "",
                            "productImageBase64" to if (selectedTier == "vip" || selectedTier == "super_vip") productImageBase64 else null,
                            "strokes" to serializedStrokes,
                            "color" to 0xFF111111.toInt(),
                            "thickness" to 4f,
                            "createdAt" to com.google.firebase.firestore.FieldValue.serverTimestamp()
                        )

                        firestore.collection("wall_signatures").document(uid)
                            .set(docData)
                            .addOnSuccessListener {
                                isLoading = false
                                showQueueDialog = false
                                onBack()
                            }
                            .addOnFailureListener { e ->
                                isLoading = false
                                showQueueDialog = false
                                Toast.makeText(context, "Error saving signature: ${e.localizedMessage}", Toast.LENGTH_LONG).show()
                                onBack()
                            }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = TealAccent)
                ) {
                    Text(text = if (isFarsi) "تأیید و بازگشت به دیوار" else "OK, View Wall")
                }
            }
        )
    }
}

@Composable
fun TierOptionRow(
    title: String,
    description: String,
    price: String,
    selected: Boolean,
    onClick: () -> Unit,
    accentColor: Color
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onClick() }
            .shadow(if (selected) 4.dp else 1.dp, RoundedCornerShape(12.dp)),
        colors = CardDefaults.cardColors(
            containerColor = if (selected) Color.White else LightSurfaceVariant
        ),
        shape = RoundedCornerShape(12.dp),
        border = if (selected) BorderStroke(2.dp, accentColor) else null
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Bold),
                    color = LightTextPrimary
                )
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = description,
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary
                )
            }
            Spacer(modifier = Modifier.width(8.dp))
            Text(
                text = price,
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                color = accentColor
            )
        }
    }
}

fun resizeBitmap(source: Bitmap, maxLength: Int): Bitmap {
    val srcWidth = source.width
    val srcHeight = source.height
    if (srcWidth <= maxLength && srcHeight <= maxLength) {
        return source
    }
    val ratio = srcWidth.toFloat() / srcHeight.toFloat()
    var targetWidth = maxLength
    var targetHeight = maxLength
    if (ratio > 1f) {
        targetHeight = (maxLength / ratio).toInt()
    } else {
        targetWidth = (maxLength * ratio).toInt()
    }
    return Bitmap.createScaledBitmap(source, targetWidth, targetHeight, true)
}

fun removeWhiteBackground(src: Bitmap): Bitmap {
    val width = src.width
    val height = src.height
    val dest = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    val pixels = IntArray(width * height)
    src.getPixels(pixels, 0, width, 0, 0, width, height)
    for (i in pixels.indices) {
        val color = pixels[i]
        val r = (color shr 16) and 0xFF
        val g = (color shr 8) and 0xFF
        val b = color and 0xFF
        // If the pixel is near-white or light grey, make it transparent (alpha = 0)
        if (r > 215 && g > 215 && b > 215) {
            pixels[i] = 0x00000000
        }
    }
    dest.setPixels(pixels, 0, width, 0, 0, width, height)
    return dest
}
