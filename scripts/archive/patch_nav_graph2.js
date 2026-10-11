const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/ui/navigation/NavGraph.kt', 'utf8');

code = code.replace(
    'import androidx.navigation.compose.NavHost',
    'import androidx.navigation.compose.NavHost\nimport androidx.compose.ui.Modifier\nimport androidx.compose.foundation.layout.*'
);

code = code.replace(
    'modifier = androidx.compose.foundation.layout.Modifier.fillMaxSize()',
    'modifier = Modifier.fillMaxSize()'
);

fs.writeFileSync('app/src/main/java/com/example/ui/navigation/NavGraph.kt', code);
