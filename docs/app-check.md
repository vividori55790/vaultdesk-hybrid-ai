> Documentation index: https://firebase.google.com/docs/ai-logic/llms.txt

When you call an API directly from a mobile or web app, the API is vulnerable to
abuse by unauthorized clients. **If you want to call the Gemini API directly
from your mobile or web app, you need to help protect it from abuse by using
Firebase AI Logic and
*enforcing [Firebase App Check](https://firebase.google.com/docs/app-check.md.txt)*** . When you enforce
App Check, it will only allow incoming requests that are verified to be from
your actual app and/or an untampered device.
[Video](https://www.youtube.com/watch?v=YoZhjftm6v4)

[Jump to set up instructions](https://firebase.google.com/docs/ai-logic/app-check.md.txt#set-up-app-check)

Firebase AI Logic provides a proxy gateway that lets you integrate with
Firebase App Check and protect the Gemini API when it's called directly
by your mobile and web apps. When App Check is enforced for
Firebase AI Logic, it helps protect both the Gemini Developer API
and the Agent Platform Gemini API (formerly Vertex AI).

App Check for Firebase AI Logic also supports
[*replay protection*](https://firebase.google.com/docs/ai-logic/app-check.md.txt#replay-protection), which means an App Check token
can only be used once.

<br />

> [!CAUTION]
>
> **It's *critical* that App Check is enforced as early as
> possible** --- especially before you commit your app to a publicly
> available source code control system, share your app, or make your app
> publicly available.
>
>
> **On November 2, 2026, Firebase automatically enforced
> Firebase App Check for Firebase AI Logic in all projects** to
> help protect the Gemini API from abuse. Learn more about this
> auto-enforcement in the
> [App Check FAQs](https://firebase.google.com/docs/ai-logic/faq-and-troubleshooting.md.txt#security-app-check).

## High-level summary of how App Check works

With App Check, devices running your app use an app or device attestation
provider that verifies one or both of the following:

- Requests originate from your authentic app
- Requests originate from an authentic, untampered device

This attestation is attached to every request your app makes using a
Firebase AI Logic SDK. When App Check is enforced, requests from clients
without a valid attestation will be rejected, as will any request originating
from an app or platform you haven't authorized.

When setting up App Check, consider adding
[*replay protection*](https://firebase.google.com/docs/ai-logic/app-check.md.txt#replay-protection), which makes App Check tokens
*one-time-use only*. This option offers enhanced protection beyond the baseline
protection and lets you set an appropriate level of protection for your app and
use cases.

You can find [detailed information about App Check](https://firebase.google.com/docs/app-check.md.txt) in its
documentation, including descriptions of attestation providers as well as any
applicable [quotas and limits](https://firebase.google.com/docs/app-check.md.txt#quotas_limits).

## Set up App Check

The following instructions are optimized for setting up Firebase App Check
enforcement for Firebase AI Logic.

### **Step 1** : Enforce App Check

On November 2, 2026, Firebase automatically enforced
App Check for Firebase AI Logic in all projects to help protect the
Gemini API from abuse. However, if App Check isn't enforced (for
example, if you delayed the November 2026 auto-enforcement), then you can
enforce App Check using the following instructions.

1. Check if App Check is already enforced for Firebase AI Logic.

   1. In the Firebase console, go to the **Security** \> **App Check** \>
      [**APIs** tab](https://console.firebase.google.com/project/_/appcheck/apps/products/?useAutoProject=true).

   2. Find the row for **Firebase AI Logic** . If it says **Unenforced**,
      then continue with the remainder of these instructions.

2. Click the row for Firebase AI Logic, and you'll see metrics graphs.
   Below those graphs, click **Set up**.

3. For **Baseline protection** , select **Enforced** , and then click
   **Continue**.

4. For **Replay protection** , select **Disabled** , and then click **Continue**.

   > [!NOTE]
   > **Note:** [Setting up *replay protection*](https://firebase.google.com/docs/ai-logic/app-check.md.txt#replay-protection) requires that you've enabled limited-use tokens in your app. Once you've done that, you can come back later to the Firebase console and set up replay protection options.

5. In the final screen, review the considerations for enforcing App Check
   to make sure that you're ready to enforce App Check. If you're ready,
   click **Continue**.

   You do ***not*** need to register your apps if you only want to enforce
   App Check and *only* use the debug provider with Firebase AI Logic
   in a pre-production app. However, when you're ready to release your app to
   end users, then you need to register your apps as part of setting up a
   production attestation provider (like App Attest, Play Integrity, or
   reCAPTCHA Enterprise).

### **Step 2**: Set up the debug provider for local development

For **local development** , you can set up the App Check *debug provider* and
still keep App Check enforced for Firebase AI Logic.

> [!CAUTION]
> **Keep your debug token and debug build private.** Don't commit your debug token to a public repository, and don't ship your debug token or debug build in production builds of your app.

### Swift

Here's how to use the debug provider while running your app in a simulator
interactively (for example, during local development):

1. In your Xcode project, import `FirebaseAppCheck` and initialize
   App Check with the debug provider factory *before* you configure
   `Firebase`.

   ```swift
   import SwiftUI
   import FirebaseCore
   import FirebaseAppCheck

   @main
   struct YourApp: App {
     init() {
       let providerFactory = AppCheckDebugProviderFactory()
   AppCheck.setAppCheckProviderFactory(providerFactory)
       FirebaseApp.configure()
     }

     var body: some Scene {
       WindowGroup {
         NavigationView {
           ContentView()
         }
       }
     }
   }
   ```
2. Obtain your debug token:

   1. Launch your app in the simulator or on your test device.

   2. Open the Xcode console and look for the App Check debug token.
      For example:

          <Warning> [AppCheckCore][I-GAC004001] App Check debug token: '123a4567-b89c-12d3-e456-789012345678'.

   3. Copy the token (for example, `123a4567-b89c-12d3-e456-789012345678`).

3. Register your debug token with App Check:

   1. In the Firebase console, go to the
      **Security** \> **App Check** \>
      [**Apps** tab](https://console.firebase.google.com/project/_/appcheck/apps/?useAutoProject=true).

   2. Find your app, click the overflow menu
      (), and then select
      **Manage debug tokens**.

   3. Follow the on-screen instructions to register your debug token.

For details about the debug provider (including how to get a new debug token),
see the
[official App Check docs](https://firebase.google.com/docs/app-check/ios/debug-provider.md.txt).

### Kotlin

Here's how to use the debug provider while running your app in an emulator
interactively (for example, during local development):

1. In your debug build, configure App Check to use the debug provider
   factory:

   ```kotlin
   Firebase.initialize(context = this)
   Firebase.appCheck.installAppCheckProviderFactory(
       DebugAppCheckProviderFactory.getInstance(),
   )
   ```
2. Obtain your debug token:

   1. Run your app in the emulator or on your test device.

   2. Look for the App Check debug token in your logs. For example:

          D DebugAppCheckProvider: Enter this debug secret into the allow list
          in the Firebase Console for your project: 123a4567-b89c-12d3-e456-789012345678

   3. Copy the token (for example, `123a4567-b89c-12d3-e456-789012345678`).

3. Register your debug token with App Check:

   1. In the Firebase console, go to the
      **Security** \> **App Check** \>
      [**Apps** tab](https://console.firebase.google.com/project/_/appcheck/apps/?useAutoProject=true).

   2. Find your app, click the overflow menu
      (), and then select
      **Manage debug tokens**.

   3. Follow the on-screen instructions to register your debug token.

For details about the debug provider (including how to get a new debug token),
see the
[official App Check docs](https://firebase.google.com/docs/app-check/android/debug-provider.md.txt).

### Java

Here's how to use the debug provider while running your app in an emulator
interactively (for example, during local development):

1. In your debug build, configure App Check to use the debug provider
   factory:

   ```java
   FirebaseApp.initializeApp(/*context=*/ this);
   FirebaseAppCheck firebaseAppCheck = FirebaseAppCheck.getInstance();
   firebaseAppCheck.installAppCheckProviderFactory(
           DebugAppCheckProviderFactory.getInstance());
   ```
2. Obtain your debug token:

   1. Run your app in the emulator or on your test device.

   2. Look for the App Check debug token in your logs. For example:

          D DebugAppCheckProvider: Enter this debug secret into the allow list
          in the Firebase Console for your project: 123a4567-b89c-12d3-e456-789012345678

   3. Copy the token (for example, `123a4567-b89c-12d3-e456-789012345678`).

3. Register your debug token with App Check:

   1. In the Firebase console, go to the
      **Security** \> **App Check** \>
      [**Apps** tab](https://console.firebase.google.com/project/_/appcheck/apps/?useAutoProject=true).

   2. Find your app, click the overflow menu
      (), and then select
      **Manage debug tokens**.

   3. Follow the on-screen instructions to register your debug token.

For details about the debug provider (including how to get a new debug token),
see the
[official App Check docs](https://firebase.google.com/docs/app-check/android/debug-provider.md.txt).

### Web

Here's how to use the debug provider while running your app from `localhost`
interactively (for example, during local development):

> [!WARNING]
> **Warning:** Do ***not*** try to enable `localhost` debugging by adding `localhost` to the allowed domains for reCAPTCHA. Doing so would allow anyone to run your app from their local machines!

1. In your debug build, enable debug mode by setting
   `self.FIREBASE_APPCHECK_DEBUG_TOKEN` to `true` before you initialize
   App Check. For example:

   ```javascript
   self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
   initializeAppCheck(app, { /* App Check options */ });
   ```
2. Visit your web app locally and open the browser's developer tools. In the
   debug console, you'll see a debug token:

       AppCheck debug token: "123a4567-b89c-12d3-e456-789012345678".
       You will need to safelist it in the Firebase console for it to work.

3. Register your debug token with App Check:

   1. In the Firebase console, go to the
      **Security** \> **App Check** \>
      [**Apps** tab](https://console.firebase.google.com/project/_/appcheck/apps/?useAutoProject=true).

   2. Find your app, click the overflow menu
      (), and then select
      **Manage debug tokens**.

   3. Follow the on-screen instructions to register your debug token.

For details about the debug provider (including how to get a new debug token),
see the
[official App Check docs](https://firebase.google.com/docs/app-check/web/debug-provider.md.txt).

### Dart

### iOS+

Here's how to use the debug provider while running your app in a simulator
interactively (for example, during local development):

1. Activate App Check with the debug provider right after you've
   initialized your Firebase app:

   ```dart
   import 'package:flutter/material.dart';
   import 'package:firebase_core/firebase_core.dart';

   // Import the firebase_app_check plugin
   import 'package:firebase_app_check/firebase_app_check.dart';

   Future<void> main() async {
     WidgetsFlutterBinding.ensureInitialized();
     await Firebase.initializeApp();
     await FirebaseAppCheck.instance.activate(
       // Set appleProvider to `AppleProvider.debug`
       appleProvider: AppleProvider.debug,
     );
     runApp(App());
   }
   ```
2. Enable debug logging in your Xcode project:

   1. Open **Product \> Scheme \> Edit scheme**.
   2. Select **Run** from the left menu, and then select the **Arguments** tab.
   3. In the **Arguments Passed on Launch** section, add `-FIRDebugEnabled`.
3. Obtain your debug token:

   1. Open `ios/Runner.xcworkspace` with Xcode and run your app in the
      simulator or on your test device.

   2. Open the Xcode console and look for the App Check debug token.
      For example:

          <Warning> [AppCheckCore][I-GAC004001] App Check debug token: '123a4567-b89c-12d3-e456-789012345678'.

   3. Copy the token (for example,
      `123a4567-b89c-12d3-e456-789012345678`).

4. Register your debug token with App Check:

   1. In the Firebase console, go to the
      **Security** \> **App Check** \>
      [**Apps** tab](https://console.firebase.google.com/project/_/appcheck/apps/?useAutoProject=true).

   2. Find your app, click the overflow menu
      (), and then select
      **Manage debug tokens**.

   3. Follow the on-screen instructions to register your debug token.

### Android

Here's how to use the debug provider while running your app in an emulator
interactively (for example, during local development):

1. Activate App Check with the debug provider right after you've
   initialized your Firebase app:

   ```dart
   import 'package:flutter/material.dart';
   import 'package:firebase_core/firebase_core.dart';

   // Import the firebase_app_check plugin
   import 'package:firebase_app_check/firebase_app_check.dart';

   Future<void> main() async {
     WidgetsFlutterBinding.ensureInitialized();
     await Firebase.initializeApp();
     await FirebaseAppCheck.instance.activate(
       // Set androidProvider to `AndroidProvider.debug`
       androidProvider: AndroidProvider.debug,
     );
     runApp(App());
   }
   ```
2. Obtain your debug token:

   1. Run your app in the emulator or on your test device.

   2. Look for the App Check debug token in your logs. For example:

          D DebugAppCheckProvider: Enter this debug secret into the allow list
          in the Firebase Console for your project: 123a4567-b89c-12d3-e456-789012345678

   3. Copy the token (for example,
      `123a4567-b89c-12d3-e456-789012345678`).

3. Register your debug token with App Check:

   1. In the Firebase console, go to the
      **Security** \> **App Check** \>
      [**Apps** tab](https://console.firebase.google.com/project/_/appcheck/apps/?useAutoProject=true).

   2. Find your app, click the overflow menu
      (), and then select
      **Manage debug tokens**.

   3. Follow the on-screen instructions to register your debug token.

### Web

Here's how to use the debug provider while running your app from
`localhost` interactively (for example, during local development):

> [!WARNING]
> **Warning:** Do ***not*** try to enable `localhost` debugging by adding `localhost` to the allowed domains for reCAPTCHA. Doing so would allow anyone to run your app from their local machines!

1. In the file `web/index.html`, enable debug mode by setting
   `self.FIREBASE_APPCHECK_DEBUG_TOKEN` to `true`:

   ```html
   <body>
     <script>
       self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
     </script>

     ...

   </body>
   ```
2. Run your web app locally and open the browser's developer tools. In
   the debug console, you'll see a debug token:

       AppCheck debug token: "123a4567-b89c-12d3-e456-789012345678".
       You will need to safelist it in the Firebase console for it to work.

   This token is stored locally in your browser and will be used whenever
   you use your app in the same browser on the same machine. If you want
   to use the token in another browser or on another machine, set
   `self.FIREBASE_APPCHECK_DEBUG_TOKEN` to the token string instead of
   `true`.
3. Register your debug token with App Check:

   1. In the Firebase console, go to the
      **Security** \> **App Check** \>
      [**Apps** tab](https://console.firebase.google.com/project/_/appcheck/apps/?useAutoProject=true).

   2. Find your app, click the overflow menu
      (), and then select
      **Manage debug tokens**.

   3. Follow the on-screen instructions to register your debug token.

For details about the debug provider (including how to get a new debug token),
see the
[official App Check docs](https://firebase.google.com/docs/app-check/flutter/debug-provider.md.txt).

### Unity

Here's how to use the debug provider while running your app in an emulator
interactively (for example, during local development):

1. In the Firebase console, create a debug token:

   1. In the Firebase console, go to the **Security** \> **App Check** \>
      [**Apps** tab](https://console.firebase.google.com/project/_/appcheck/apps/?useAutoProject=true).

   2. Find your app, click the overflow menu
      (), and then select
      **Manage debug tokens**.

   3. Follow the on-screen instructions to create a new debug token.

2. In your app's initialization code, add the following:

   ```c#
   using Firebase.AppCheck;

   void InitializeFirebase() {
     // Configure the Debug Provider factory with your debug token.
     DebugAppCheckProviderFactory.Instance.SetDebugToken("YOUR_DEBUG_TOKEN");

     // Set App Check to use the debug provider factory
     FirebaseAppCheck.SetAppCheckProviderFactory(
       DebugAppCheckProviderFactory.Instance);

     // Proceed to initialize Firebase as normal
   }
   ```

For details about the debug provider (including how to get a new debug token),
see the
[official App Check docs](https://firebase.google.com/docs/app-check/unity/debug-provider.md.txt).

### **Step 3** : Set up App Check for end-users and production

When you're ready to release your app to end-users, then you need to register
your apps and set up a *production attestation provider* (like App Attest, Play
Integrity, or reCAPTCHA Enterprise).

1. Choose a production attestation provider, and follow the implementation
   instructions at the following links:

   - **Apple platforms** : [DeviceCheck](https://firebase.google.com/docs/app-check/ios/devicecheck-provider.md.txt) or [App Attest](https://firebase.google.com/docs/app-check/ios/app-attest-provider.md.txt) or [reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/ios/recaptcha-enterprise-provider.md.txt)
   - **Android** : [Play Integrity](https://firebase.google.com/docs/app-check/android/play-integrity-provider.md.txt) or [reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/android/recaptcha-enterprise-provider.md.txt)
   - **Web** : [reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider.md.txt)
   - **Flutter** : Supports [all the providers above](https://firebase.google.com/docs/app-check/flutter/default-providers.md.txt), including [reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/flutter/recaptcha-enterprise-provider.md.txt)  
     If you're using older plugin versions, see the [note about special instantiation](https://firebase.google.com/docs/ai-logic/app-check.md.txt#instantiation-flutter) below for Flutter and App Check.
   - **Unity** : Supports [all the providers above](https://firebase.google.com/docs/app-check/unity/default-providers.md.txt) (support for reCAPTCHA Enterprise is coming soon)

   Note that if none of these attestation providers are sufficient for your
   needs, then you can
   [implement a custom provider](https://firebase.google.com/docs/app-check/custom-provider.md.txt) that uses
   either a third-party attestation provider or your own attestation
   techniques.
2. *(Recommended)*
   [Enhance protection by adding ***replay protection***](https://firebase.google.com/docs/ai-logic/app-check.md.txt#replay-protection),
   which means an App Check token can only be used once.

<br />

**Special instantiation required for Flutter if using older plugin versions**

<br />

|---|
| *Click your Gemini API provider to view provider-specific content and code on this page.* <button value="dev" default="">Gemini Developer API</button> <button value="vertex">Vertex AI Gemini API</button> |

This special instantiation is only required if your app uses the Flutter plugin
`firebase_ai` v3.11.0 or lower (BoM v4.12.0 or lower). If your app uses a newer
version of the plugin, this special instantiation isn't needed.

> [!NOTE]
> **Note:** Firebase recommends using the [latest versions of SDKs, plugins, and tools](https://firebase.google.com/support/releases.md.txt#latest-versions) so that you have access to the latest features, bug fixes, etc.

If you enforce App Check, then in Flutter apps that use older plugin
versions, you need to explicitly pass in App Check during instantiation,
like so:

```dart

// ...

// During instantiation, enable usage of limited-use tokens
final ai = await FirebaseAI.googleAI(
  // For Flutter plugin v3.11.0 or lower (BoM v4.12.0 or lower), pass in App Check explicitly.
  appCheck: FirebaseAppCheck.instance,
  useLimitedUseAppCheckTokens: true,
);

// ...

```

<br />

<br />

## Enhance protection by adding replay protection

|---|
| **We recommend using the latest SDK versions, but *make sure you're using at minimum one of these versions to use replay protection:*** Apple platforms v12.2.0+ \| Android BoM v34.14.0+ (App Check v19.1.0+) \| Web v12.14.0+ \| Flutter v4.15.0+ (App Check v4.10.0+) \| Unity v13.12.0+ |

By default, App Check uses *session tokens* which have a configurable
time to live (TTL) between 30 minutes and 7 days.
These session tokens are cached by the App Check SDK, are sent along with
requests from your app, and can be re-used until their TTL expires. Using
session tokens is considered *baseline protection*.

However, you can enhance protection beyond this baseline protection by enforcing
*replay protection* , which uses *limited-use tokens* instead. When replay
protection is enforced, the following happens:

- App Check will block requests to Firebase AI Logic that use
  *session tokens* . Instead, App Check will only **allow** a request to
  Firebase AI Logic if it uses a ***newly-minted limited-use token***.

- After the limited-use token is verified, the token is consumed so that it can
  be used only once, which prevents replay attacks.

- The App Check SDK generates a new limited-use token for *each* request.
  Note that this process can impact your requests by adding some latency and
  sometimes cost (depending on your attestation provider).

### Set up and enforce replay protection

|---|
| *Click your Gemini API provider to view provider-specific content and code on this page.* <button value="dev" default="">Gemini Developer API</button> <button value="vertex">Agent Platform Gemini API</button> |

Here's how to set up and enforce replay protection:

1. If you haven't already,
   [**set up App Check**](https://firebase.google.com/docs/ai-logic/app-check.md.txt#set-up-app-check) by
   following the instructions earlier on this page.

2. **Enable usage of limited-use tokens.**

   In your app during instantiation, set the `useLimitedUseAppCheckTokens`
   parameter to `true`:

   ### Swift

   ```swift

   // ...

   // During instantiation, enable usage of limited-use tokens.
   let ai = FirebaseAI.firebaseAI(
     backend: .googleAI(),
     useLimitedUseAppCheckTokens: true
   )

   // ...

   ```

   ### Kotlin

   ```kotlin

   // ...

   // During instantiation, enable usage of limited-use tokens.
   val ai = Firebase.ai(
     backend = GenerativeBackend.googleAI(),
     useLimitedUseAppCheckTokens = true
   )

   // ...

   ```

   ### Java

   ```java

   // ...

   // During instantiation, enable usage of limited-use tokens.
   FirebaseAI ai = FirebaseAI.getInstance(
     /* backend: */ GenerativeBackend.googleAI(),
     /* useLimitedUseAppCheckTokens: */ true
   );

   // ...

   ```

   ### Web

   ```javascript

   // ...

   // During instantiation, enable usage of limited-use tokens.
   const ai = getAI(firebaseApp, {
     backend: new GoogleAIBackend(),
     useLimitedUseAppCheckTokens: true
   });

   // ...

   ```

   ### Dart

   ```dart

   // ...

   // During instantiation, enable usage of limited-use tokens
   final ai = await FirebaseAI.googleAI(
     useLimitedUseAppCheckTokens: true,
   );

   // ...

   ```

   ### Unity

   ```c#
   // ...

   // During instantiation, enable usage of limited-use tokens
   var ai = FirebaseAI.GetInstance(
     useLimitedUseAppCheckTokens: true
   );

   // ...
   ```

   > [!NOTE]
   > **Note:** Consider setting up limited-use tokens to be a Firebase Remote Config parameter so that you can control its setting remotely rather than having it hard-coded in your app. Learn more about [using Remote Config](https://firebase.google.com/docs/ai-logic/solutions/remote-config.md.txt).

3. **Enforce replay protection.**

   1. In your app's codebase, make sure that you've enabled usage of
      limited-use tokens (see previous step).

   2. In the Firebase console, go to the **Security** \> **App Check** \>
      [**APIs** tab](https://console.firebase.google.com/project/_/appcheck/apps/products/?useAutoProject=true).

   3. Click the row for Firebase AI Logic, and you'll see metrics graphs.
      Below those graphs, click **Set up**.

   4. For **Baseline protection** , select **Enforced** , and then click
      **Continue**.

   5. For **Replay protection** , select either
      **Monitoring only** or **Enforced**.

      Consider the following to decide when to enforce replay protection:
      - Monitoring your requests is recommended if a substantial number of
        your users are likely using earlier versions of your app without
        usage of limited-use tokens enabled. If you enforce replay
        protection immediately, requests from those users will be blocked.

      - You can specifically monitor the **Unverified: Reused token**
        metric, which is the number of requests that have a token which has
        already been used in a previous request. Monitor this metric in the
        Firebase console (go to the **Security** \> **App Check** \>
        [**APIs** tab](https://console.firebase.google.com/project/_/appcheck/products/?useAutoProject=true)).

        If a significant portion of recent requests are in this category,
        you can avoid disrupting users and consider waiting to enforce
        replay protection until more users have updated to a version of your
        app that uses limited-use tokens.
4. In the final screen, review the confirmation, and then click **Continue**.

> [!NOTE]
> **Note** : Be aware of the following if you ***only** enable usage of limited-use tokens* , and you do *not* enforce replay protection:
>
> - Limited-use tokens have a TTL of only 5 minutes, and the TTL isn't adjustable (unlike session tokens). *When replay protection isn't
>   enforced*, limited-use tokens are similar to session tokens in that they can be re-used until their TTL expires.
> - Even though limited-use tokens are valid for 5 minutes, the SDK will still generate a new token for *each* request. Also, the SDKs do *not* cache limited-use tokens.
> - *When replay protection isn't enforced* , App Check will *not* block requests to Firebase AI Logic that use *valid session tokens*.

## Understand how Firebase AI Logic integrates with App Check

To use the Firebase AI Logic SDKs, the
[Firebase AI Logic API (`firebasevertexai.googleapis.com`)](https://console.cloud.google.com/apis/library/firebasevertexai.googleapis.com?project=_)
must be enabled in your Firebase project. This is because requests made by the
Firebase AI Logic SDKs are first sent to the Firebase AI Logic
server, which acts as a proxy gateway where Firebase App Check verification
takes place *before* the request is allowed to proceed to the Gemini API and
access the Gemini models.

## FAQ and troubleshooting

Find additional
[FAQ and troubleshooting](https://firebase.google.com/docs/ai-logic/faq-and-troubleshooting.md.txt) or
[error codes](https://firebase.google.com/docs/ai-logic/error-codes.md.txt) related to Firebase AI Logic.

<br />

#### Do I need App Check enforced for all versions of my app?

<br />

App Check needs to be enforced for all versions of your app that use
Firebase AI Logic.

It's critical that App Check is enforced as early as possible --- especially
before you commit your app to a publicly available source code control system,
share your app, or make your app publicly available.

If you implement App Check in your app's codebase right away, then all your
app versions can send valid App Check tokens. A request that doesn't send a
valid token is considered unverified, so the request is blocked when
App Check is enforced.

If you've already released a version of your app to end-users that does *not*
have App Check implemented, see the FAQ about how to
[implement and enforce App Check for an already released app](https://firebase.google.com/docs/ai-logic/app-check.md.txt#app-check-for-already-released-app).

<br />

<br />

<br />

#### Enforce App Check without a production attestation provider (debug provider only)

<br />

You can enforce App Check for Firebase AI Logic without registering your
app with a production attestation provider. Instead, you can set up the
App Check *debug provider* . This setup is helpful for local development or
if you're just getting started with or trying out Firebase AI Logic.

Earlier on this page, you can find optimized instructions for
[setting up App Check for Firebase AI Logic](https://firebase.google.com/docs/ai-logic/app-check.md.txt#set-up-app-check),
including enforcing App Check and setting up the
App Check *debug provider*.

> [!IMPORTANT]
> **Important:** Before you release your app to end-users, you need to [set up a production attestation provider](https://firebase.google.com/docs/ai-logic/app-check.md.txt#configure-for-production) (like App Attest, Play Integrity, or reCAPTCHA Enterprise) so that your end-users can access your AI feature when App Check is enforced.

<br />

<br />

<br />

#### Implement and enforce App Check for an app that's already released

<br />

For app versions that don't have App Check implemented, requests to
Firebase AI Logic from those versions don't have valid App Check tokens
and are considered unverified. These requests are blocked when App Check is
enforced for Firebase AI Logic.

On November 2, 2026, Firebase automatically enforced
App Check for Firebase AI Logic in all projects to help protect the
Gemini API from abuse.
If you have released app versions that don't have App Check implemented,
then you can temporarily unenforce App Check for Firebase AI Logic (see
instructions later in this FAQ).
**However, if you unenforce App Check, be aware that on
January 21, 2027, Firebase will automatically re-enforce
App Check and it can't be unenforced.**
When this re-enforcement happens, requests will be blocked from end users on app
versions that don't have App Check implemented. Thus, **it's critical that
you migrate these end users to app versions with App Check implemented as
soon as possible.**

The following instructions help you migrate your app so that you can enforce
App Check in a way that avoids service disruptions for an already released
app that doesn't have App Check.

1. Temporarily unenforce Firebase App Check (only possible until
   January 21, 2027):

   1. In the Firebase console, go to the **Security** \> **App Check** \>
      [**APIs** tab](https://console.firebase.google.com/project/_/appcheck/apps/products/?useAutoProject=true).

   2. Click the row for Firebase AI Logic, and you'll see metrics graphs.
      Below those graphs, click **Set up**.

   3. For **Baseline protection** , select **Unenforced (monitoring only)** ,
      and then click **Continue**.

   4. For **Replay protection** , select either **Disabled** or
      **Monitoring only** , and then click **Continue**.

   5. In the final screen, review the confirmation, and then click
      **Continue**.

2. Implement a *production attestation provider* in your app as soon as
   possible.

   - **Apple platforms** : [DeviceCheck](https://firebase.google.com/docs/app-check/ios/devicecheck-provider.md.txt) or [App Attest](https://firebase.google.com/docs/app-check/ios/app-attest-provider.md.txt) or [reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/ios/recaptcha-enterprise-provider.md.txt)
   - **Android** : [Play Integrity](https://firebase.google.com/docs/app-check/android/play-integrity-provider.md.txt) or [reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/android/recaptcha-enterprise-provider.md.txt)
   - **Web** : [reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider.md.txt)
   - **Flutter** : Supports [all the providers above](https://firebase.google.com/docs/app-check/flutter/default-providers.md.txt), including [reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/flutter/recaptcha-enterprise-provider.md.txt)
   - **Unity** : Supports [all the providers above](https://firebase.google.com/docs/app-check/unity/default-providers.md.txt) (support for reCAPTCHA Enterprise is coming soon)

   > [!NOTE]
   > **Note:** When you implement App Check, consider enabling usage of limited-use tokens so that you have the option later of [enhanced protection using *replay protection*](https://firebase.google.com/docs/ai-logic/app-check.md.txt#replay-protection), which means an App Check token can only be used once.

3. [Monitor the requests from your app](https://firebase.google.com/docs/app-check/monitor-metrics.md.txt) to
   help you decide when it's safe to enforce App Check.

   For example, if almost all of the recent requests are from verified clients,
   then you should consider enforcing App Check.
4. [Enforce App Check for Firebase AI Logic](https://firebase.google.com/docs/ai-logic/app-check.md.txt#enforce-app-check),
   and optionally
   [enforce replay protection](https://firebase.google.com/docs/ai-logic/app-check.md.txt#replay-protection).

   > [!WARNING]
   > **Warning:** If you haven't enforced App Check for Firebase AI Logic by January 21, 2027, then Firebase will automatically re-enforce it. [Learn more.](https://firebase.google.com/docs/ai-logic/faq-and-troubleshooting.md.txt#security-app-check)

5. For **local development** when App Check is enforced, you can
   [set up the App Check *debug provider*](https://firebase.google.com/docs/ai-logic/app-check.md.txt#configure-debug-provider)
   and still keep App Check enforced for Firebase AI Logic.

<br />

<br />

<br />

#### Continue to delay auto-enforcement of App Check for Firebase AI Logic

<br />

On November 2, 2026, Firebase automatically enforced
App Check for Firebase AI Logic in all Firebase projects to help protect
the Gemini API from abuse.
However, before November 2, 2026, some developers explicitly
configured their project to delay this auto-enforcement. If you delayed
auto-enforcement, then you can continue to reset the auto-enforcement date up
until January 21, 2027.

If the date that you select for auto-enforcement is reached, then Firebase will
auto-enforce App Check and remove the date picker from the
Firebase console. You won't be able to delay auto-enforcement any longer. If
this happens and you don't want App Check enforced for
Firebase AI Logic, then you can
[temporarily unenforce App Check](https://firebase.google.com/docs/ai-logic/app-check.md.txt#unenforce-app-check). Be aware, though,
that on January 21, 2027, Firebase will automatically
re-enforce App Check and it can't be unenforced. It's **critical that you
work towards
[implementing and enforcing App Check for your already released apps](https://firebase.google.com/docs/ai-logic/app-check.md.txt#app-check-for-already-released-app).**

Here's how to continue to delay the auto-enforcement of App Check for
Firebase AI Logic (only possible until
January 21, 2027):

1. In the Firebase console, go to the **Security** \> **App Check** \>
   [**APIs** tab](https://console.firebase.google.com/project/_/appcheck/apps/products/?useAutoProject=true).

2. Find the row for **Firebase AI Logic**.

3. At the end of the row, find the **Enforces:** date picker with its
   Edit icon.

4. Select the date that you want App Check to be automatically
   enforced for Firebase AI Logic.

   The last possible date is January 21, 2027. After
   that date, you can't delay auto-enforcement of App Check for
   Firebase AI Logic.
5. Click **Save**.

> [!WARNING]
> **Warning:** Be aware that if you continue to delay auto-enforcement and choose not to enforce App Check for Firebase AI Logic, then access to the Gemini API is vulnerable to abuse. Also, this delay is only temporary --- after January 21, 2027, delaying auto-enforcement of App Check for Firebase AI Logic won't be possible.

<br />

<br />

<br />

#### Temporarily unenforce App Check (strongly **NOT** recommended)

<br />

If you're unenforcing App Check because you're getting started with or
trying out Firebase AI Logic, then you should
[set up the *debug provider* for local development](https://firebase.google.com/docs/ai-logic/app-check.md.txt#configure-debug-provider)
instead of unenforcing App Check.

> [!WARNING]
> **Warning:** **Unenforcing App Check for Firebase AI Logic is
> *strongly NOT recommended*** . When App Check isn't enforced for Firebase AI Logic, the Gemini API is vulnerable to abuse.   
>
> However, if you choose to unenforce App Check, ***it's critical that you
> [enforce it again](https://firebase.google.com/docs/ai-logic/app-check.md.txt#enforce-app-check)*** --- especially before you commit your app to a publicly available source code control system, share your app, or make your app publicly available. Also, **if you unenforce App Check, be aware that on
> January 21, 2027, Firebase will automatically re-enforce
> App Check and it can't be unenforced.**

Here's how to temporarily unenforce Firebase App Check (only possible until
January 21, 2027):

1. In the Firebase console, go to the **Security** \> **App Check** \>
   [**APIs** tab](https://console.firebase.google.com/project/_/appcheck/apps/products/?useAutoProject=true).

2. Click the row for Firebase AI Logic, and you'll see metrics graphs.
   Below those graphs, click **Set up**.

3. For **Baseline protection** , select **Unenforced (monitoring only)** ,
   and then click **Continue**.

4. For **Replay protection** , select either **Disabled** or
   **Monitoring only** , and then click **Continue**.

5. In the final screen, review the confirmation, and then click **Continue**.

**Make sure that you
[enforce App Check again](https://firebase.google.com/docs/ai-logic/app-check.md.txt#enforce-app-check)**
--- especially before you commit your app to a publicly available source code
control system, share your app, or make your app publicly available. If you
haven't enforced App Check again by January 21, 2027,
then Firebase will automatically re-enforce it.

<br />

<br />

<br />

#### **403 error** : `PERMISSION_DENIED: To access this model, you must enforce Firebase App Check. Learn more: https://firebase.google.com/docs/ai-logic/app-check`

<br />

If you receive a `403 - PERMISSION_DENIED` error that says
`To access this model, you must enforce Firebase App Check. Learn more: https://firebase.google.com/docs/ai-logic/app-check`,
it means that your request doesn't have a valid App Check token and you're
attempting to access a model that's commonly abused.

Some generative models have been identified as common for malicious actors to
abuse.

Without App Check, your project is vulnerable to abuse of these models. To
help protect our developers, Firebase blocks access to these models unless your
requests include a valid App Check token (which requires that App Check
is enforced for Firebase AI Logic).

> [!IMPORTANT]
> **Important:** **On November 2, 2026, Firebase automatically enforced
> App Check for Firebase AI Logic in all projects.** [Learn more.](https://firebase.google.com/docs/ai-logic/faq-and-troubleshooting.md.txt#security-app-check)   
> If you're getting this 403 error, then App Check has been unenforced for Firebase AI Logic and/or your app doesn't have App Check properly implemented.

If you want to access the model that returned the error, then do the following:

1. [**Set up App Check for Firebase AI Logic.**](https://firebase.google.com/docs/ai-logic/app-check.md.txt#set-up-app-check)
   For local development, make sure that you set up the
   App Check *debug provider*.

   If you already set up App Check, double-check that you've completed all
   the steps in the linked instructions.
2. **Resend the request from your app to Firebase AI Logic.**

   This request will send along a valid App Check token, and you'll no
   longer get the 403 error.
3. **Still getting the 403 error?**

   If App Check is enforced and you sent a request but you're still getting
   the 403 error, check if
   [replay protection](https://firebase.google.com/docs/ai-logic/app-check.md.txt#replay-protection) is enforced
   for Firebase AI Logic (including in "Monitoring only" mode).

   When replay protection is enforced, only *limited-use tokens* count as
   verified for Firebase AI Logic, which means that regular session tokens
   can't clear this 403 error. To resolve this, do one of the following:
   - Option 1: If you want to use replay protection, double-check your
     replay protection setup.

     1. Make sure that you've completed all the steps to
        [set up replay protection](https://firebase.google.com/docs/ai-logic/app-check.md.txt#set-up-replay-protection),
        which includes enabling limited-use tokens in your app's codebase.

     2. Resend a request to Firebase AI Logic.

   - Option 2: If you don't want to use replay protection or you don't have
     limited-use tokens enabled in your app, then you can unenforce
     replay protection.

     1. Unenforce replay protection in the Firebase console: go to the
        **Security** \> **App Check** \>
        [**APIs** tab](https://console.firebase.google.com/project/_/appcheck/apps/products/?useAutoProject=true),
        click to expand the Firebase AI Logic row, click **Set up**, and
        then unenforce replay protection in the dialog.

     2. Resend a request to Firebase AI Logic.

4. Before you release your app to end-users, you need to
   [**set up a production attestation provider**](https://firebase.google.com/docs/ai-logic/app-check.md.txt#configure-for-production)
   (like App Attest, Play Integrity, or reCAPTCHA Enterprise) so that
   your end-users can access your AI feature when App Check is enforced.

<br />

<br />

<br />

#### **403 error** : `PERMISSION_DENIED: Firebase AI Logic has been deactivated in this project. To resume using Firebase AI Logic, you must enforce Firebase App Check. Learn more: https://firebase.google.com/docs/ai-logic/app-check`

<br />

If you receive a `403 - PERMISSION_DENIED` error that says
`Firebase AI Logic has been deactivated in this project. To resume using
Firebase AI Logic, you must enforce Firebase App Check. Learn more:
https://firebase.google.com/docs/ai-logic/app-check`,
it means that your Firebase project has been identified as inactive and requests
from your app don't have a valid App Check token.

"Inactive projects" are those that have Firebase AI Logic enabled, but don't
have any recent usage of Firebase AI Logic.

Without App Check, your project is vulnerable to abuse of the
Gemini API. To help protect your project, Firebase deactivated usage of
Firebase AI Logic until your requests include a valid App Check token
(which requires that App Check is enforced for Firebase AI Logic).

> [!IMPORTANT]
> **Important:** **On November 2, 2026, Firebase automatically enforced
> App Check for Firebase AI Logic in all projects.** [Learn more.](https://firebase.google.com/docs/ai-logic/faq-and-troubleshooting.md.txt#security-app-check)   
> If you're getting this 403 error, then App Check has been unenforced for Firebase AI Logic and/or your app doesn't have App Check properly implemented.

When you're ready to start using Firebase AI Logic again, do the
following:

1. [**Set up App Check for Firebase AI Logic.**](https://firebase.google.com/docs/ai-logic/app-check.md.txt#set-up-app-check)
   For local development, make sure that you set up the
   App Check *debug provider*.

   If you already set up App Check, double-check that you've completed all
   the steps in the linked instructions.
2. **Resend the request from your app to Firebase AI Logic.**

   This request will send along a valid App Check token, and you'll no
   longer get the 403 error.
3. **Still getting the 403 error?**

   If App Check is enforced and you sent a request but you're still getting
   the 403 error, check if
   [replay protection](https://firebase.google.com/docs/ai-logic/app-check.md.txt#replay-protection) is enforced
   for Firebase AI Logic (including in "Monitoring only" mode).

   When replay protection is enforced, only *limited-use tokens* count as
   verified for Firebase AI Logic, which means that regular session tokens
   can't clear this 403 error. To resolve this, do one of the following:
   - Option 1: If you want to use replay protection, double-check your
     replay protection setup.

     1. Make sure that you've completed all the steps to
        [set up replay protection](https://firebase.google.com/docs/ai-logic/app-check.md.txt#set-up-replay-protection),
        which includes enabling limited-use tokens in your app's codebase.

     2. Resend a request to Firebase AI Logic.

   - Option 2: If you don't want to use replay protection or you don't have
     limited-use tokens enabled in your app, then you can unenforce
     replay protection.

     1. Unenforce replay protection in the Firebase console: go to the
        **Security** \> **App Check** \>
        [**APIs** tab](https://console.firebase.google.com/project/_/appcheck/apps/products/?useAutoProject=true),
        click to expand the Firebase AI Logic row, click **Set up**, and
        then unenforce replay protection in the dialog.

     2. Resend a request to Firebase AI Logic.

4. Before you release your app to end-users, you need to
   [**set up a production attestation provider**](https://firebase.google.com/docs/ai-logic/app-check.md.txt#configure-for-production)
   (like App Attest, Play Integrity, or reCAPTCHA Enterprise) so that
   your end-users can access your AI feature when App Check is enforced.

<br />

<br />