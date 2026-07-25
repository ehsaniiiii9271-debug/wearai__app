package com.aistudio.fitmirror.qwertx

import android.content.Context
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
import com.aistudio.fitmirror.qwertx.ui.navigation.FitMirrorNavGraph
import com.aistudio.fitmirror.qwertx.ui.screens.MissingConfigScreen
import com.aistudio.fitmirror.qwertx.ui.screens.TryOnViewModel
import com.aistudio.fitmirror.qwertx.ui.theme.MyApplicationTheme
import com.google.firebase.FirebaseApp

class MainActivity : AppCompatActivity() {
  private val tryOnViewModel: TryOnViewModel by viewModels()

  override fun attachBaseContext(newBase: Context) {
    val prefs = newBase.getSharedPreferences("app_prefs", Context.MODE_PRIVATE)
    val savedLang = prefs.getString("app_language", "en") ?: "en"
    val locale = java.util.Locale(savedLang)
    java.util.Locale.setDefault(locale)

    val config = android.content.res.Configuration(newBase.resources.configuration)
    config.setLocale(locale)
    val context = newBase.createConfigurationContext(config)
    super.attachBaseContext(context)
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    
    val prefs = getSharedPreferences("app_prefs", Context.MODE_PRIVATE)
    val savedLang = prefs.getString("app_language", null)
    if (!savedLang.isNullOrEmpty()) {
      val appLocales = AppCompatDelegate.getApplicationLocales()
      if (appLocales.isEmpty || appLocales.get(0)?.language != savedLang) {
        AppCompatDelegate.setApplicationLocales(LocaleListCompat.forLanguageTags(savedLang))
      }
    }

    enableEdgeToEdge()
    
    val isFirebaseConfigured = try {
      FirebaseApp.getInstance()
      true
    } catch (e: Exception) {
      false
    }
    
    setContent {
      val darkTheme by tryOnViewModel.darkThemeEnabled.collectAsStateWithLifecycle()
      MyApplicationTheme(darkTheme = darkTheme) {
        Surface(
            modifier = Modifier.fillMaxSize(),
            color = MaterialTheme.colorScheme.background
        ) {
            if (!isFirebaseConfigured) {
                MissingConfigScreen()
            } else {
                val authRepo = com.aistudio.fitmirror.qwertx.data.AuthRepository()
                val startDestination = if (authRepo.isUserSignedIn()) "home" else "onboarding"
                FitMirrorNavGraph(startDestination = startDestination)
            }
        }
      }
    }
  }
}
