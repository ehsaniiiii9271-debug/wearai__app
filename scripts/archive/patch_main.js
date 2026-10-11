const fs = require('fs');
const file = 'app/src/main/java/com/example/MainActivity.kt';
let code = fs.readFileSync(file, 'utf8');

code = code.replace(
`                // TEMPORARY BYPASS: Directly launch to "home" to test screens without signing in.
                // To restore the normal flow later, change this back to:
                // val startDestination = if (authRepo.isUserSignedIn()) "home" else "onboarding"
                val startDestination = "home"`,
`                val startDestination = if (authRepo.isUserSignedIn()) "home" else "onboarding"`
);

fs.writeFileSync(file, code);
