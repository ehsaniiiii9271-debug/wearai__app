import re

with open('app/src/main/java/com/example/data/repository/PaymentRepository.kt', 'r') as f:
    content = f.read()

pattern = re.compile(r'val apiKey = com\.example\.BuildConfig\.NOWPAYMENTS_API_KEY')
content = pattern.sub('val apiKey = try { com.example.BuildConfig::class.java.getField("NOWPAYMENTS_API_KEY").get(null) as String } catch(e: Exception) { "" }', content)

with open('app/src/main/java/com/example/data/repository/PaymentRepository.kt', 'w') as f:
    f.write(content)
