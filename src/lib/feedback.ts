import * as Haptics from 'expo-haptics';
import { Linking, Platform } from 'react-native';
import { useBrowser } from '@/store/browser.ts';
import { usePreferences } from '@/store/preferences.ts';

/**
 * The two things a preference had to reach into every screen to change:
 * whether a press buzzes, and where a filing opens.
 *
 * Both were previously inlined at each call site — three haptics calls and
 * seven browser calls — which is exactly the shape that makes a preference
 * impossible to add without touching ten files and missing one. Reading the
 * store imperatively via `getState()` rather than a hook is deliberate: these
 * are called from event handlers, not from render.
 */

/** A light tap: opening something, committing a choice. */
export function tapFeedback(style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light) {
  // Web has no haptics API at all, and calling through throws rather than
  // no-opping.
  if (Platform.OS === 'web') return;
  if (!usePreferences.getState().haptics) return;

  void Haptics.impactAsync(style);
}

/** Something succeeded — a subject added, a watch created. */
export function successFeedback() {
  if (Platform.OS === 'web') return;
  if (!usePreferences.getState().haptics) return;

  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
}

/**
 * Open a source document.
 *
 * In-app keeps the user inside Ripple, in the app's own browser window
 * (`BrowserWindow`, mounted at the root), which is the better default for
 * reading one filing and coming back. The system browser is the right answer
 * for anyone who wants their own extensions, reader mode, or a real tab they
 * can keep — and the only answer on web, where a page cannot frame the House
 * Clerk's or the Federal Register's documents.
 *
 * `title` is what the window shows until the page reports its own.
 */
export async function openLink(url: string, title?: string | null): Promise<void> {
  if (Platform.OS === 'web' || usePreferences.getState().linkTarget === 'system') {
    await Linking.openURL(url);
    return;
  }

  useBrowser.getState().open(url, title ?? null);
}

/**
 * Open a general website in the system browser, whatever the link preference.
 *
 * The in-app browser is for source documents: filings and the agencies that
 * publish them. Social profiles, personal websites and third parties' privacy
 * policies go to the system browser, because from those sites a user can
 * browse anywhere. An in-app browser that reaches the open web counts as
 * "unrestricted web access" in the App Store and IARC age-rating
 * questionnaires, which would push the rating to 18+. See
 * docs/store-compliance.md.
 */
export async function openExternal(url: string): Promise<void> {
  await Linking.openURL(url);
}
