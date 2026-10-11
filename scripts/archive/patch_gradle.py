import re

with open("app/build.gradle.kts", "r") as f:
    content = f.read()

content = content.replace(
    'val envReplicateKey = System.getenv("REPLICATE_API_TOKEN") ?: ""',
    'val envReplicateKey = System.getenv("REPLICATE_API_TOKEN") ?: ""\n    val envPollinationsKey = System.getenv("POLLINATIONS_API_KEY") ?: ""'
)

content = content.replace(
    'buildConfigField("String", "ENV_REPLICATE_API_TOKEN", "\\"\\$envReplicateKey\\"")',
    'buildConfigField("String", "ENV_REPLICATE_API_TOKEN", "\\"\\$envReplicateKey\\"")\n    buildConfigField("String", "ENV_POLLINATIONS_API_KEY", "\\"\\$envPollinationsKey\\"")'
)

with open("app/build.gradle.kts", "w") as f:
    f.write(content)
