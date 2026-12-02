import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  barForScroll,
  clampLift,
  clampRaise,
  dockBounds,
  dockTravel,
  LIFT_PRESETS,
  liftForRaise,
  presetForLift,
  raiseForLift,
  snapRaise,
} from '../src/ui/tabBarDock.ts';

// An iPhone-sized frame: notch on top, home indicator below.
const phone = {
  frameHeight: 844,
  insetTop: 47,
  insetBottom: 34,
  barHeight: 68,
  gap: 10,
  headerHeight: 64,
};

describe('dockBounds', () => {
  it('rests above the home indicator', () => {
    assert.equal(dockBounds(phone).min, 34);
  });

  it('keeps a small gap on a phone with no bottom inset', () => {
    assert.equal(dockBounds({ ...phone, insetBottom: 0 }).min, 10);
  });

  it('stops under the header, clear of the status bar', () => {
    // 844 - 47 (status bar) - 64 (header) - 10 (gap) - 68 (the bar itself).
    const { max } = dockBounds(phone);
    assert.equal(max, 655);
    // The bar's top edge then sits exactly one gap below the header.
    assert.equal(phone.frameHeight - max - phone.barHeight, phone.insetTop + phone.headerHeight + phone.gap);
  });

  it('pins the bar in place on a screen too short to drag on', () => {
    // Also covers the first render, before the frame has been measured.
    for (const frameHeight of [0, 150]) {
      const bounds = dockBounds({ ...phone, frameHeight });
      assert.equal(bounds.max, bounds.min);
      assert.equal(dockTravel(bounds), 0);
    }
  });
});

describe('clampRaise', () => {
  it('passes a raise inside the travel through', () => {
    assert.equal(clampRaise(120, 600), 120);
  });

  it('never goes below the usual place or above the highest', () => {
    assert.equal(clampRaise(-40, 600), 0);
    assert.equal(clampRaise(900, 600), 600);
  });

  it('holds still when there is no travel', () => {
    assert.equal(clampRaise(50, 0), 0);
    assert.equal(clampRaise(50, -20), 0);
  });

  it('treats a non-number as the usual place', () => {
    assert.equal(clampRaise(Number.NaN, 600), 0);
  });
});

describe('clampLift', () => {
  it('keeps a saved position inside 0 to 1', () => {
    assert.equal(clampLift(0.3), 0.3);
    assert.equal(clampLift(-1), 0);
    assert.equal(clampLift(2), 1);
    assert.equal(clampLift(Number.NaN), 0);
  });
});

describe('raiseForLift and liftForRaise', () => {
  it('round-trips a drop on the same screen', () => {
    const travel = dockTravel(dockBounds(phone));
    const lift = liftForRaise(200, travel);
    assert.ok(Math.abs(raiseForLift(lift, travel) - 200) < 1e-9);
  });

  it('keeps the same proportion on a different screen', () => {
    // Halfway up on a tall phone is halfway up on a short one, not off its top.
    assert.equal(liftForRaise(300, 600), 0.5);
    assert.equal(raiseForLift(0.5, 400), 200);
    assert.equal(raiseForLift(1, 400), 400);
  });

  it('saves the usual place when the bar cannot move', () => {
    assert.equal(liftForRaise(120, 0), 0);
    assert.equal(raiseForLift(0.8, 0), 0);
  });

  it('clamps a drag that overshot either end', () => {
    assert.equal(liftForRaise(-50, 600), 0);
    assert.equal(liftForRaise(750, 600), 1);
  });
});

describe('snapRaise', () => {
  it('lands exactly on the bottom when dropped close to it', () => {
    // So Settings reads "Bottom" again after dragging the bar back down.
    assert.equal(snapRaise(20, 600), 0);
    assert.equal(snapRaise(32, 600), 0);
  });

  it('lands exactly on the top when dropped close to it', () => {
    assert.equal(snapRaise(580, 600), 600);
    assert.equal(snapRaise(568, 600), 600);
  });

  it('leaves a drop in the middle where it was let go', () => {
    assert.equal(snapRaise(33, 600), 33);
    assert.equal(snapRaise(300, 600), 300);
    assert.equal(snapRaise(567, 600), 567);
  });

  it('clamps an overshoot before snapping', () => {
    assert.equal(snapRaise(-50, 600), 0);
    assert.equal(snapRaise(900, 600), 600);
  });

  it('picks the nearer end on a screen too short for two snap zones', () => {
    assert.equal(snapRaise(20, 50), 0);
    assert.equal(snapRaise(30, 50), 50);
  });

  it('holds still when the bar cannot move', () => {
    assert.equal(snapRaise(40, 0), 0);
  });
});

describe('presetForLift', () => {
  it('names each preset position', () => {
    assert.equal(presetForLift(LIFT_PRESETS.bottom), 'bottom');
    assert.equal(presetForLift(LIFT_PRESETS.middle), 'middle');
    assert.equal(presetForLift(LIFT_PRESETS.top), 'top');
  });

  it('tolerates the rounding of a save and reload', () => {
    assert.equal(presetForLift(0.5000001), 'middle');
  });

  it('calls a position placed by hand no preset', () => {
    assert.equal(presetForLift(0.3), null);
    assert.equal(presetForLift(0.98), null);
  });
});

describe('barForScroll', () => {
  it('hides while the list moves down and shows as soon as it moves up', () => {
    assert.equal(barForScroll(200, 240), 'hide');
    assert.equal(barForScroll(240, 200), 'show');
  });

  it('always shows near the top of the list', () => {
    assert.equal(barForScroll(10, 20), 'show');
  });

  it('ignores a few points of jitter', () => {
    assert.equal(barForScroll(300, 303), null);
    assert.equal(barForScroll(300, 297), null);
  });
});
