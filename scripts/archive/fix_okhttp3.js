const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/data/repository/PaymentRepository.kt', 'utf8');

code = code.replace(
    'val mediaType = okhttp3.MediaType.Companion.parse("application/json; charset=utf-8")\n                val requestBody = okhttp3.RequestBody.Companion.create(jsonObject.toString(), mediaType)',
    'val mediaType = okhttp3.MediaType.parse("application/json; charset=utf-8")\n                val requestBody = okhttp3.RequestBody.create(mediaType, jsonObject.toString())'
);

fs.writeFileSync('app/src/main/java/com/example/data/repository/PaymentRepository.kt', code);
