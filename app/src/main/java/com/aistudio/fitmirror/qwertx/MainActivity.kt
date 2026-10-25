package com.aistudio.fitmirror.qwertx

import android.content.Context
import com.aistudio.fitmirror.qwertx.data.AdminHelper
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.app.AppCompatDelegate
import androidx.core.os.LocaleListCompat
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.aistudio.fitmirror.qwertx.data.AuthRepository
import com.aistudio.fitmirror.qwertx.data.DeepLinkRedeemHelper
import com.aistudio.fitmirror.qwertx.ui.navigation.FitMirrorNavGraph
import com.aistudio.fitmirror.qwertx.ui.screens.MissingConfigScreen
import com.aistudio.fitmirror.qwertx.ui.screens.TryOnViewModel
import com.aistudio.fitmirror.qwertx.ui.theme.MyApplicationTheme
import com.google.firebase.Firebase
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory
import com.google.firebase.initialize

class MainActivity : AppCompatActivity() {
    private val tryOnViewModel: TryOnViewModel by viewModels()

    override fun attachBaseContext(newBase: Context) {
        val prefs = newBase.getSharedPreferences("app_prefs", Context.MODE_PRIVATE)
        val savedLang = prefs.getString("app_language", "system") ?: "system"
        if (savedLang != "system") {
            val locale = java.util.Locale(savedLang)
            java.util.Locale.setDefault(locale)
            val config = android.content.res.Configuration(newBase.resources.configuration)
            config.setLocale(locale)
            super.attachBaseContext(newBase.createConfigurationContext(config))
        } else super.attachBaseContext(newBase)
    }

    private fun persistPendingRedeemFromIntent(intent: Intent?) {
        val data: Uri? = intent?.data
        if (data == null) return
        if (data.scheme == "wearerai") {
            val tempToken = data.getQueryParameter("t") ?: data.getQueryParameter("token")
            android.util.Log.d("WearAI", "Token: $tempToken")
        }
        val candidate = DeepLinkRedeemHelper.parse(data)
        if (!candidate.code.isNullOrBlank() || !candidate.token.isNullOrBlank()) {
            DeepLinkRedeemHelper.savePendingCode(
                this,
                code = candidate.code,
                sellerName = candidate.sellerName,
                token = candidate.token,
                sellerPk = candidate.sellerPk
            )
        }
    }

    private fun handleDeepLink(intent: Intent?) {
        val data: Uri? = intent?.data
        if (data != null && data.scheme == "wearerai" && data.host == "auth") {
            val tempToken = data.getQueryParameter("t") ?: data.getQueryParameter("token")
            if (!tempToken.isNullOrBlank()) {
                android.util.Log.d("WearAI", "Token: $tempToken")
                val createCodeIntent = Intent(this, CreateCodeActivity::class.java).apply {
                    putExtra("TEMP_TOKEN", tempToken)
                }
                startActivity(createCodeIntent)
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        persistPendingRedeemFromIntent(intent)
        handleDeepLink(intent)

        // Ask the server who this account is as soon as the app starts, and
        // again whenever a different account signs in.
        AdminHelper.refreshAsync()
        com.google.firebase.auth.FirebaseAuth.getInstance().addAuthStateListener { state ->
            if (state.currentUser != null) AdminHelper.refreshAsync()
        }

        val prefs = getSharedPreferences("app_prefs", Context.MODE_PRIVATE)
        val savedLang = prefs.getString("app_language", "system") ?: "system"
        if (savedLang != "system") AppCompatDelegate.setApplicationLocales(LocaleListCompat.forLanguageTags(savedLang))
        else AppCompatDelegate.setApplicationLocales(LocaleListCompat.getEmptyLocaleList())

        enableEdgeToEdge()

        val isFirebaseConfigured = try {
            Firebase.initialize(this)
            val firebaseAppCheck = FirebaseAppCheck.getInstance()
            if (BuildConfig.DEBUG) {
                firebaseAppCheck.installAppCheckProviderFactory(
                    DebugAppCheckProviderFactory.getInstance()
                )
            } else {
                firebaseAppCheck.installAppCheckProviderFactory(
                    PlayIntegrityAppCheckProviderFactory.getInstance()
                )
            }
            true
        } catch (e: Exception) {
            false
        }

        setContent {
            val darkTheme = if (isFirebaseConfigured) {
                val theme by tryOnViewModel.darkThemeEnabled.collectAsStateWithLifecycle()
                theme
            } else {
                false
            }

            MyApplicationTheme(darkTheme = darkTheme) {
                Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                    if (!isFirebaseConfigured) {
                        MissingConfigScreen()
                    } else {
                        val authRepo = AuthRepository()
                                val hasPendingBuyerToken = !prefs.getString("pending_token", null).isNullOrBlank()
                                val startDestination = when {
                                    hasPendingBuyerToken -> "signup"
                                    authRepo.isUserSignedIn() -> "home"
                                    else -> "onboarding"
                                }
                        FitMirrorNavGraph(startDestination = startDestination)
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        persistPendingRedeemFromIntent(intent)
        setIntent(intent)
        handleDeepLink(intent)
        if (!intent.data?.getQueryParameter("token").isNullOrBlank() || !intent.data?.getQueryParameter("t").isNullOrBlank()) recreate()
    }
}