const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/ui/navigation/NavGraph.kt', 'utf8');

code = code.replace(
    'SettingsScreen(\n                onBack =',
    'SettingsScreen(\n                viewModel = tryOnViewModel,\n                onBack ='
);

fs.writeFileSync('app/src/main/java/com/example/ui/navigation/NavGraph.kt', code);
