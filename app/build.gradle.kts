import com.google.gms.googleservices.GoogleServicesPlugin.MissingGoogleServicesStrategy

import java.util.Properties

plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.kotlin.android)
  alias(libs.plugins.kotlin.compose)
  alias(libs.plugins.google.devtools.ksp)
  alias(libs.plugins.secrets)
  alias(libs.plugins.google.services)
}

android {
  namespace = "com.aistudio.fitmirror.qwertx"
  compileSdk = 35
  buildToolsVersion = "35.0.0"

  defaultConfig {
    applicationId = "com.aistudio.fitmirror.qwertx"
    minSdk = 24
    targetSdk = 35
    versionCode = 2
    versionName = "1.4"

    testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

    // ✅ خواندن کلید از Environment Variable (برای CI/CD)
    val envGeminiKey = System.getenv("GEMINI_API_KEY") ?: ""
    buildConfigField("String", "ENV_GEMINI_API_KEY", "\"$envGeminiKey\"")
    buildConfigField("String", "GEMINI_API_KEY", "\"\"")

    val localProps = Properties()
    val localPropsFile = rootProject.file("local.properties")
    if (localPropsFile.exists()) {
      localPropsFile.inputStream().use { stream ->
        localProps.load(stream)
      }
    }
    val supabaseAnonKey = localProps.getProperty("SUPABASE_ANON_KEY", "")
    buildConfigField("String", "SUPABASE_ANON_KEY", "\"$supabaseAnonKey\"")

    ndk {
      abiFilters.addAll(listOf("arm64-v8a"))
    }
  }

  signingConfigs {
    create("release") {
      // ✅ اولویت اول: متغیرهای محیطی (CI/CD)
      // ✅ اولویت دوم: فایل keystore.properties (لوکال، نادیده‌گرفته‌شده توسط Git)
      val propsFile = listOf(
        rootProject.file("keystore.properties"),
        rootProject.file("key.properties"),
        rootProject.file("key.properties.txt")
      ).firstOrNull { it.exists() }
      val props = Properties()
      if (propsFile != null && propsFile.exists()) {
        propsFile.inputStream().use { props.load(it) }
      }

      val storeFilePath = System.getenv("KEYSTORE_PATH")
        ?: props.getProperty("storeFile")
        ?: "${rootDir}/wearai-release-key.jks"
      val resolvedStoreFile = file(storeFilePath)
      if (resolvedStoreFile.exists()) {
        storeFile = resolvedStoreFile
      } else {
        storeFile = file("${rootDir}/my-upload-key.jks")
      }
      storePassword = System.getenv("STORE_PASSWORD") ?: props.getProperty("storePassword") ?: "android"
      keyAlias = System.getenv("KEY_ALIAS") ?: props.getProperty("keyAlias") ?: "upload"
      keyPassword = System.getenv("KEY_PASSWORD") ?: props.getProperty("keyPassword") ?: "android"
      enableV1Signing = true
      enableV2Signing = true
      enableV3Signing = true
      enableV4Signing = true
    }
  }

  buildTypes {
    debug {
      isCrunchPngs = true
      isMinifyEnabled = false
      isShrinkResources = false
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
      // ✅ اضافه شدن x86_64 فقط برای دیباگ (اجرا روی امولاتور)
      ndk {
        abiFilters.add("x86_64")
      }
    }
    release {
      isCrunchPngs = true
      isMinifyEnabled = true
      isShrinkResources = true
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")

      // ✅ امضای ریلیز: اگر keystore موجود باشد از release signing استفاده می‌شود؛
      // در غیر این صورت به دیباگ fallback کرده و هشدار ثبت می‌شود تا build متوقف نشود.
      val releaseKeystore = signingConfigs.getByName("release").storeFile
      if (releaseKeystore != null && releaseKeystore.exists()) {
        signingConfig = signingConfigs.getByName("release")
      } else {
        logger.warn("⚠️ RELEASE SIGNING: Keystore file not found. Falling back to debug signing config for release build.")
        signingConfig = signingConfigs.getByName("debug")
      }
    }
  }

  project.extra.set("archivesBaseName", "wearai")

  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_11
    targetCompatibility = JavaVersion.VERSION_11
  }

  kotlinOptions {
    jvmTarget = "11"
  }

  buildFeatures {
    compose = true
    buildConfig = true
  }

  packaging {
    jniLibs {
      useLegacyPackaging = true
    }
  }

  testOptions {
    unitTests {
      isIncludeAndroidResources = true
    }
  }

  lint {
    checkReleaseBuilds = false
    abortOnError = false
  }
}

// ✅ تنظیمات Secrets برای خواندن از local.properties
secrets {
  propertiesFileName = "local.properties"
  defaultPropertiesFileName = "local.properties"
}

googleServices {
  missingGoogleServicesStrategy = MissingGoogleServicesStrategy.WARN
}

dependencies {
  implementation(platform(libs.androidx.compose.bom))
  implementation(platform(libs.firebase.bom))
  implementation(libs.androidx.activity.compose)
  implementation(libs.androidx.compose.material.icons.core)
  implementation(libs.androidx.compose.material.icons.extended)
  implementation(libs.androidx.compose.material3)
  implementation(libs.androidx.compose.ui)
  implementation(libs.androidx.compose.ui.graphics)
  implementation(libs.androidx.compose.ui.tooling.preview)
  implementation(libs.androidx.core.ktx)
  implementation(libs.androidx.lifecycle.runtime.compose)
  implementation(libs.androidx.lifecycle.runtime.ktx)
  implementation(libs.androidx.lifecycle.viewmodel.compose)
  implementation(libs.androidx.navigation.compose)
  implementation("androidx.credentials:credentials:1.2.2")
  implementation("androidx.credentials:credentials-play-services-auth:1.2.2")
  implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
  implementation(libs.androidx.room.ktx)
  implementation(libs.androidx.room.runtime)
  implementation(libs.coil.compose)
  implementation(libs.converter.moshi)
  implementation(libs.converter.gson)
  implementation("com.google.firebase:firebase-auth")
  implementation("com.google.firebase:firebase-firestore")
  implementation("com.google.firebase:firebase-storage")
  implementation(libs.kotlinx.coroutines.android)
  implementation(libs.kotlinx.coroutines.core)
  implementation(libs.logging.interceptor)
  implementation(libs.moshi.kotlin)
  implementation(libs.okhttp)
  implementation(libs.retrofit)
  implementation("com.google.mediapipe:tasks-vision:0.10.14")
  implementation("com.google.android.gms:play-services-mlkit-image-labeling:16.0.8")
  implementation("androidx.browser:browser:1.8.0")
  implementation("androidx.appcompat:appcompat:1.6.1")
  implementation("com.google.firebase:firebase-appcheck-playintegrity")
  implementation("com.google.firebase:firebase-appcheck-debug")

  // ✅ CameraX
  implementation(libs.androidx.camera.core)
  implementation(libs.androidx.camera.camera2)
  implementation(libs.androidx.camera.lifecycle)
  implementation(libs.androidx.camera.view)

  // ✅ OpenCV
  implementation("com.quickbirdstudios:opencv:4.5.3.0")
  implementation("com.google.zxing:core:3.5.3")

  // ✅ Gemini AI SDK (انتقال یافته به داخل بلوک اصلی)
  implementation("com.google.ai.client.generativeai:generativeai:0.9.0")

  testImplementation(libs.androidx.compose.ui.test.junit4)
  testImplementation(libs.androidx.core)
  testImplementation(libs.androidx.junit)
  testImplementation(libs.junit)
  testImplementation(libs.kotlinx.coroutines.test)
  testImplementation(libs.robolectric)
  testImplementation(libs.roborazzi)
  testImplementation(libs.roborazzi.compose)
  testImplementation(libs.roborazzi.junit.rule)

  androidTestImplementation(platform(libs.androidx.compose.bom))
  androidTestImplementation(libs.androidx.compose.ui.test.junit4)
  androidTestImplementation(libs.androidx.espresso.core)
  androidTestImplementation(libs.androidx.junit)
  androidTestImplementation(libs.androidx.runner)

  debugImplementation(libs.androidx.compose.ui.test.manifest)
  debugImplementation(libs.androidx.compose.ui.tooling)

  "ksp"(libs.androidx.room.compiler)
  "ksp"(libs.moshi.kotlin.codegen)
}