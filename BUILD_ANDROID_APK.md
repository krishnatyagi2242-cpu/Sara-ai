# SARA AI — Android APK Build Guide (Capacitor)

This project includes a complete Capacitor Android workspace inside `/android` with native Kotlin hardware bindings (`SaraDeviceControlPlugin.kt`) and official Capacitor plugins (`Camera`, `Device`, `Haptics`, `LocalNotifications`, `Preferences`, `Share`, `Clipboard`).

## Prerequisites

- Node.js 20+
- Java Development Kit (JDK 17)
- Android Studio (Koala / Ladybug or newer) with Android SDK 35 installed

## 1. Configure Production Backend URL

Because SARA AI routes Google Gemini, Grok, and ElevenLabs requests through `server.ts` so API keys never ship inside the APK:

1. Deploy the Express + Vite server (`npm run build && npm start`) to Cloud Run, Railway, Render, or your VPS with `GEMINI_API_KEY` (and optional `XAI_API_KEY`, `ELEVENLABS_API_KEY`) configured in server environment variables.
2. Set `VITE_API_BASE_URL=https://your-deployed-sara-backend.example.com` before building the web bundle for Android.

## 2. Build Web Bundle & Sync Capacitor Android

```bash
npm install
npm run build
npx cap sync android
```

## 3. Build Debug APK (Command Line)

```bash
cd android
./gradlew assembleDebug
```

Your debug APK will be generated at:
`android/app/build/outputs/apk/debug/app-debug.apk`

## 4. Build Signed Release APK (Android Studio)

1. Open the `/android` folder in Android Studio (`npx cap open android`).
2. Allow Gradle sync to finish.
3. Choose **Build > Generate Signed Bundle / APK... > APK**.
4. Create or select your `.jks` keystore and choose the `release` build variant.
5. Install onto a connected Android device via `adb install app-release.apk`.
