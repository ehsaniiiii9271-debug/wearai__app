const fs = require('fs');

let navCode = fs.readFileSync('app/src/main/java/com/example/ui/navigation/NavGraph.kt', 'utf8');

navCode = navCode.replace(
`                onNavigateToAuth = {
                    navController.navigate("home") {
                        popUpTo("onboarding") { inclusive = true }
                    }
                }`,
`                onNavigateToAuth = {
                    navController.navigate("signup") {
                        popUpTo("onboarding") { inclusive = true }
                    }
                }`
);

navCode = navCode.replace(
`                onNewTryOn = {
                    tryOnViewModel.reset()
                    navController.navigate("tryon_step1")
                },`,
`                onNewTryOn = {
                    if (authRepo.isUserSignedIn()) {
                        tryOnViewModel.reset()
                        navController.navigate("tryon_step1")
                    } else {
                        navController.navigate("signup")
                    }
                },`
);

fs.writeFileSync('app/src/main/java/com/example/ui/navigation/NavGraph.kt', navCode);

let paywallCode = fs.readFileSync('app/src/main/java/com/example/ui/screens/PaywallScreen.kt', 'utf8');
paywallCode = paywallCode.replace(
    'val isLoggedIn = true // com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null',
    'val isLoggedIn = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null'
);
fs.writeFileSync('app/src/main/java/com/example/ui/screens/PaywallScreen.kt', paywallCode);

let repoCode = fs.readFileSync('app/src/main/java/com/example/data/repository/PaymentRepository.kt', 'utf8');
repoCode = repoCode.replace(
    'val uid = auth.currentUser?.uid ?: "anonymous_user"\\n                val email = auth.currentUser?.email ?: "No Email (Guest)"',
    'val user = auth.currentUser ?: throw Exception("Please log in first to confirm payment.")\\n                val uid = user.uid\\n                val email = user.email ?: "Unknown Email"'
);
fs.writeFileSync('app/src/main/java/com/example/data/repository/PaymentRepository.kt', repoCode);
