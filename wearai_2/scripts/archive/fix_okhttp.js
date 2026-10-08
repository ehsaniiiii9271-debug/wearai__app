const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/data/repository/PaymentRepository.kt', 'utf8');

code = code.replace('okhttp3.MediaType.parse', 'okhttp3.MediaType.Companion.parse');
code = code.replace('okhttp3.RequestBody.create', 'okhttp3.RequestBody.Companion.create');
code = code.replace('response.body()', 'response.body');
code = code.replace('response.message()', 'response.message');

fs.writeFileSync('app/src/main/java/com/example/data/repository/PaymentRepository.kt', code);
