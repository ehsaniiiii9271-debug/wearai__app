const fs = require('fs');
const file = '/app/applet/app/src/main/java/com/example/ui/screens/TryOnViewModel.kt';
let code = fs.readFileSync(file, 'utf8');

const imports = `import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext`;

if (!code.includes('import okhttp3.OkHttpClient')) {
    code = code.replace('import androidx.lifecycle.AndroidViewModel', imports + '\nimport androidx.lifecycle.AndroidViewModel');
}

fs.writeFileSync(file, code);
