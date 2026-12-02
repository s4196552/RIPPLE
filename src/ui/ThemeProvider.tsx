import * as Font from 'expo-font';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  StyleSheet,
  useColorScheme,
  type ImageStyle,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { usePreferences } from '@/store/preferences';
import { FONT_ASSETS } from './fontAssets';
import {
  applyFont,
  darkPalette,
  paletteFor,
  type FontChoice,
  type Palette,
  type ThemeName,
} from './theme';

/**
 * Runtime theming.
 *
 * Palettes are reached through this module rather than imported, because a
 * palette imported at module scope is captured by `StyleSheet.create` at import
 * time and can never change again. `makeStyles` is the replacement: it takes
 * the same style object the file used to declare statically, but as a function
 * of the palette, and caches the result per palette so switching themes is not
 * paying to rebuild every stylesheet on every render.
 */

const ThemeContext = createContext<Palette>(darkPalette);
const ThemeNameContext = createContext<ThemeName>('dark');

/** Every face's files are already registered with the OS. */
function isFaceLoaded(choice: FontChoice): boolean {
  return Object.keys(FONT_ASSETS[choice]).every((name) => Font.isLoaded(name));
}

/**
 * The face that is ready to draw with: the chosen one once its files are
 * registered, and until then the one before it, so a switch never paints a
 * frame in the system font. `null` only on a cold start whose saved face is
 * still loading.
 *
 * `font` and `type` are imported directly by every screen, so the face is a
 * module-level switch (`applyFont`) rather than state. It is flipped here, as
 * the face becomes ready and just before the state change that re-renders the
 * tree, and never during a render: a render React discards cannot leave the
 * switch pointing at a face the screen is not showing.
 */
function useReadyFont(choice: FontChoice): FontChoice | null {
  const [ready, setReady] = useState<FontChoice | null>(() => {
    if (!isFaceLoaded(choice)) return null;
    // Once, on mount, before any child has built a style.
    applyFont(choice);
    return choice;
  });

  useEffect(() => {
    if (ready === choice) return;
    let live = true;
    const use = (face: FontChoice) => {
      if (!live) return;
      applyFont(face);
      setReady(face);
    };
    Font.loadAsync(FONT_ASSETS[choice])
      .then(() => use(choice))
      // A face that fails to load falls back to Instrument Sans, which the
      // root layout always loads, rather than holding the app on a splash.
      // A switch that fails keeps the face already on screen. Either way the
      // setting goes back to the face actually drawn, so Settings and Profile
      // never name one that is not in use.
      .catch(() => {
        if (!live) return;
        const shown = ready ?? 'instrument';
        if (ready === null) use(shown);
        usePreferences.getState().set('font', shown);
      });
    return () => {
      live = false;
    };
  }, [choice, ready]);

  return ready;
}

/**
 * One palette object per mode, tone pair and face.
 *
 * The colours are the same for every face; the copy exists because
 * `makeStyles` caches on palette identity. A new face therefore means a new
 * identity, every stylesheet rebuilds with the new `font`, and every
 * `useTheme` consumer re-renders to pick up inline `type` styles too.
 */
const facedPalettes = new Map<string, Palette>();
function facedPalette(base: Palette, key: string): Palette {
  let palette = facedPalettes.get(key);
  if (!palette) {
    palette = { ...base };
    facedPalettes.set(key, palette);
  }
  return palette;
}

export function ThemeProvider({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  const preference = usePreferences((s) => s.theme);
  const tones = usePreferences((s) => s.tones);
  const face = useReadyFont(usePreferences((s) => s.font));
  // `useColorScheme` re-renders on OS theme changes, so 'system' tracks the
  // device live rather than only at launch.
  const system = useColorScheme();

  // 'system' follows the device between Dark blue and White; True black is
  // only ever an explicit choice.
  const name: ThemeName =
    preference === 'system' ? (system === 'light' ? 'light' : 'dark') : preference;

  // Two independent axes — the mode, and which pair of colours means up and
  // down — so the palette is looked up by both rather than by theme alone.
  // The face is a third, for the reason `facedPalette` gives.
  const palette = facedPalette(paletteFor(name, tones), `${name}:${tones}:${face}`);

  // `useReadyFont` has already pointed `font` and `type` at this face.
  if (!face) return <>{fallback}</>;

  return (
    <ThemeNameContext.Provider value={name}>
      <ThemeContext.Provider value={palette}>{children}</ThemeContext.Provider>
    </ThemeNameContext.Provider>
  );
}

/** The colours to paint with right now. */
export function useTheme(): Palette {
  return useContext(ThemeContext);
}

/**
 * Which palette is actually rendering.
 *
 * Distinct from the preference: a user on 'system' is on one or the other, and
 * things like the status bar style need to know which, not what was picked.
 */
export function useThemeName(): ThemeName {
  return useContext(ThemeNameContext);
}

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Mirrors `StyleSheet.create`'s own generic.
 *
 * A plain `Record<string, any>` looks equivalent but is not: it widens every
 * literal, so `alignItems: 'center'` infers as `string` and no longer satisfies
 * `FlexAlignType`. Constraining `T` by itself is what makes TypeScript keep the
 * literal types, exactly as the real `StyleSheet.create` does.
 */
type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

/**
 * Declares a stylesheet as a function of the palette.
 *
 * Returns a hook, so a file keeps the same shape it had before:
 *
 *   const useStyles = makeStyles((c) => ({ wrap: { backgroundColor: c.bg } }));
 *   // ...then inside the component:
 *   const styles = useStyles();
 *
 * The cache is keyed on the palette object identity. There is one per mode,
 * tone pair and face (3 × 2 × 6), each made once and kept, so the cache holds
 * at most 36 entries per call site and in practice the two or three a session
 * actually visits.
 */
export function makeStyles<T extends NamedStyles<T> | NamedStyles<any>>(
  factory: (palette: Palette) => T & NamedStyles<any>,
): () => T {
  const cache = new Map<Palette, T>();

  return function useStyles(): T {
    const palette = useTheme();

    return useMemo(() => {
      const cached = cache.get(palette);
      if (cached) return cached;

      const created = StyleSheet.create(factory(palette)) as T;
      cache.set(palette, created);
      return created;
    }, [palette]);
  };
}
