# App Store and Google Play compliance

This doc covers what Ripple needs to ship, what is already done in code, and what can only be done in the two consoles. It covers:

- **The Expo app** in this repo. It builds for both Android and iOS.
- **The native SwiftUI port** in `ios/`. See [ios/README.md](../ios/README.md).

It was last checked against the guidelines in **December 2026**. Re-check the linked pages before submitting, because both stores change their rules often. Apple revised its App Review Guidelines several times in 2026.

Nothing here is legal advice.

---

## Done in this repo

| Requirement | Expo app (Android + iOS) | Native iOS port |
|---|---|---|
| Privacy policy inside the app (Apple 5.1.1(i)) | [app/privacy.tsx](../app/privacy.tsx), linked from Profile | `Screens/LegalScreen.swift`, linked from Profile and Settings → About |
| Every third party that receives user data, named individually | [src/legal/privacy.ts](../src/legal/privacy.ts), checked by `test/privacy.test.ts` | `Legal/Legal.swift`. This list is narrower because the port contacts fewer hosts, and no test checks it yet. |
| Terms of service inside the app | [app/terms.tsx](../app/terms.tsx) | `LegalScreen(document: .terms)` |
| Says Ripple is not a government app, and names the .gov sources (Play Misleading Claims) | Terms §2 and §6, Settings → About, onboarding | Same text in `Legal.swift`, Settings → About, onboarding |
| "Not investment advice" | Terms §3, Settings → About, onboarding | Same |
| iOS privacy manifest | `expo.ios.privacyManifests` in [app.json](../app.json) | `ios/Ripple/PrivacyInfo.xcprivacy` |
| Export-compliance declaration (HTTPS only) | `ITSAppUsesNonExemptEncryption: false` in app.json | `ios/Ripple-Info.plist` |
| Android permissions cut down to `INTERNET` only | `android.permissions` and `blockedPermissions` in app.json. `CAMERA` is blocked through the image-picker plugin. | n/a |
| Profile photo through the system photo picker, with no library permission | `expo-image-picker` `launchImageLibraryAsync`. On Android this is the system photo picker, and no `READ_MEDIA_*` permission is declared. | `PhotosPicker` |
| In-app browser limited to source documents, so the app has no unrestricted web access | Profile-card links and third parties' privacy policies open in the system browser through `openExternal` in [src/lib/feedback.ts](../src/lib/feedback.ts) | `AppModel.openExternal` |
| Store version identifiers | `ios.buildNumber`, `android.versionCode` | `CURRENT_PROJECT_VERSION`, `MARKETING_VERSION` |
| Honest labels for where data comes from (live, keyless or sample) | `ProviderMode`, shown on every source | Same |

**Expo privacy manifest.** It declares only what the bundled libraries declare:

- `NSPrivacyAccessedAPICategoryUserDefaults` with reason `CA92.1` (React Native core, expo-constants)
- `NSPrivacyAccessedAPICategoryFileTimestamp` with reason `C617.1` (React Native core, AsyncStorage)

Those codes come from the `PrivacyInfo.xcprivacy` files in `node_modules`.

**Native port privacy manifest.** It declares no required-reason APIs. The port stores JSON files in Application Support and uses no `UserDefaults`, file timestamps, disk space or boot time.

---

## Blockers: must be resolved before either submission

1. **Contact address and governing jurisdiction.** These are still `TODO:` placeholders in two places:
   - `TERMS_CONTACT` and `TERMS_JURISDICTION` in [src/legal/terms.ts](../src/legal/terms.ts)
   - `Legal.contact` and `Legal.jurisdiction` in `ios/Ripple/Legal/Legal.swift`

   The privacy policy uses the same contact address. `test/terms.test.ts` deliberately asserts that the placeholders are still there, so remove that assertion once they are filled. The iOS screen shows a draft warning while they are unfilled.
2. **A public privacy policy URL.** Both stores require a URL on the listing that works without installing the app. The in-app screen meets Apple's *second* requirement, not this one. Publish the text in `src/legal/privacy.ts`.
3. **A real SEC contact address.** Two places still say `support@ripple.app`:
   - the `user-agent` header in [src/providers/sec.ts](../src/providers/sec.ts)
   - `SEC.headers` in `ios/Ripple/Providers/Insider/SEC.swift`

   SEC fair-access rules require a working address. It is how the SEC contacts you instead of quietly blocking your users.
4. **Store listing text that names the sources** (Google Play Misleading Claims). See the draft listing below.
5. **Decide which iOS build ships.** The Expo app's iOS bundle ID is `com.ripple.app`. The native port uses `app.ripple.ios`.
   - If the port replaces the Expo build on the same listing, it must take over `com.ripple.app`.
   - If it keeps `app.ripple.ios`, it is a separate app with its own listing.

### Open decision

- **`VIBRATE` is blocked in app.json, but `expo-haptics` declares it** and its Android impact and notification calls use the vibrator. Blocking it probably makes haptics silent on Android. This has no store-policy effect, because `VIBRATE` is a normal permission. It is a behaviour question: either remove it from `blockedPermissions`, or accept no haptics on Android. Test on a device.

---

## Apple

### Build requirements

- **SDK.** Since 28 April 2026, uploads must be built with **Xcode 26 and the iOS 26 SDK**. This does not raise the minimum iOS version an app supports.
  - Expo: EAS Build uses Xcode 26 by default for current SDKs. Check the build log.
  - Native port: build in Xcode 26. Its deployment target stays iOS 18.
- **Age rating questionnaire.** Apple added the 13+, 16+ and 18+ tiers in 2025. The updated questions had to be answered by 31 January 2026, or updates are blocked. New content descriptors were added on 16 November 2026. Answer everything again before each first submission. For Ripple:
  - **Content:** no violence, sexual content, gambling, drugs, or medical or wellness content.
  - **User-generated content:** none. There are no messaging or social features.
  - **Real-world location sharing:** none.
  - **Unrestricted web access:** **No.** The in-app browser opens only filings and the agencies that publish them. Social profiles, websites and third-party privacy policies go to the system browser. Keep it that way: any new link to a general website should use `openExternal`.
  - **Expected rating:** 4+.

### Guideline risks specific to this app

**3.2.1(viii): financial services.** Apple says apps used for "financial trading, investing, or money management" must be submitted by a licensed financial institution.
- Ripple only reads public records. It places no trades, holds no funds, connects to no brokerage, keeps no portfolio and gives no personal advice. That puts it on the right side of this rule.
- Reviewers judge how an app *presents*, though, not only what it does. Describe it in the listing, screenshots and description as a disclosure reader, not an investing tool.
- Keep the "not investment advice" note visible.
- The Trades tab is the screen most likely to be misread.

**4.2 and 4.3(b): minimum functionality and low-effort apps.** Apple tightened 4.3(b) in June 2026. Ripple links out to source documents, so a reviewer could see it as a link aggregator. The defence is what it computes:
- it parses Form 4 XML
- it pairs positions first-in, first-out
- it measures price moves against a benchmark
- it clusters filings on a timeline
- it groups the feed into daily digests
- it classifies trade timing

Say this in the review notes rather than hoping the reviewer finds it.

**5.1.1 and 5.1.2: privacy.** Covered. The policy is in the app, every recipient is named, and there is no tracking. 5.1.2(i), added November 2025, requires disclosing personal data sent to third-party AI. It does not apply, because Ripple sends no personal data to any AI service.

**Public figures.** Portraits are official government portraits from the @unitedstates project and Wikimedia Commons. They appear only to identify the person a filing is about. The terms (§6) say this implies no endorsement. Keep the curated groups' copy neutral, and don't add commentary that implies wrongdoing (Terms §5).

### App Privacy answers (App Store Connect)

- **Data collection:** select **"Data Not Collected"**. Nothing reaches the developer, and there is no account, analytics SDK or advertising.
  - A government server logging the IP address of a request made directly from the device is not collection by the app in Apple's sense. The policy discloses it anyway in section 3.
  - The profile photo never leaves the device.
- **Tracking:** No. App Tracking Transparency is not needed.
- **Account deletion (5.1.1(v)):** not applicable, because there are no accounts.
- **Sign in with Apple (4.8):** not applicable, because there is no third-party login.
- **Purpose strings:** none needed in the native port.
  - The Expo build includes `NSPhotoLibraryUsageDescription` because the image-picker plugin's `photosPermission` adds it. The system picker never shows that prompt. The wording is accurate, so it can stay.

---

## Google Play

### Technical requirements

- **Target API level.** New apps and updates must target **Android 16 (API 36)**. This has applied since 31 August 2026, and the extension window closed on 1 November 2026. Expo SDK 58 targets 36 by default. Check `targetSdkVersion` in the generated `android/app/build.gradle` after `expo prebuild`.
- **Edge-to-edge.** Apps targeting API 36 can no longer opt out of edge-to-edge. Check the floating tab bar and the screen headers against the system bars on a device with gesture navigation and on one with 3-button navigation.
- **16 KB memory pages.** Apps targeting Android 15 or later must support 16 KB page sizes. Current React Native and Expo native libraries do. Confirm in Play Console's App bundle explorer after the first upload.
- **Permissions.** The only permission is `INTERNET`. No sensitive or restricted permission is declared, so no permission declaration form is needed.
  - The photo picker satisfies the Photo and Video Permissions policy: a one-off profile photo must use the system picker, not `READ_MEDIA_IMAGES`.
- **Testing before production.** New *personal* developer accounts must run a closed test with at least 12 testers for 14 days before they can apply for production access. Organisation accounts are exempt.

### Misleading Claims: apps that show government information

Ripple is not affiliated with any government, but it shows government records. Play therefore requires two things:

1. **Name the sources** clearly in the store listing description. Link the .gov sites.
2. **Say plainly** that the app does not represent a government or political entity.

The app already says both inside the app. The listing has to say them too (blocker 4).

In App content, answer **No** to the **Government apps** declaration. That declaration is for apps built by or for a government.

### App content declarations

| Declaration | Answer |
|---|---|
| Financial features | **"My app doesn't provide any financial features."** Every app must file this. Ripple enables no trading, brokerage, money movement or personal advice. |
| Data safety: collects or shares user data | **No.** Nothing in Play's list of data types leaves the device. The watchlist and profile photo stay on the device. |
| Data safety: encrypted in transit | **Yes.** Every request is HTTPS. |
| Data safety: deletion request | Not applicable. Uninstalling removes everything, and no server copy exists. |
| Ads | No ads, no ad SDK, no advertising ID. |
| Government apps | No. |
| News app | No. It is a reader for public records, not a news publisher. |
| Health apps | No. |
| Target audience | 18 and over, or 13 and over, but not children. Do not join the Designed for Families programme. |
| Content rating (IARC) | No violence, gambling, user interaction or purchases. It is reference content. No unrestricted web access. |

---

## Draft store listing (both stores)

**Short description (Play, up to 80 characters):**
Public disclosure filings from Congress, officials, insiders and the SEC.

**Description:**

> Ripple is a reader for public disclosure records. It brings congressional periodic transaction reports, executive-branch financial disclosures, SEC Form 4 insider filings and presidential actions into one feed, and shows how the market moved around each one.
>
> Sources: U.S. House Clerk (disclosures-clerk.house.gov), U.S. Office of Government Ethics (oge.gov), U.S. Securities and Exchange Commission EDGAR (sec.gov) and the Federal Register (federalregister.gov). Every filing links to its official source.
>
> Ripple is an independent app. It is not affiliated with, endorsed by, or acting for Congress, the SEC, the Office of Government Ethics, the White House or any government agency. It is not investment advice, and it places no trades.
>
> No account, no ads, no tracking. Your watchlist stays on your device.

Keep screenshots on the feed, timeline and filing screens. Avoid captions that promise returns or suggest copying trades ("trade like Congress"), because those undercut both the 3.2.1 defence and Play's Misleading Claims policy.

---

## Sources

- [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Apple: upcoming requirements, Xcode 26 SDK minimum](https://developer.apple.com/news/upcoming-requirements/)
- [Apple: updated age ratings in App Store Connect](https://developer.apple.com/news/?id=ks775ehf)
- [Apple: age rating reference](https://developer.apple.com/help/app-store-connect/reference/age-ratings)
- [Apple: required-reason APIs](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api)
- [Expo: Apple privacy manifests](https://docs.expo.dev/guides/apple-privacy/)
- [Expo: App Store Connect minimum SDK 26](https://expo.dev/blog/app-store-connect-minimum-sdk-26)
- [Play: target API level requirements](https://support.google.com/googleplay/android-developer/answer/11926878)
- [Play: requirements for apps that communicate government information](https://support.google.com/googleplay/android-developer/answer/9514050)
- [Play: financial features declaration](https://support.google.com/googleplay/android-developer/answer/13849271)
- [Play: Data safety section](https://support.google.com/googleplay/android-developer/answer/10787469)
