import re

with open("app/build.gradle.kts", "r") as f:
    content = f.read()

content = content.replace(
    'buildConfigField("String", "ENV_REPLICATE_API_TOKEN", "\\"\\$envReplicateKey\\"")',
    'buildConfigField("String", "ENV_REPLICATE_API_TOKEN", "\\"\\$envReplicateKey\\"")\n    buildConfigField("String", "ENV_POLLINATIONS_API_KEY", "\\"\\$envPollinationsKey\\"")'
)

with open("app/build.gradle.kts", "w") as f:
    f.write(content)
