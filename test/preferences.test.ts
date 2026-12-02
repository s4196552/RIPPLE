import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_PREFERENCES,
  pollIntervalMs,
  sanitize,
  type Preferences,
} from '../src/store/preferenceValues.ts';

describe('default preferences', () => {
  it('defaults the theme to the device setting', () => {
    // Not 'dark'. The app was dark-only for its whole life, so anything else
    // would be Ripple overriding a choice the user already made on their phone.
    assert.equal(DEFAULT_PREFERENCES.theme, 'system');
  });

  it('keeps polling slow enough not to burn the SEC rate limit', () => {
    assert.equal(DEFAULT_PREFERENCES.refreshInterval, 10);
  });

  it('opens on the feed', () => {
    assert.equal(DEFAULT_PREFERENCES.startTab, 'index');
  });

  it('defaults to the teal/orange tones of the redesign', () => {
    assert.equal(DEFAULT_PREFERENCES.tones, 'accessible');
  });
});

describe('pollIntervalMs', () => {
  it('converts minutes to milliseconds', () => {
    assert.equal(pollIntervalMs(5), 300_000);
    assert.equal(pollIntervalMs(10), 600_000);
    assert.equal(pollIntervalMs(30), 1_800_000);
  });

  it('returns null for manual, so the caller starts no timer at all', () => {
    // The point of switching polling off is to stop spending requests, not to
    // spend them less often, so this has to be distinguishable from a big
    // number rather than expressed as one.
    assert.equal(pollIntervalMs('off'), null);
  });
});

describe('sanitize', () => {
  it('keeps every valid value', () => {
    const stored: Preferences = {
      theme: 'light',
      tones: 'accessible',
      font: 'geist',
      haptics: false,
      refreshInterval: 30,
      startTab: 'trades',
      linkTarget: 'system',
      dailyDigest: false,
      onboarded: true,
      tabBarLift: 0.4,
      tabBarTipSeen: true,
    };
    assert.deepEqual(sanitize(stored), stored);
  });

  it('keeps the tab bar where it was dropped, and on screen', () => {
    assert.equal(DEFAULT_PREFERENCES.tabBarLift, 0, 'The bar starts at the bottom');
    assert.equal(sanitize({ tabBarLift: 0.25 }).tabBarLift, 0.25);
    // Out of range still meant high or low; clamped, so the bar can never be
    // placed somewhere it cannot be reached.
    assert.equal(sanitize({ tabBarLift: 1.5 }).tabBarLift, 1);
    assert.equal(sanitize({ tabBarLift: -3 }).tabBarLift, 0);
  });

  it('ignores a tab bar position that is not a number', () => {
    for (const junk of ['0.5', null, true, Number.NaN, Number.POSITIVE_INFINITY, { y: 1 }]) {
      assert.equal(sanitize({ tabBarLift: junk }).tabBarLift, undefined, String(junk));
    }
  });

  it('shows the introduction to an install that predates it', () => {
    // Stored preferences from before onboarding existed carry no flag; the
    // default (not yet seen) must apply, not a stray non-boolean.
    assert.equal(sanitize({ theme: 'dark' }).onboarded, undefined);
    assert.equal(sanitize({ onboarded: 'yes' }).onboarded, undefined);
    assert.equal(DEFAULT_PREFERENCES.onboarded, false);
  });

  it('drops a value this version no longer recognises', () => {
    // Persisted preferences outlive the code that wrote them. An install that
    // used a 60-minute refresh, or a tab since removed, must not be able to put
    // the app in a state no screen can render.
    const cleaned = sanitize({ refreshInterval: 60, startTab: 'account', theme: 'midnight' });
    assert.equal(cleaned.refreshInterval, undefined);
    assert.equal(cleaned.startTab, undefined);
    assert.equal(cleaned.theme, undefined);
  });

  it('falls back to the default face for one this version does not ship', () => {
    // A face removed in a later version, or a typo'd blob, must not leave the
    // app pointing `font` at a family that was never loaded.
    assert.equal(sanitize({ font: 'comic-sans' }).font, undefined);
    assert.equal(sanitize({ font: 'space' }).font, 'space');
    assert.equal(DEFAULT_PREFERENCES.font, 'instrument');
  });

  it('keeps the good keys from a partly invalid blob', () => {
    // One bad value must not discard the whole file.
    assert.equal(sanitize({ theme: 'black' }).theme, 'black', 'True black is a stored mode');
    const cleaned = sanitize({ theme: 'dark', refreshInterval: 'sometimes' });
    assert.equal(cleaned.theme, 'dark');
    assert.equal(cleaned.refreshInterval, undefined);
  });

  it('rejects a non-boolean where a boolean belongs', () => {
    // JSON round-trips can turn a flag into a string; `'false'` is truthy.
    const cleaned = sanitize({ haptics: 'false', dailyDigest: 1 });
    assert.equal(cleaned.haptics, undefined);
    assert.equal(cleaned.dailyDigest, undefined);
  });

  it('survives anything at all in the stored slot', () => {
    for (const junk of [null, undefined, 'a string', 42, []]) {
      assert.deepEqual(sanitize(junk), {});
    }
  });

  it('never invents a key that is not a preference', () => {
    const cleaned = sanitize({ theme: 'dark', apiKey: 'leaked', admin: true });
    assert.deepEqual(Object.keys(cleaned), ['theme']);
  });

  it('accepts the defaults themselves, or a first run would reset every launch', () => {
    assert.deepEqual(sanitize(DEFAULT_PREFERENCES), DEFAULT_PREFERENCES);
  });
});
