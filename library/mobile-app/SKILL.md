---
name: mobile-app
description: 'Use when someone wants a phone app, for iPhone, Android or both: choosing between native, React Native with Expo, Flutter or a web app, building screens, push notifications, offline use, app signing, TestFlight, or getting into the App Store or Google Play. Covers the choice, bugs that appear only in release builds, over-the-air updates, and store rules that cause rejection.'
from: ecc/react-native-patterns, ecc/dart-flutter-patterns, ecc/flutter-dart-code-review, ecc/android-clean-architecture, ecc/compose-multiplatform-patterns, ecc/kotlin-reviewer, agent-studio/expo-framework-rule, agent-studio/expo-mobile-developer, agent-studio/android-expert, agent-studio/mobile-ux-reviewer, agent-studio/aso-specialist
---

# Mobile app

The code is the smaller half. Accounts, signing, review and testers take weeks of calendar time, so start them on the first day. And a released version cannot be taken back.

## Ask first

- Must it be in a store? A web app that installs to the home screen is enough for many tools: no review, no fee, instant updates. A store app is worth it for reliable push, background work, sensors, widgets, or because customers look there.
- One platform or both? Does a web app or a React codebase exist already?
- Does it sell something digital, let people post, or need an account? Each brings store rules (below).
- Who owns the developer accounts? It should be the person or their company, never a contractor. Enrolment can take days, and longer for a company.

## Choose

| Situation                                                                | Take                                                             |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| React or TypeScript already in use, normal screens, both platforms       | React Native with Expo                                           |
| Own visual style drawn the same everywhere, no React background          | Flutter                                                          |
| One platform only, or widgets, watch, AR, heavy background or audio work | Native: SwiftUI or Jetpack Compose                               |
| Good Android app in Kotlin exists, iPhone wanted                         | Kotlin Multiplatform for the logic, then decide on the interface |
| Existing app                                                             | What it uses. Do not rewrite to fix speed before you measure     |

No Mac: Expo's cloud build and a real iPhone work. Native iOS and local iPhone builds with Flutter do not. No opinion from the person and no special need: Expo.

## Rules for every app

- Everything in the app can be read by anyone. Paid API keys and permission checks live on the server.
- Tokens go in Keychain or Keystore storage (`expo-secure-store`, `flutter_secure_storage`), not AsyncStorage or preferences. Keep the value small, about 2 KB.
- Ask for a permission at the moment of use, after your own short explanation. iOS shows its dialog once. After a "no", offer a link to Settings and keep the rest working.
- Several requests that fail with 401 together must share one token refresh. If each refreshes, rotating tokens log the user out.
- Design for no network: keep the last data on screen, say that it is old, and do not lose what was typed.
- Android kills background apps. Save form state (`rememberSaveable`, `SavedStateHandle`), or it is gone when the user returns from the camera.
- Neither system runs your code on schedule. Android periodic work has a 15 minute minimum, iOS decides alone. For "at 9:00" use a local notification or a server push.
- Touch targets 44 pt on iOS, 48 dp on Android. Test with the largest text size, the keyboard open and content under the system bars: Android 15 and later draws edge to edge.
- Ship a minimum-version check in version 1. It is the only way to retire a broken release.

## React Native and Expo

- Use a development build, not Expo Go, once you need push or any extra native module.
- Add packages with `npx expo install`, which picks the version for your SDK. Then run `npx expo-doctor`.
- Only variables that start with `EXPO_PUBLIC_` reach the app, and they are public. A published example sets `API_URL` and reads `EXPO_PUBLIC_API_URL`: that is `undefined`. Updates over the air do not read the `env` block in `eas.json`, so check the value after an update too.
- `{count && <Row />}` with a count of 0 crashes: a bare number outside `<Text>`. Write `count > 0 &&`.
- An over-the-air update carries JavaScript and assets only. If native code changed and the runtime version did not, the update crashes installed apps. Use the `fingerprint` policy, or raise the version with every native change.
- Do not reload for an update each time the app comes to the front: it wipes what the user was typing. Apply it at the next cold start.
- Long lists: `FlashList` or `FlatList`, never `map` in a `ScrollView`.

## Flutter

- Network works in debug and fails in release on Android: the `INTERNET` permission is only in the debug manifest. Add it to `android/app/src/main/AndroidManifest.xml`.
- `String.fromEnvironment` is empty unless each release build passes `--dart-define`. Fail at start if it is empty.
- A `Future` created inside `build` for a `FutureBuilder` runs again on every rebuild. Create it in `initState` or a provider.
- After each `await`, check `context.mounted` before you use the context.
- `pumpAndSettle` never settles while a spinner turns. Use `pump(duration)`.

## Android with Compose

- Modifier order is behaviour, not style. `padding` before `background` is an outer margin. `clickable` after `padding` makes the touch area smaller. There is no single right order.
- Do not wrap every lambda in `remember`. Current Compose compilers do it. Measure in a release build first: debug is much slower.
- A search that starts a new `launch` per key press lets an old answer overwrite a new one. Use `flatMapLatest`.
- Collect with `collectAsStateWithLifecycle`.

## Release builds

- R8 shrinks release builds. Crashes with JSON classes or reflection appear only there. Test the release build, not debug.
- Google signs the app that users install. Google sign-in, app links and Maps keys need the SHA fingerprint of the **Play signing key** from the Play Console as well as your own. Symptom: works from your computer, fails from the store.
- The bundle ID and package name are permanent after the first upload. Agree on them early.
- iOS push tokens for development and production are different. Test push through TestFlight.
- A missing usage text in `Info.plist` crashes at the permission request.

## Into the stores

Rules and dates change: read both current policy pages before you submit.

- **Google Play**: new personal accounts must run a closed test with at least 12 testers for 14 days in a row before production access. Find the testers in week one. Upload an `.aab`. The required target API level rises every year around the end of August.
- **App Store**: internal TestFlight needs no review, external testers do. Builds expire after 90 days. Apple sets a minimum Xcode and SDK for uploads each spring.
- Common rejections, so build these in:
  - a login wall without a working demo account in the review notes
  - account creation without account deletion inside the app (Google also wants a web link for it)
  - digital goods sold without the store's payment system. Physical goods and services must not use it. Rules differ by country
  - social login without an equal privacy-friendly option such as Sign in with Apple
  - posts by users without report, block and a contact address
  - a website in a shell with nothing app-like
  - privacy answers that do not match what the included SDKs collect, or a missing privacy manifest
- Text limits: App Store name 30, subtitle 30, keywords 100. Google Play title 30 (older guides say 50), short description 80, full 4,000.
- Roll out in steps (phased release, staged rollout) and watch crashes before you widen it. You can stop a rollout, not undo it. A fix needs a higher build number.

## Prove it

- Install the release build on one real iPhone and one cheap Android phone from TestFlight and the Play internal track, not over a cable.
- On each: fresh install, update over the previous version with data in it, airplane mode, permission refused, log out and in, a link that opens the app cold.
- Android process death: put the app in the background, run `adb shell am kill <package>`, reopen it from recents. Typed text must still be there.
- Walk the main task with VoiceOver and TalkBack.
- False passes: Expo Go, the simulator, a debug build, fast office Wi-Fi, and `localhost`, which on a phone means the phone.
- Force one test crash in the release build and see it, with readable names, in the crash tool.
