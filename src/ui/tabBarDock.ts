/**
 * Where the floating tab bar may sit, and how a saved position maps onto it.
 *
 * Split from `./components/FloatingTabBar.tsx` so the geometry can be unit
 * tested without React Native. The bar only moves up and down: it already
 * spans the screen less its margins, so there is no sideways room to give.
 *
 * The saved position is a fraction of the bar's travel — 0 at its usual place
 * above the bottom edge, 1 as high as it may go — rather than a pixel offset,
 * so it means the same thing after a rotation or on another screen size, and
 * a value saved on a tall phone can never put the bar off a shorter one.
 *
 * The clamps run inside the drag gesture on the UI thread, hence 'worklet'.
 * To Node and to TypeScript the directive is an inert string.
 */

/** The bar's lowest and highest resting places, as distances from the bottom. */
export interface DockBounds {
  /** The usual place: above the home indicator, or a small gap from the edge. */
  min: number;
  /** As high as it may go: under the header, clear of the status bar. */
  max: number;
}

export interface DockFrame {
  /** Height of the screen the bar floats over. */
  frameHeight: number;
  insetTop: number;
  insetBottom: number;
  barHeight: number;
  /** Space kept between the bar and either edge. */
  gap: number;
  /**
   * Room left under the top inset for the screen's header, so the bar can
   * never cover Settings — the one place that can put it back.
   */
  headerHeight: number;
}

export function dockBounds({ frameHeight, insetTop, insetBottom, barHeight, gap, headerHeight }: DockFrame): DockBounds {
  'worklet';
  const min = Math.max(insetBottom, gap);
  const max = frameHeight - insetTop - headerHeight - gap - barHeight;
  // A screen too short to drag on (or one not measured yet) pins the bar to
  // its usual place rather than producing a range that runs backwards.
  return { min, max: Math.max(min, max) };
}

/** How far the bar can travel, in points. Zero when it cannot move at all. */
export function dockTravel(bounds: DockBounds): number {
  'worklet';
  return bounds.max - bounds.min;
}

/** Keep a raise (points above the usual place) inside the travel. */
export function clampRaise(raise: number, travel: number): number {
  'worklet';
  if (!Number.isFinite(raise) || travel <= 0) return 0;
  return Math.min(travel, Math.max(0, raise));
}

/** Keep a saved position inside 0–1. Anything that is not a number is 0. */
export function clampLift(lift: number): number {
  'worklet';
  if (!Number.isFinite(lift)) return 0;
  return Math.min(1, Math.max(0, lift));
}

/** Points above the usual place for a saved position. */
export function raiseForLift(lift: number, travel: number): number {
  'worklet';
  return clampRaise(clampLift(lift) * travel, travel);
}

/** The saved position for a raise, so it survives a change of screen size. */
export function liftForRaise(raise: number, travel: number): number {
  'worklet';
  if (travel <= 0) return 0;
  return clampLift(clampRaise(raise, travel) / travel);
}

/**
 * How close to either end a drop lands exactly on it. Without this, dragging
 * the bar back down leaves it a few points up, and Settings goes on saying it
 * has been moved.
 */
const SNAP_PT = 32;

/** Where a drop settles: on an end when close to one, otherwise where it was let go. */
export function snapRaise(raise: number, travel: number): number {
  'worklet';
  const clamped = clampRaise(raise, travel);
  // Too short a travel for two separate snap zones: the nearer end wins.
  if (travel <= SNAP_PT * 2) return clamped < travel / 2 ? 0 : travel;
  if (clamped <= SNAP_PT) return 0;
  if (clamped >= travel - SNAP_PT) return travel;
  return clamped;
}

/** The positions Settings offers, so the bar can be placed without dragging. */
export const LIFT_PRESETS = { bottom: 0, middle: 0.5, top: 1 } as const;
export type LiftPreset = keyof typeof LIFT_PRESETS;

/** Which preset a saved position is, or null for one placed by hand. */
export function presetForLift(lift: number): LiftPreset | null {
  for (const preset of Object.keys(LIFT_PRESETS) as LiftPreset[]) {
    if (Math.abs(LIFT_PRESETS[preset] - lift) < 0.001) return preset;
  }
  return null;
}

/** Near the top of a list the bar always shows: there is nothing to read under it yet. */
const SHOW_NEAR_TOP = 24;
/** Movement that counts as a direction, so a resting finger's jitter does not flicker the bar. */
const SCROLL_SLOP = 6;

/**
 * What a scroll from `prevY` to `y` says about the bar: slide away while the
 * list moves down, come back as soon as it moves up or reaches the top, and
 * otherwise stay as it is (null).
 *
 * `prevY` is where the last direction was decided, not the previous event:
 * a slow scroll moves less than `SCROLL_SLOP` per event, and compared event
 * by event it would never count as moving at all.
 */
export function barForScroll(prevY: number, y: number): 'hide' | 'show' | null {
  if (y <= SHOW_NEAR_TOP) return 'show';
  const dy = y - prevY;
  if (dy > SCROLL_SLOP) return 'hide';
  if (dy < -SCROLL_SLOP) return 'show';
  return null;
}
