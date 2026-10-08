const fs = require('fs');
const file = 'app/src/main/java/com/example/ui/screens/HomeScreen.kt';
let code = fs.readFileSync(file, 'utf8');

const imports = `import android.provider.Settings
import android.net.Uri
import android.content.Intent
import com.aistudio.fitmirror.qwertx.services.FloatingWidgetService`;

if (!code.includes('import android.provider.Settings')) {
    code = code.replace('import androidx.compose.ui.text.font.FontWeight', imports + '\nimport androidx.compose.ui.text.font.FontWeight');
}

const targetButton = `                            Button(
                                onClick = onNavigateToTryOn,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(56.dp),
                                shape = RoundedCornerShape(16.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = MaterialTheme.colorScheme.onBackground,
                                    contentColor = MaterialTheme.colorScheme.background
                                )
                            ) {
                                Text(
                                    text = "Start Virtual Styling",
                                    fontWeight = FontWeight.ExtraBold,
                                    letterSpacing = 1.sp
                                )
                            }`;

const scannerButton = `                            Spacer(modifier = Modifier.height(12.dp))
                            Button(
                                onClick = {
                                    if (!Settings.canDrawOverlays(context)) {
                                        val intent = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + context.packageName))
                                        context.startActivity(intent)
                                    } else {
                                        context.startService(Intent(context, FloatingWidgetService::class.java))
                                    }
                                },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(56.dp),
                                shape = RoundedCornerShape(16.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = MaterialTheme.colorScheme.primaryContainer,
                                    contentColor = MaterialTheme.colorScheme.onPrimaryContainer
                                )
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.AutoAwesome,
                                    contentDescription = null,
                                    modifier = Modifier.size(20.dp)
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(
                                    text = "Magic Screen Scanner",
                                    fontWeight = FontWeight.ExtraBold,
                                    letterSpacing = 1.sp
                                )
                            }`;

if (code.includes(targetButton) && !code.includes('Magic Screen Scanner')) {
    code = code.replace(targetButton, targetButton + '\n' + scannerButton);
}

fs.writeFileSync(file, code);
