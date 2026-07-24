const fs = require('fs');
const file = 'app/src/main/java/com/example/data/repository/PaymentRepository.kt';
let code = fs.readFileSync(file, 'utf8');

code = code.replace(
  'throw Exception("Not logged in")',
  'throw Exception("Please log in first to confirm payment.")'
);

fs.writeFileSync(file, code);
