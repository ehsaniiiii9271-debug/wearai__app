const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/data/repository/PaymentRepository.kt', 'utf8');

code = code.replace(
    'val requestBody = okhttp3.RequestBody.Companion.create(\n                    okhttp3.MediaType.Companion.parse("application/json; charset=utf-8"),\n                    jsonObject.toString()\n                )',
    'val mediaType = okhttp3.MediaType.Companion.parse("application/json; charset=utf-8")\n                val requestBody = okhttp3.RequestBody.Companion.create(jsonObject.toString(), mediaType)'
);

fs.writeFileSync('app/src/main/java/com/example/data/repository/PaymentRepository.kt', code);
