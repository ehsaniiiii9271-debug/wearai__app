const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', 'utf8');

const oldCompress = `    private suspend fun compressAndEncodeImage(context: Context, uri: Uri): String? = withContext(Dispatchers.IO) {
        try {
            val inputStream: InputStream? = context.contentResolver.openInputStream(uri)
            val originalBitmap = BitmapFactory.decodeStream(inputStream) ?: return@withContext null`;

const newCompress = `    private suspend fun compressAndEncodeImage(context: Context, uri: Uri): String? = withContext(Dispatchers.IO) {
        try {
            val originalBitmap = if (uri.scheme == "http" || uri.scheme == "https") {
                val connection = java.net.URL(uri.toString()).openConnection()
                connection.doInput = true
                connection.connect()
                BitmapFactory.decodeStream(connection.getInputStream())
            } else {
                val inputStream: java.io.InputStream? = context.contentResolver.openInputStream(uri)
                BitmapFactory.decodeStream(inputStream)
            } ?: return@withContext null`;

code = code.replace(oldCompress, newCompress);
fs.writeFileSync('app/src/main/java/com/example/ui/screens/TryOnViewModel.kt', code);
