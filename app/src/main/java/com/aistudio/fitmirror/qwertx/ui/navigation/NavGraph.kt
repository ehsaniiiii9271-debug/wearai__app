package com.aistudio.fitmirror.qwertx.ui.navigation

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navDeepLink
import com.aistudio.fitmirror.qwertx.data.AdminHelper
import com.aistudio.fitmirror.qwertx.data.AuthRepository
import com.aistudio.fitmirror.qwertx.ui.PaymentViewModel
import com.aistudio.fitmirror.qwertx.ui.screens.*

@Composable
fun FitMirrorNavGraph(startDestination: String) {
    val navController = rememberNavController()
    val tryOnViewModel: TryOnViewModel = viewModel()
    val paymentViewModel: PaymentViewModel = viewModel()
    val context = LocalContext.current
    val authRepo = AuthRepository()

    NavHost(navController = navController, startDestination = startDestination) {
        composable("onboarding") {
            OnboardingScreen(onNavigateToAuth = {
                navController.navigate("home") {
                    popUpTo("onboarding") { inclusive = true }
                }
            })
        }
        composable(
            "deeplink?product_id={product_id}&seller_id={seller_id}",
            deepLinks = listOf(navDeepLink { uriPattern = "https://fitmirror.app/try-on?product_id={product_id}&seller_id={seller_id}" })
        ) { backStackEntry ->
            val productId = backStackEntry.arguments?.getString("product_id")
            val sellerId = backStackEntry.arguments?.getString("seller_id")
            LaunchedEffect(Unit) {
                if (!authRepo.isUserSignedIn()) {
                    if (!productId.isNullOrEmpty()) tryOnViewModel.setPendingDeepLink(productId, sellerId)
                    navController.navigate("signup") { popUpTo(0) }
                } else {
                    if (!productId.isNullOrEmpty()) tryOnViewModel.handleDeepLink(productId, sellerId, navController)
                    else navController.navigate("home") { popUpTo(0) }
                }
            }
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        }
        composable("signup") {
            EmailLoginScreen(
                viewModel = tryOnViewModel,
                onLoginSuccess = {
                    tryOnViewModel.loadUserProfile()
                    val pendingAdminPack = tryOnViewModel.consumePendingAdminAddCreditsAfterLogin()
                    if (pendingAdminPack != null) {
                        tryOnViewModel.adminAddCreditsForTesting(pendingAdminPack) {
                            navController.navigate("seller_dashboard") { popUpTo("signup") { inclusive = true } }
                        }
                        return@EmailLoginScreen
                    }
                    if (tryOnViewModel.pendingBusinessFreeTrialAfterLogin) {
                        tryOnViewModel.clearPendingBusinessFreeTrialAfterLogin()
                        tryOnViewModel.startSellerFreeTest()
                        navController.navigate("ai_try_on") { popUpTo("signup") { inclusive = true } }
                        return@EmailLoginScreen
                    }
                    val pendingPurchase = tryOnViewModel.consumePendingPackPurchaseAfterLogin()
                    if (pendingPurchase != null) {
                        paymentViewModel.createPayment(
                            context,
                            pendingPurchase.amount,
                            pendingPurchase.packId,
                            authRepo.getUserId().orEmpty()
                        )
                        navController.navigate("home") { popUpTo("signup") { inclusive = true } }
                        return@EmailLoginScreen
                    }
                    if (tryOnViewModel.hasPendingDeepLink()) {
                        val pid = tryOnViewModel.pendingProductId
                        val sid = tryOnViewModel.pendingSellerId
                        tryOnViewModel.clearPendingDeepLink()
                        navController.navigate("deeplink?product_id=$pid&seller_id=$sid") { popUpTo(0) }
                    } else {
                        navController.navigate("home") { popUpTo("signup") { inclusive = true } }
                    }
                },
                onBack = { navController.popBackStack() }
            )
        }
        composable("verify/{phone}/{name}/{email}") { backStackEntry ->
            val phone = backStackEntry.arguments?.getString("phone") ?: ""
            val name = backStackEntry.arguments?.getString("name") ?: ""
            val email = backStackEntry.arguments?.getString("email") ?: ""
            VerifyScreen(phone = phone, name = name, email = email, onVerificationSuccess = {
                tryOnViewModel.loadUserProfile()
                if (tryOnViewModel.pendingBusinessFreeTrialAfterLogin) {
                    tryOnViewModel.clearPendingBusinessFreeTrialAfterLogin()
                    tryOnViewModel.startSellerFreeTest()
                    navController.navigate("ai_try_on") { popUpTo("signup") { inclusive = true } }
                    return@VerifyScreen
                }
                if (tryOnViewModel.hasPendingDeepLink()) {
                    val pid = tryOnViewModel.pendingProductId
                    val sid = tryOnViewModel.pendingSellerId
                    tryOnViewModel.clearPendingDeepLink()
                    navController.navigate("deeplink?product_id=$pid&seller_id=$sid") { popUpTo(0) }
                } else {
                    navController.navigate("home") { popUpTo("signup") { inclusive = true } }
                }
            })
        }
        composable("home") {
            LaunchedEffect(Unit) { tryOnViewModel.clearPendingDeepLink() }
            HomeScreen(
                viewModel = tryOnViewModel,
                paymentViewModel = paymentViewModel,
                onNewTryOn = {
                    if (authRepo.isUserSignedIn()) {
                        tryOnViewModel.reset()
                        navController.navigate("tryon_step1")
                    } else {
                        navController.navigate("signup")
                    }
                },
                onNavigateToSettings = { navController.navigate("settings") },
                onNavigateToAITryOn = {
                    if (AdminHelper.canAccessFeatures(context) || tryOnViewModel.isSellerPreview || tryOnViewModel.isSellerTestMode) navController.navigate("ai_try_on")
                    else navController.navigate("paywall")
                },
                onNavigateToSellerDashboard = {
                    if (authRepo.isUserSignedIn()) {
                        navController.navigate("seller_dashboard")
                    } else {
                        navController.navigate("signup")
                    }
                },
                onNavigateToPaywall = { navController.navigate("paywall") },
                onNavigateToSignatureWall = { navController.navigate("signature_wall") },
                onNavigateToWall = { if (AdminHelper.isCurrentUserAdmin()) navController.navigate("wall") else navController.navigate("home") },
                onNavigateToLogin = { navController.navigate("signup") }
            )
        }
        composable("ai_try_on") {
            LaunchedEffect(Unit) {
                if (!AdminHelper.canAccessFeatures(context) && !tryOnViewModel.isSellerPreview && !tryOnViewModel.isSellerTestMode) {
                    navController.navigate("paywall") { popUpTo("home") }
                }
            }
            AITryOnScreen(viewModel = tryOnViewModel, onBack = { navController.popBackStack() })
        }
        composable("signature_wall") { SignatureCaptureScreen(viewModel = tryOnViewModel, onBack = { navController.popBackStack() }) }
        composable("wall") {
            if (!AdminHelper.isCurrentUserAdmin()) {
                LaunchedEffect(Unit) {
                    navController.navigate("home") { popUpTo("wall") { inclusive = true } }
                }
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            } else {
                WallScreen(onBack = { navController.popBackStack() }, onNavigateToSign = { navController.navigate("signature_wall") })
            }
        }
        composable("tryon_step1") {
            LaunchedEffect(Unit) {
                if (!AdminHelper.canAccessFeatures(context) && !tryOnViewModel.isSellerPreview && !tryOnViewModel.isSellerTestMode) {
                    navController.navigate("paywall") { popUpTo("home") }
                }
            }
            // ✅ در حالت تست رایگان → صفحه کامل خریدار (AI Try-On با لاسو و ۵ لباس)
            if (tryOnViewModel.isSellerTestMode) {
                AITryOnScreen(viewModel = tryOnViewModel, onBack = { navController.popBackStack() })
            } else {
                TryOnStep1Screen(viewModel = tryOnViewModel, onNext = {
                    if (tryOnViewModel.clothingPhotoUris.value.isNotEmpty()) navController.navigate("processing")
                    else navController.navigate("tryon_step2")
                }, onBack = { navController.popBackStack() })
            }
        }
        composable("tryon_step2") {
            TryOnStep2Screen(viewModel = tryOnViewModel, onGenerate = { navController.navigate("processing") }, onBack = { navController.popBackStack() })
        }
        composable("processing") {
            ProcessingScreen(viewModel = tryOnViewModel, onProcessComplete = { navController.navigate("result") { popUpTo("tryon_step1") { inclusive = true } } }, onRequiresPaywall = { navController.navigate("paywall") { popUpTo("tryon_step1") { inclusive = true } } })
        }
        composable("result") {
            ResultScreen(viewModel = tryOnViewModel, onTryAnother = { navController.navigate("home") { popUpTo("home") { inclusive = true } } }, onBack = { navController.popBackStack() })
        }
        composable("paywall") {
            PaywallScreen(viewModel = tryOnViewModel, paymentViewModel = paymentViewModel, onClose = { navController.navigate("home") { popUpTo("home") { inclusive = true } } }, onNavigateToLogin = { navController.navigate("signup") }, onNavigateToSellerDashboard = { navController.navigate("seller_dashboard") { popUpTo("home") } })
        }
        composable("seller_dashboard") {
            SellerDashboardScreen(
                viewModel = tryOnViewModel,
                onBack = { navController.popBackStack() },
                onNavigateToScanner = { navController.navigate("scanner") },
                onStartFreeTest = {
                    tryOnViewModel.startSellerFreeTest()
                    navController.navigate("ai_try_on")
                }
            )
        }
        composable("scanner?campaign={campaign}") { backStackEntry ->
            CardScannerScreen(
                onBack = { navController.popBackStack() },
                onPhotoSaved = { uri -> android.util.Log.d("WearAI_Scanner", "Photo saved at: $uri") },
                campaignMode = backStackEntry.arguments?.getString("campaign") == "true"
            )
        }
        composable("settings") {
            SettingsScreen(viewModel = tryOnViewModel, onBack = { navController.popBackStack() }, onLogout = { navController.navigate("onboarding") { popUpTo("home") { inclusive = true } } })
        }
    }
}