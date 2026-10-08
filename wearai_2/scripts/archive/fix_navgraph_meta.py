import re

with open('app/src/main/java/com/example/ui/navigation/NavGraph.kt', 'r') as f:
    content = f.read()

# Remove onNavigateToMetaAi completely
pattern = re.compile(r',\s*onNavigateToMetaAi\s*=\s*\{\s*navController\.navigate\("meta_ai"\)\s*\}', re.DOTALL)
content = pattern.sub('', content)

with open('app/src/main/java/com/example/ui/navigation/NavGraph.kt', 'w') as f:
    f.write(content)
