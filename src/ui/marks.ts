/**
 * Ripple's own drawn marks, for subjects no icon font has a symbol for.
 *
 * Solid shapes on a 24-unit grid, so they sit at the same weight as the
 * FontAwesome solid glyphs beside them. Detail is cut out with even-odd
 * holes, none narrower than 1.6 units, so it still reads at 20px (an avatar's
 * glyph size).
 */
export const MARKS = {
  /**
   * The White House, north front: a flag on the roof, the pediment over the
   * columned portico, a wing either side with two windows, and the steps.
   * Drawn by Ripple rather than taken from any official seal or logo, which
   * are not ours to use.
   */
  'white-house': [
    // Flag and pole, standing on the pediment's peak.
    'M11.4 1.6H12.6V5.4H11.4Z',
    'M12.6 1.6H16.4L15.3 2.8L16.4 4H12.6Z',
    // Pediment.
    'M7.4 9.2L12 5.4L16.6 9.2Z',
    // The building, with two windows per wing and two gaps between the
    // portico's three columns cut out of it.
    'M2.4 9.2H21.6V19H2.4Z',
    'M4.2 11.8H6.2V14.2H4.2Z',
    'M4.2 15.4H6.2V17.8H4.2Z',
    'M17.8 11.8H19.8V14.2H17.8Z',
    'M17.8 15.4H19.8V17.8H17.8Z',
    'M9.6 11.2H11.4V18.6H9.6Z',
    'M12.6 11.2H14.4V18.6H12.6Z',
    // Steps.
    'M1.2 19H22.8V21.4H1.2Z',
  ].join(''),
} as const;

export type MarkName = keyof typeof MARKS;
