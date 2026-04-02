# Pawchio

Pawchio is now an Expo-based React Native app that runs on iOS, Android, and web from a single native component codebase.

## Run

```bash
npm install
npm run start
```

Platform shortcuts:

```bash
npm run android
npm run ios
npm run web
```

## Structure

- `App.tsx`: root Expo entry
- `src/PawchioApp.tsx`: app shell and screen flow
- `src/sections`: feature screen groups
- `src/ui.tsx`: shared React Native UI primitives
- `src/data`: mock data used by the current prototype
- `src/theme.ts`: colors, spacing, radius, and layout tokens
