const fs = require('fs');
let code = fs.readFileSync('app/build.gradle.kts', 'utf8');

code = code.replace(
    'implementation(libs.androidx.navigation.compose)',
    'implementation(libs.androidx.navigation.compose)\n  implementation("androidx.credentials:credentials:1.2.2")\n  implementation("androidx.credentials:credentials-play-services-auth:1.2.2")\n  implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")'
);

fs.writeFileSync('app/build.gradle.kts', code);
