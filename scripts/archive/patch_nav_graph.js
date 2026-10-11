const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com.aistudio.fitmirror.qwertx/ui/navigation/NavGraph.kt', 'utf8');

const deeplinkImport = 'import androidx.navigation.navDeepLink\n';
if (!code.includes(deeplinkImport)) {
    code = code.replace('import androidx.navigation.compose.NavHost', deeplinkImport + 'import androidx.navigation.compose.NavHost');
}

const deeplinkRoute = `        composable(
            route = "deeplink?product_id={product_id}&seller_id={seller_id}",
            deepLinks = listOf(navDeepLink { uriPattern = "https://fitmirror.app/try-on?product_id={product_id}&seller_id={seller_id}" })
        ) { backStackEntry ->
            val productId = backStackEntry.arguments?.getString("product_id")
            val sellerId = backStackEntry.arguments?.getString("seller_id")
            
            val authRepo = com.aistudio.fitmirror.qwertx.data.AuthRepository()
            androidx.compose.runtime.LaunchedEffect(Unit) {
                if (!authRepo.isUserSignedIn()) {
                    tryOnViewModel.setPendingDeepLink(productId, sellerId)
                    navController.navigate("signup") {
                        popUpTo(0)
                    }
                } else {
                    tryOnViewModel.handleDeepLink(productId, sellerId, navController)
                }
            }
            androidx.compose.foundation.layout.Box(
                modifier = androidx.compose.foundation.layout.Modifier.fillMaxSize(), 
                contentAlignment = androidx.compose.ui.Alignment.Center
            ) {
                androidx.compose.material3.CircularProgressIndicator()
            }
        }`;

code = code.replace('        composable("signup") {', deeplinkRoute + '\n        composable("signup") {');

const loginSuccessOld = `                onLoginSuccess = {
                    tryOnViewModel.loadUserProfile()
                    navController.navigate("home") {
                        popUpTo("signup") { inclusive = true }
                    }
                }`;

const loginSuccessNew = `                onLoginSuccess = {
                    tryOnViewModel.loadUserProfile()
                    if (tryOnViewModel.hasPendingDeepLink()) {
                        navController.navigate("deeplink?product_id=\${tryOnViewModel.pendingProductId}&seller_id=\${tryOnViewModel.pendingSellerId}") {
                            popUpTo(0)
                        }
                    } else {
                        navController.navigate("home") {
                            popUpTo("signup") { inclusive = true }
                        }
                    }
                }`;
code = code.replace(loginSuccessOld, loginSuccessNew);

const verifySuccessOld = `                onVerificationSuccess = {
                    tryOnViewModel.loadUserProfile()
                    navController.navigate("home") {
                        popUpTo("signup") { inclusive = true }
                    }
                }`;
const verifySuccessNew = `                onVerificationSuccess = {
                    tryOnViewModel.loadUserProfile()
                    if (tryOnViewModel.hasPendingDeepLink()) {
                        navController.navigate("deeplink?product_id=\${tryOnViewModel.pendingProductId}&seller_id=\${tryOnViewModel.pendingSellerId}") {
                            popUpTo(0)
                        }
                    } else {
                        navController.navigate("home") {
                            popUpTo("signup") { inclusive = true }
                        }
                    }
                }`;
code = code.replace(verifySuccessOld, verifySuccessNew);

code = code.replace(
    'onNavigateToSettings = {\n                    navController.navigate("settings")\n                }',
    'onNavigateToSettings = {\n                    navController.navigate("settings")\n                },\n                onNavigateToSellerDashboard = {\n                    navController.navigate("seller_dashboard")\n                }'
);

const sellerDashRoute = `        composable("seller_dashboard") {
            com.aistudio.fitmirror.qwertx.ui.screens.SellerDashboardScreen(
                viewModel = tryOnViewModel,
                onBack = { navController.popBackStack() }
            )
        }`;
code = code.replace('        composable("settings") {', sellerDashRoute + '\n        composable("settings") {');

fs.writeFileSync('app/src/main/java/com.aistudio.fitmirror.qwertx/ui/navigation/NavGraph.kt', code);
