# Pawchio

Pawchio is now an Expo-based React Native app that runs on iOS, Android, and web from a single native component codebase.

## Install

```bash
npm install
```

## Run locally

```bash
npm run web
npm run android
npm run ios
```

These are direct Expo local-run commands:

- `web` starts Expo web and fronts it with a local HTTPS proxy so the browser session serves on a secure `https://localhost:<port>` URL for GPS testing
- `android` runs `expo start --android`
- `ios` runs `expo start --ios`

Platform notes:

- `android` and `ios` now start the Expo dev server like a mobile QR flow.
- Open the app on your phone with Expo Go by scanning the QR code from the terminal.
- This avoids local Android SDK and Xcode simulator requirements for basic development.
- The first `npm run web` on a machine will add the local mkcert CA to the browser trust store and generate trusted localhost certificates automatically, so the secure web URL should open without the usual browser certificate warning.

## Build artifacts

Android build:

```bash
npm run build:android
```

iOS build:

```bash
npm run build:ios
```

Notes:

- Android `build:android` produces an `.apk` with the current preview profile.
- iOS does not produce an APK. `build:ios` produces an iOS artifact such as an `.ipa`.
- These build commands use `eas.json` and require Expo/EAS authentication plus internet access.

## Structure

- `App.tsx`: root Expo entry
- `src/PawchioApp.tsx`: app shell and screen flow
- `src/sections`: feature screen groups
- `src/constants`: static app configuration such as badges and achievement templates
- `src/defaults.ts`: non-mock user/profile defaults and shared media helpers
- `src/ui.tsx`: shared React Native UI primitives
- `src/theme.ts`: colors, spacing, radius, and layout tokens
