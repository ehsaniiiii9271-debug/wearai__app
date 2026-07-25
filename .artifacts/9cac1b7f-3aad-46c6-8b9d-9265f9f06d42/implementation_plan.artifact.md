# Implementation Plan - Resolve APK Security Warnings

The goal is to address the security warnings shown by Google Drive (Malware policy) and Google Play Protect (Unrecognized developer). This involves technical optimizations to the build process and providing instructions for official Google review.

## User Review Required

> [!IMPORTANT]
> **Play Protect "Unrecognized Developer" Warning**: This warning is standard for new apps not distributed through the Play Store. The technical changes below will improve the app's "reputation" with automated scanners, but the most effective solution is to submit the APK to Google for review (link provided in Verification Plan).

## Proposed Changes

### [Component Name] Build Configuration

#### [MODIFY] [app/build.gradle.kts](file:///C:/Users/pc/Downloads/New folder (2)/wearai/app/build.gradle.kts)
- Lower `compileSdk` and `targetSdk` to **35** (current stable Android 15). API 36 is still in preview and may trigger false positives in security scanners.
- Explicitly enable **V2 and V3 signing** in the release signing configuration.
- Add an APK naming rule to avoid generic names like `app-release.apk` which can be flagged by cloud storage providers.

### [Component Name] ProGuard / R8

#### [MODIFY] [app/proguard-rules.pro](file:///C:/Users/pc/Downloads/New folder (2)/wearai/app/proguard-rules.pro)
- Add rules to remove `Log` statements in release builds, which can sometimes leak sensitive info or look suspicious to scanners.

---

## Verification Plan

### Automated Tests
- Run `./gradlew :app:assembleRelease` to ensure the APK builds correctly with the new configurations.

### Manual Verification
1. **Analyze APK**: Use Android Studio's **Build > Analyze APK** to verify it is signed with V2/V3 schemes.
2. **Submit for Review**: The user should submit the signed APK to the [Google Play Protect Appeals](https://support.google.com/googleplay/android-developer/contact/protect_appeals) form. This is the official way to remove the "Malware" flag if it persists.
3. **Google Drive Re-upload**: After changing the APK name and lowering the SDK version, re-upload to Google Drive to see if the malware flag is cleared.
