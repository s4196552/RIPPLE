import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ACCESSIBLE_PALETTES,
  CLASSIC_PALETTES,
  FONT_CHOICES,
  FONT_FAMILIES,
  MIN_TEXT_SIZE,
  PALETTES,
  applyFont,
  currentFont,
  font,
  SHARED_ACCENTS,
  paletteFor,
  tapSlop,
  tint,
  type,
} from '../src/ui/theme.ts';

/** WCAG 2.1 relative luminance of an #rrggbb colour. */
function luminance(hex: string): number {
  const clean = hex.replace('#', '');
  const channels = [0, 2, 4].map((i) => {
    const srgb = parseInt(clean.slice(i, i + 2), 16) / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}

/** WCAG contrast ratio between two colours, 1:1 to 21:1. */
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** WCAG AA for normal-size text. */
const AA_TEXT = 4.5;
/** WCAG AA for large text and for non-text UI components. */
const AA_LARGE = 3;

describe('theme contrast against the app background', () => {
  it('matches the ratios documented in theme.ts', () => {
    // Quoted in the palette comments. A token edit that moves them silently
    // makes that documentation wrong, so they are pinned here.
    const expected: Record<string, Record<string, number>> = {
      dark: { text: 16.1, textMuted: 10.4, textSubtle: 7.2, textFaint: 3.5 },
      black: { text: 18.9, textMuted: 11.1, textSubtle: 6.8, textFaint: 3.6 },
      light: { text: 15.6, textMuted: 7.7, textSubtle: 5.4, textFaint: 3.2 },
    };

    for (const [mode, tokens] of Object.entries(expected)) {
      const palette = PALETTES[mode as keyof typeof PALETTES];
      for (const [token, ratio] of Object.entries(tokens)) {
        const actual = contrast(palette[token as keyof typeof palette] as string, palette.bg);
        assert.ok(
          Math.abs(actual - ratio) < 0.1,
          `${mode}.${token}: documented ${ratio}:1 but measured ${actual.toFixed(2)}:1`,
        );
      }
    }
  });

  it('gives every ink token cleared for text at least AA on every surface', () => {
    for (const [mode, c] of Object.entries(PALETTES)) {
      for (const token of ['text', 'textMuted', 'textSubtle'] as const) {
        for (const ground of ['bg', 'surface'] as const) {
          const ratio = contrast(c[token], c[ground]);
          assert.ok(
            ratio >= AA_TEXT,
            `${mode}.${token} on ${ground} is ${ratio.toFixed(2)}:1, below AA ${AA_TEXT}:1`,
          );
        }
      }
    }
  });

  it('keeps textMuted readable on surfaceAlt, where avatars and tags sit', () => {
    for (const [mode, c] of Object.entries(PALETTES)) {
      const ratio = contrast(c.textMuted, c.surfaceAlt);
      assert.ok(ratio >= AA_TEXT, `${mode}: textMuted on surfaceAlt is ${ratio.toFixed(2)}:1`);
    }
  });

  it('keeps textSubtle usefully dimmer than textMuted, or it earns nothing', () => {
    for (const [mode, c] of Object.entries(PALETTES)) {
      assert.ok(
        contrast(c.textSubtle, c.bg) < contrast(c.textMuted, c.bg),
        `${mode}: textSubtle should read quieter than textMuted`,
      );
    }
  });

  it('holds textFaint to the decorative-only threshold it is documented for', () => {
    for (const [mode, c] of Object.entries(PALETTES)) {
      const ratio = contrast(c.textFaint, c.bg);
      assert.ok(ratio < AA_TEXT, `${mode}: if textFaint ever passes AA, the warnings about it are stale`);
      assert.ok(ratio >= AA_LARGE, `${mode}: separators still need ${AA_LARGE}:1 to be visible at all`);
    }
  });

  it('keeps the selected chip legible: bg ink on a text-coloured fill', () => {
    for (const [mode, c] of Object.entries(PALETTES)) {
      assert.ok(contrast(c.bg, c.text) >= AA_TEXT, `${mode}: selected chip label`);
    }
  });
});

describe('shared accents', () => {
  const ACCENTS = ['accent', 'up', 'down', 'warning', 'onAccent'] as const;

  it('are the same in every mode', () => {
    // The point of the redesign's palette: only the neutrals follow the mode.
    for (const [mode, c] of Object.entries(PALETTES)) {
      for (const token of ACCENTS) {
        assert.equal(c[token], SHARED_ACCENTS[token], `${mode}.${token} drifted from the shared accent`);
      }
    }
    for (const tone of ['classic', 'accessible'] as const) {
      const [first, ...rest] = (['dark', 'black', 'light'] as const).map((m) => paletteFor(m, tone));
      for (const c of rest) {
        assert.equal(c.up, first!.up, `${tone} up differs between modes`);
        assert.equal(c.down, first!.down, `${tone} down differs between modes`);
      }
    }
  });

  it('clear 3:1 against every background and surface, for icons, fills and large text', () => {
    for (const palettes of [ACCESSIBLE_PALETTES, CLASSIC_PALETTES]) {
      for (const [mode, c] of Object.entries(palettes)) {
        for (const token of ['accent', 'up', 'down', 'warning'] as const) {
          for (const ground of ['bg', 'surface', 'surfaceAlt'] as const) {
            const ratio = contrast(c[token], c[ground]);
            assert.ok(
              ratio >= AA_LARGE,
              `${mode}.${token} on ${ground} is ${ratio.toFixed(2)}:1, below ${AA_LARGE}:1`,
            );
          }
        }
      }
    }
  });

  it('carry onAccent text at AA, which is how toned words are drawn', () => {
    // `TonePill`, the Follow button, the new-signals pill, the muted tag.
    for (const palettes of [ACCESSIBLE_PALETTES, CLASSIC_PALETTES]) {
      for (const [mode, c] of Object.entries(palettes)) {
        for (const token of ['accent', 'up', 'down', 'warning'] as const) {
          const ratio = contrast(c.onAccent, c[token]);
          assert.ok(ratio >= AA_TEXT, `${mode}: onAccent on ${token} is ${ratio.toFixed(2)}:1`);
        }
      }
    }
  });

  it('really do miss AA as small text on White, which is why that is not allowed', () => {
    // Guards the premise of the "ink paints words" rule in theme.ts. If a
    // future accent clears AA everywhere, the rule can be relaxed.
    const worst = Math.min(
      ...(['accent', 'up', 'down', 'warning'] as const).map((t) =>
        contrast(SHARED_ACCENTS[t], PALETTES.light.bg),
      ),
    );
    assert.ok(worst < AA_TEXT, `shared accents now reach ${worst.toFixed(2)}:1 on White`);
  });
});

/**
 * Dichromacy simulation — Viénot, Brettel & Mollon (1999), the linear-RGB
 * approximation. Operates on linearised channels, which `luminance` above
 * already knows how to produce.
 */
const CVD_MATRICES = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
} as const;

function linearise(hex: string): number[] {
  const clean = hex.replace('#', '');
  return [0, 2, 4].map((i) => {
    const srgb = parseInt(clean.slice(i, i + 2), 16) / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
}

function simulate(hex: string, kind: keyof typeof CVD_MATRICES): number[] {
  const lin = linearise(hex);
  return CVD_MATRICES[kind].map((row) => row[0]! * lin[0]! + row[1]! * lin[1]! + row[2]! * lin[2]!);
}

/** CIELAB of a linear-sRGB triple, D65. */
function lab(lin: number[]): [number, number, number] {
  const X = 0.4124 * lin[0]! + 0.3576 * lin[1]! + 0.1805 * lin[2]!;
  const Y = 0.2126 * lin[0]! + 0.7152 * lin[1]! + 0.0722 * lin[2]!;
  const Z = 0.0193 * lin[0]! + 0.1192 * lin[1]! + 0.9505 * lin[2]!;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(X / 0.95047);
  const fy = f(Y);
  const fz = f(Z / 1.08883);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** CIE76 dE*ab. Below ~11 is "hard to tell apart at a glance". */
function separation(a: string, b: string, kind: keyof typeof CVD_MATRICES): number {
  const [l1, a1, b1] = lab(simulate(a, kind));
  const [l2, a2, b2] = lab(simulate(b, kind));
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

describe('accessible tone palettes', () => {
  it('keeps up and down apart for every dichromacy', () => {
    // The whole reason this pair exists. 25 is the "clearly different"
    // threshold; the shipped pair measures 50-126, so there is real headroom
    // and this only fails on a genuinely bad edit.
    const FLOOR = 25;

    for (const [name, palette] of Object.entries(ACCESSIBLE_PALETTES)) {
      for (const kind of ['deuteranopia', 'protanopia', 'tritanopia'] as const) {
        const dE = separation(palette.up, palette.down, kind);
        assert.ok(
          dE >= FLOOR,
          `${name} up/down measure dE ${dE.toFixed(1)} under ${kind}, below ${FLOOR}. ` +
            'A reader with this deficiency could not tell a gain from a loss.',
        );
      }
    }
  });

  it('keeps up clear of the accent, which is also blue-ish', () => {
    // Teal was chosen over a blue `up` for exactly this reason.
    for (const [name, palette] of Object.entries(ACCESSIBLE_PALETTES)) {
      for (const kind of ['deuteranopia', 'protanopia'] as const) {
        const dE = separation(palette.up, palette.accent, kind);
        assert.ok(
          dE >= 25,
          `${name} up is only dE ${dE.toFixed(1)} from accent under ${kind}. ` +
            'A gain chip would read as an ordinary interactive element.',
        );
      }
    }
  });

  it('is what the classic palette fails, which is why it exists', () => {
    // Guards the premise rather than the fix: if this ever stops being true,
    // the second palette has no reason to exist and should be reconsidered
    // rather than silently maintained.
    const worst = Math.min(
      ...(['deuteranopia', 'protanopia'] as const).map((kind) =>
        separation(CLASSIC_PALETTES.light.up, CLASSIC_PALETTES.light.down, kind),
      ),
    );
    assert.ok(
      worst < 25,
      `The classic light pair now measures dE ${worst.toFixed(1)} under dichromacy, ` +
        'which is no longer a failure. Re-evaluate whether two tone palettes are needed.',
    );
  });
});

describe('type scale', () => {
  it('never goes below 10pt — the floor both platforms still render legibly', () => {
    for (const [name, style] of Object.entries(type)) {
      assert.ok(style.fontSize >= 10, `type.${name} is ${style.fontSize}pt`);
    }
  });
});

describe('tapSlop', () => {
  it('pads a small control out to the 44pt minimum', () => {
    assert.equal(tapSlop(32) * 2 + 32, 44);
    assert.equal(tapSlop(36) * 2 + 36, 44);
  });

  it('adds nothing to a control that is already big enough', () => {
    assert.equal(tapSlop(44), 0);
    assert.equal(tapSlop(56), 0, 'never negative — that would shrink the target');
  });
});

describe('tint', () => {
  it('keeps the source colour and applies the alpha', () => {
    assert.equal(tint('#5B8DEF', 0.2), 'rgba(91, 141, 239, 0.2)');
  });

  it('accepts a hex without the leading hash', () => {
    assert.equal(tint('3FD68C', 0.5), 'rgba(63, 214, 140, 0.5)');
  });
});

describe('applyFont', () => {
  it('points every level at the chosen face, keeping figures in Plex Mono', () => {
    applyFont('geist');
    assert.equal(currentFont(), 'geist');
    assert.equal(font.bold, 'Geist_700Bold');
    assert.equal(type.title.fontFamily, 'Geist_700Bold');
    assert.equal(type.body.fontFamily, 'Geist_400Regular');
    assert.equal(type.mono.fontFamily, 'IBMPlexMono_600SemiBold');
    applyFont('instrument');
  });

  it('never scales text below the 10pt floor', () => {
    // The wider faces shrink by up to 4% so they set no wider than Instrument;
    // `tag` is already at the floor and must stay there.
    for (const choice of FONT_CHOICES) {
      applyFont(choice);
      for (const level of Object.values(type)) {
        assert.ok(level.fontSize >= MIN_TEXT_SIZE, `${choice}: ${level.fontSize}`);
      }
    }
    applyFont('instrument');
  });

  it('shrinks a wide face by its scale and restores the sizes on the way back', () => {
    applyFont('space');
    assert.equal(type.body.fontSize, Math.round(15 * FONT_FAMILIES.space.scale * 10) / 10);
    assert.equal(type.body.lineHeight, 21, 'line heights stay, so rows keep their height');
    assert.equal(type.mono.fontSize, 13, 'figures are not scaled');
    applyFont('instrument');
    assert.equal(type.body.fontSize, 15);
    assert.equal(type.title.fontSize, 20);
    assert.equal(type.body.fontFamily, 'InstrumentSans_400Regular');
  });

  it('only ever shrinks, so nothing that fits in Instrument Sans can overflow', () => {
    for (const choice of FONT_CHOICES) {
      assert.ok(FONT_FAMILIES[choice].scale <= 1, choice);
    }
  });
});
