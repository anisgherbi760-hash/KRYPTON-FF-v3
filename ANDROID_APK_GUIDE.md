# KRYPTON FF — Android APK Build & Integration Guide

This guide details the native Android APK wrapper for **KRYPTON FF**, configured to load the live production website directly from Vercel (`https://krypton-ff-v3-chi.vercel.app/`).

---

## 1. Architecture & Live Syncing
- **Native Wrapper**: Built using Capacitor and Kotlin with a custom `MainActivity` configured for optimal WebView performance.
- **Live Vercel URL**: The app loads `https://krypton-ff-v3-chi.vercel.app/` directly. 
- **Zero-Update Web Deployments**: Any future frontend or backend updates pushed to Vercel will appear instantly in the Android app **without requiring a new APK installation**.
- **Package Name**: `com.kryptonff.app`

---

## 2. Key Android Features Implemented
1. **JavaScript & DOM Storage**: Fully enabled in `MainActivity.java` for persistent client states and caching.
2. **Session & Cookie Persistence**: Android `CookieManager` is enabled by default to persist user login sessions and authentication tokens across app restarts.
3. **File Uploads & Image Selection**: Capacitor and WebView web chrome client handle image selection and file attachments (e.g. Flexy Ooredoo payment proof uploads).
4. **Black & Red Splash Screen**: Styled with KRYPTON FF branding (`#090D12` background and professional splash assets).
5. **Launcher Icons**: Configured across all density buckets (`mipmap-*`).
6. **HTTPS Security**: Enforces secure encrypted communication (`cleartext: false`).
7. **Cache & Deployment Policies**: Uses standard web cache mode (`LOAD_DEFAULT`) allowing Vercel cache headers to control caching while keeping API endpoints fresh.

---

## 3. How to Build the Signed Release APK in Android Studio

If you wish to compile the signed APK locally or on your CI/CD pipeline:

1. **Open Android Studio**:
   - Select **Open an Existing Project**.
   - Navigate to your project folder and select the **`android`** directory (`/app/applet/android`).

2. **Sync Project with Gradle Files**:
   - Android Studio will automatically download dependencies (Capacitor Android, AndroidX AppCompat, Core SplashScreen).

3. **Generate Signed Release APK**:
   - Go to **Build** > **Generate Signed Bundle / APK...**
   - Choose **APK** and click **Next**.
   - Select an existing keystore or click **Create new...** to generate a signing key.
   - Fill in your keystore password, key alias, and validity.
   - Select **release** build variant and check **V1 (Signature Schemes)** and **V2 (Full APK Signature)**.
   - Click **Finish**.

4. **Locate Your APK**:
   - Once the build succeeds, Android Studio will output your signed production APK at:
     `android/app/build/outputs/apk/release/app-release.apk`

---

## 4. Environment Requirements for Local Android Builds
- **Android Studio Iguana / Jellyfish** (or latest)
- **Android SDK Platform 34+**
- **Gradle 8+** (handled automatically via wrapper)
