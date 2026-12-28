---
name: swift
description: Use when writing, reviewing or fixing Swift, SwiftUI, an iPhone, iPad or Mac app, an Xcode or Swift package build error, "sending risks causing data races", actors, saving data on the device, Keychain, or Apple's on-device AI model. Covers Swift 6.2 isolation settings, SwiftUI state traps, storage that loses data, and test commands that lie.
from: ecc/swift-concurrency-6-2, ecc/swiftui-patterns, ecc/swift-actor-persistence, ecc/swift-protocol-di-testing, ecc/foundation-models-on-device, ecc/swift-reviewer, ecc/swift-build-resolver, agent-studio/ios-expert, agent-studio/ios-pro
---

# Swift

The same Swift source means different things under different build settings. Read the settings before you reason about threads, and read the minimum OS version before you pick an API.

## Look first

- Minimum OS: `IPHONEOS_DEPLOYMENT_TARGET` in the Xcode project or `platforms:` in `Package.swift`. It decides `@Observable` and SwiftData (iOS 17), Foundation Models and Liquid Glass (iOS 26). Ask before raising it: old phones stop getting updates.
- Language mode, default isolation and upcoming features. An app target made in Xcode 26 and a Swift package beside it usually differ, so code moved between them changes behaviour.
- No Mac means no iOS build, simulator or signing. On Windows or Linux only packages without Apple frameworks compile. Say so early, and use a Mac CI runner.

## Concurrency

- The claim "in Swift 6.2 async functions stay on the caller's actor" is only true with `NonisolatedNonsendingByDefault` on (part of Approachable Concurrency in Xcode). Without it a `nonisolated async` function leaves the actor. The compiler version alone does not tell you.
- For a package that should behave like a new app target, with `swift-tools-version: 6.2`:

```swift
swiftSettings: [
    .defaultIsolation(MainActor.self), // app and UI targets, not general libraries
    .enableUpcomingFeature("NonisolatedNonsendingByDefault"),
    .enableUpcomingFeature("InferIsolatedConformances"),
]
```

- With those settings, heavy work called from the UI stays on the main thread even though it is `async`. Symptom: the spinner freezes. Mark that one function `@concurrent`, after Instruments shows it is the cost.
- A main-actor type that must meet a plain protocol: use an isolated conformance (`extension Model: @MainActor Exportable`), not `nonisolated` plus an unsafe escape.
- `@unchecked Sendable` and `nonisolated(unsafe)` turn the check off, not the race. Accept them only with a named lock or queue in a comment.
- An actor can run other calls during every `await`. Check, `await`, then write is a race inside an actor. Re-check after the `await`, or store the running `Task` so that a second caller joins it (the usual cause of double token refresh).
- `Task {}` in a view or model is not cancelled when the screen goes away. Prefer `.task` or `.task(id:)`. Treat `CancellationError` as silence, not as an error message.
- Turn on strict checking one target at a time, leaf modules first.

## SwiftUI

- iOS 17 and later: `@Observable`. Below that: `ObservableObject` with `@StateObject`. Do not mix both in one model.
- Built before Xcode 27, `@State private var model = Model()` runs `Model()` each time the parent rebuilds the view and throws the extra ones away. `@StateObject` did not. Xcode 27 builds it once (iOS 17 and later). Keep `init` free of work, and start loading in `.task`.
- `.task` runs again when the view reappears, for example after going back. Guard against loading twice and against resetting the scroll position.
- `(try? await load()) ?? []` shows "nothing here" when the network failed. Model loading, loaded, empty and failed as an enum.
- `ForEach` over indices, or an `id` made in `body`, breaks animation, focus and text entry. Use the item's stored ID.
- Changing `.id()` or switching between `if` branches makes a new view and loses its state.
- Skip `AnyView` in lists. Look for a view that reads too much of the model before you add `Equatable`.
- Glass effects: put neighbours in one `GlassEffectContainer`, and check text contrast on a busy background and with Reduce Transparency on.

## Data on the device

- The common "actor with a JSON file" store returns an empty cache when decoding fails, and the next save overwrites the user's file. Only "file does not exist" may mean empty. On any other error keep the old file, move it aside and report it.
- It also updates memory before the write. If the write throws, screen and disk differ. Write first, then swap the cache.
- SwiftData: models and `ModelContext` do not cross actors. Pass `persistentModelID` and fetch again, or use `@ModelActor`. Add a `VersionedSchema` before the first release, not at the first change.
- iCloud sync with SwiftData: every property needs a default or is optional, relationships are optional, and unique constraints are not allowed. Decide on sync before you design the model.
- Tokens go in the Keychain, never `UserDefaults`. Background work needs `kSecAttrAccessibleAfterFirstUnlock`, or it fails only while the phone is locked. Keychain items survive deleting the app, so clear stale logins on first launch.
- Nothing in the app bundle is secret. `.xcconfig` keeps a key out of git, but the value ships in the app. Environment variables exist only when Xcode launches the app: reading one with `fatalError` as fallback crashes for every real user. Keep paid API keys on a server.

## On-device model (Foundation Models)

- Handle each `availability` case: device not eligible, Apple Intelligence off, model not ready. Design the screen that works without it first.
- Instructions, prompt, tool descriptions and output share one small context, 4,096 tokens at launch. Check the SDK for the current size. Catch the context-exceeded, guardrail and unsupported-language errors separately.
- One request at a time per session: disable the button while `isResponding`.
- Use `@Generable` types, not parsed text. Put reasoning-like fields before the answer field, because fields are generated in declaration order.
- Many examples return `ToolOutput` from a tool. That is from the early betas. Return a `String` or a `@Generable` value.

## Build errors

- Fix the first error, then rebuild. Later ones are often echoes.
- "Unable to type-check this expression in reasonable time": split the `body` or annotate a type. The marked line is often not the wrong one. Comment out halves.
- Package trouble, in this order: `swift package resolve`, then `swift package reset`, then delete that project's DerivedData folder. Do not delete `Package.resolved` to fix a build: it upgrades everything.
- Missing certificate or profile: stop and ask the person. Code changes cannot fix it.
- Typed throws (`throws(LoadError)`) means every error that leaves the function must be that exact type. Keep plain `throws` across module borders.

## Prove it

- A package: `swift build` and `swift test`. An app, or a package that imports UIKit, needs the simulator. `swift test` builds for the Mac and says nothing about it:

```bash
xcrun simctl list devices available
set -o pipefail
xcodebuild test -scheme App -destination 'platform=iOS Simulator,name=<a listed name>' 2>&1 | tail -40
```

- False passes: piping to `tail` without `pipefail` hides a failed build. "Executed 0 tests" from XCTest is normal when tests use Swift Testing, so look for the Swift Testing line too, and require a number above zero.
- Run the tests once with the Thread Sanitizer (`-enableThreadSanitizer YES`) if you touched shared state or any unchecked escape.
- In the simulator: largest text size, dark mode, VoiceOver through the new screen, airplane mode, and kill the app right after a save.
- Memory, speed, camera, push and background work: a real phone, Release build. Simulator timings mean nothing.
