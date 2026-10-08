import re

with open('app/src/main/java/com/example/data/repository/PaymentRepository.kt', 'r') as f:
    content = f.read()

pattern = re.compile(r'            \} catch \(e: Exception\) \{\n                Result\.failure\(e\)\n            \}\n        \}\n    \} catch \(e: Exception\) \{\n                Result\.failure\(e\)\n            \}\n        \}\n    \}\n\}', re.DOTALL)
content = pattern.sub(r'            } catch (e: Exception) {\n                Result.failure(e)\n            }\n        }\n    }\n}', content)

with open('app/src/main/java/com/example/data/repository/PaymentRepository.kt', 'w') as f:
    f.write(content)

