const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/data/repository/PaymentRepository.kt', 'utf8');

code = code.replace('import kotlinx.coroutines.withContext', 'import kotlinx.coroutines.withContext\nimport okhttp3.MediaType.Companion.toMediaType\nimport okhttp3.RequestBody.Companion.toRequestBody');

code = code.replace(
    'val mediaType = okhttp3.MediaType.parse("application/json; charset=utf-8")\n                val requestBody = okhttp3.RequestBody.create(mediaType, jsonObject.toString())',
    'val requestBody = jsonObject.toString().toRequestBody("application/json; charset=utf-8".toMediaType())'
);

fs.writeFileSync('app/src/main/java/com/example/data/repository/PaymentRepository.kt', code);
