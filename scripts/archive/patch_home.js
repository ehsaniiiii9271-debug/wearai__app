const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/ui/screens/HomeScreen.kt', 'utf8');

code = code.replace(
    'onNavigateToPaywall: () -> Unit',
    'onNavigateToPaywall: () -> Unit,\n    onNavigateToSellerDashboard: () -> Unit = {}'
);

const topBarActionsOld = `                actions = {
                    IconButton(onClick = onNavigateToSettings) {
                        Icon(
                            imageVector = Icons.Default.Settings,
                            contentDescription = "Settings"
                        )
                    }
                }`;

const topBarActionsNew = `                actions = {
                    if (isSubscribed) {
                        IconButton(onClick = onNavigateToSellerDashboard) {
                            Icon(
                                imageVector = Icons.Default.Storefront,
                                contentDescription = "Seller Dashboard"
                            )
                        }
                    }
                    IconButton(onClick = onNavigateToSettings) {
                        Icon(
                            imageVector = Icons.Default.Settings,
                            contentDescription = "Settings"
                        )
                    }
                }`;

code = code.replace(topBarActionsOld, topBarActionsNew);

const iconImport = 'import androidx.compose.material.icons.filled.Settings\n';
const storefrontImport = 'import androidx.compose.material.icons.filled.Storefront\n';
if (!code.includes('import androidx.compose.material.icons.filled.Storefront')) {
    code = code.replace(iconImport, iconImport + storefrontImport);
}

fs.writeFileSync('app/src/main/java/com/example/ui/screens/HomeScreen.kt', code);
