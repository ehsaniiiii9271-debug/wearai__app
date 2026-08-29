package com.aistudio.fitmirror.qwertx.ui.navigation

import androidx.compose.runtime.Composable
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.navDeepLink
import androidx.navigation.compose.NavHost
import androidx.compose.ui.Modifier
import androidx.compose.foundation.layout.*
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.aistudio.fitmirror.qwertx.ui.screens.*

@Composable
fun FitMirrorNavGraph(startDestination: String) {
    val navController = rememberNavController()
    val tryOnViewModel: TryOnViewModel = viewModel()
    
    NavHost(navController = navController, startDestination = startDestination) {
        composable("onboarding") {
            OnboardingScreen(
                onNavigateToAuth = {
                    navController.navigate("signup") {
                        popUpTo("onboarding") { inclusive = true }
                    }
                }
            )
        }
        composable(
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
                modifier = Modifier.fillMaxSize(), 
                contentAlignment = androidx.compose.ui.Alignment.Center
            ) {
                androidx.compose.material3.CircularProgressIndicator()
            }
        }
        composable("signup") {
            EmailLoginScreen(
                onLoginSuccess = {
                    tryOnViewModel.loadUserProfile()
                    if (tryOnViewModel.hasPendingDeepLink()) {
                        navController.navigate("deeplink?product_id=${tryOnViewModel.pendingProductId}&seller_id=${tryOnViewModel.pendingSellerId}") {
                            popUpTo(0)
                        }
                    } else {
                        navController.navigate("home") {
                            popUpTo("signup") { inclusive = true }
                        }
                    }
                },
                onBack = { navController.popBackStack() }
            )
        }
        composable("verify/{phone}/{name}/{email}") { backStackEntry ->
            val phone = backStackEntry.arguments?.getString("phone") ?: ""
            val name = backStackEntry.arguments?.getString("name") ?: ""
            val email = backStackEntry.arguments?.getString("email") ?: ""
            VerifyScreen(
                phone = phone,
                name = name,
                email = email,
                onVerificationSuccess = {
                    tryOnViewModel.loadUserProfile()
                    if (tryOnViewModel.hasPendingDeepLink()) {
                        navController.navigate("deeplink?product_id=${tryOnViewModel.pendingProductId}&seller_id=${tryOnViewModel.pendingSellerId}") {
                            popUpTo(0)
                        }
                    } else {
                        navController.navigate("home") {
                            popUpTo("signup") { inclusive = true }
                        }
                    }
                }
            )
        }
        composable("home") {
            val authRepo = com.aistudio.fitmirror.qwertx.data.AuthRepository()
            HomeScreen(
                viewModel = tryOnViewModel,
                onNewTryOn = {
                    if (authRepo.isUserSignedIn()) {
                        tryOnViewModel.reset()
                        navController.navigate("tryon_step1")
                    } else {
                        navController.navigate("signup")
                    }
                },
                onNavigateToSettings = {
                    navController.navigate("settings")
                },
                onNavigateToSellerDashboard = {
                    navController.navigate("seller_dashboard")
                },
                onNavigateToPaywall = {
                    navController.navigate("paywall")
                },
                onNavigateToSignatureWall = {
                    navController.navigate("signature_wall")
                },
                onNavigateToWall = {
                    navController.navigate("wall")
                }
            )
        }
        composable("signature_wall") {
            SignatureCaptureScreen(
                viewModel = tryOnViewModel,
                onBack = { navController.popBackStack() }
            )
        }
        composable("wall") {
            WallScreen(
                onBack = { navController.popBackStack() },
                onNavigateToSign = { navController.navigate("signature_wall") }
            )
        }
        composable("tryon_step1") {
            TryOnStep1Screen(
                viewModel = tryOnViewModel,
                onNext = {
                    if (tryOnViewModel.clothingPhotoUris.value.isNotEmpty()) {
                        navController.navigate("processing")
                    } else {
                        navController.navigate("tryon_step2")
                    }
                },
                onBack = { navController.popBackStack() }
            )
        }
        composable("tryon_step2") {
            TryOnStep2Screen(
                viewModel = tryOnViewModel,
                onGenerate = {
                    navController.navigate("processing")
                },
                onBack = { navController.popBackStack() }
            )
        }
        composable("processing") {
            ProcessingScreen(
                viewModel = tryOnViewModel,
                onProcessComplete = {
                    navController.navigate("result") {
                        popUpTo("tryon_step1") { inclusive = true }
                    }
                },
                onRequiresPaywall = {
                    navController.navigate("paywall") {
                        popUpTo("tryon_step1") { inclusive = true }
                    }
                }
            )
        }
        composable("result") {
            ResultScreen(
                viewModel = tryOnViewModel,
                onTryAnother = {
                    navController.navigate("home") {
                        popUpTo("home") { inclusive = true }
                    }
                },
                onBack = { navController.popBackStack() }
            )
        }
        composable("paywall") {
            PaywallScreen(
                viewModel = tryOnViewModel,
                onClose = {
                    navController.navigate("home") {
                        popUpTo("home") { inclusive = true }
                    }
                },
                onNavigateToLogin = {
                    navController.navigate("signup")
                },
                onNavigateToSellerDashboard = {
                    navController.navigate("seller_dashboard") {
                        popUpTo("home")
                    }
                }
            )
        }
        composable("seller_dashboard") {
            com.aistudio.fitmirror.qwertx.ui.screens.SellerDashboardScreen(
                viewModel = tryOnViewModel,
                onBack = { navController.popBackStack() }
            )
        }
        composable("settings") {
            SettingsScreen(
                viewModel = tryOnViewModel,
                onBack = { navController.popBackStack() },
                onLogout = {
                    navController.navigate("onboarding") {
                        popUpTo("home") { inclusive = true }
                    }
                }
            )
        }
        composable("measurement") {
            val measurementViewModel: MeasurementViewModel = viewModel()
            MeasurementScreen(
                viewModel = measurementViewModel,
                onNavigateBack = { navController.popBackStack() },
                onMeasurementComplete = { result ->
                    // You can handle the measurement result here
                    // For now, just navigate back to home
                    navController.popBackStack()
                }
            )
        }
    }
}
