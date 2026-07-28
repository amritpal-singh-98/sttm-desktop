import {
  MIN_SPEED,
  MAX_SPEED,
  SPEED_STEP,
  speedToVersesPerSecond,
  normalizeWheelDeltaY,
  WHEEL_STEP_FACTOR,
  WHEEL_LINE_HEIGHT_PX,
  WHEEL_GLIDE_MIN_STEP_PX,
  WHEEL_GLIDE_MAX_STEP_PX,
  SCROLL_SYNC_INTERVAL_MS,
  REMOTE_SYNC_STALE_MS,
  VIEWPORT_REPAIR_MAX_MS,
  ANCHOR_SETTLE_MAX_MS,
} from '../../../www/main/viewer/akhandpatt/scroll-config';

describe('speedToVersesPerSecond', () => {
  it('expresses speed in verses per second, not pixels or screens', () => {
    // The unit is the whole point. Screens/second looked right on one display and
    // ran 1.5x fast on the other, because the same Gurbani occupied 14.5 screens
    // on the preview and 9.6 on the projection. Verses/second is content-relative
    // and therefore correct on any layout -- each window converts it through its
    // own measured verse height. These bounds are what makes that conversion
    // meaningful, so a change here is a change to the sync contract.
    expect(speedToVersesPerSecond(MIN_SPEED)).toBeCloseTo(0.02, 6);
    expect(speedToVersesPerSecond(MAX_SPEED)).toBeCloseTo(0.5, 6);
  });

  it('puts a recited Akhand Paatth pace in the upper half of the slider', () => {
    // ~60,000 lines over 48 hours is roughly 0.35 verses/second. The range was
    // deliberately halved so that reciting pace is a *fast* setting rather than a
    // middling one: reading along with a scrolling page wants noticeably less
    // than the reciter's own pace, so the low end -- where operators actually sit
    // -- needs the resolution. Widening the range again would undo that.
    const recitationPace = 0.35;
    expect(speedToVersesPerSecond(MAX_SPEED)).toBeGreaterThan(recitationPace);
    const speedAtRecitationPace = Array.from(
      { length: MAX_SPEED },
      (unused, i) => i + MIN_SPEED,
    ).find((speed) => speedToVersesPerSecond(speed) >= recitationPace);
    expect(speedAtRecitationPace).toBeGreaterThan(MAX_SPEED / 2);
  });

  it('increases monotonically across the slider', () => {
    for (let speed = MIN_SPEED; speed < MAX_SPEED; speed += 1) {
      expect(speedToVersesPerSecond(speed + 1)).toBeGreaterThan(speedToVersesPerSecond(speed));
    }
  });

  it('clamps out-of-range settings rather than extrapolating', () => {
    // A persisted setting from an older build, or an unclamped keyboard nudge,
    // must not produce a negative or runaway velocity.
    expect(speedToVersesPerSecond(0)).toBe(speedToVersesPerSecond(MIN_SPEED));
    expect(speedToVersesPerSecond(-500)).toBe(speedToVersesPerSecond(MIN_SPEED));
    expect(speedToVersesPerSecond(101)).toBe(speedToVersesPerSecond(MAX_SPEED));
    expect(speedToVersesPerSecond(1e9)).toBe(speedToVersesPerSecond(MAX_SPEED));
  });
});

describe('SPEED_STEP', () => {
  it('lets the steppers reach both ends of the slider exactly', () => {
    // The steppers clamp to the slider's range, so a step size that does not
    // divide it would leave the last press short of the end and then jump -- the
    // control would feel broken at exactly the settings an operator reaches for.
    expect(Number.isInteger(SPEED_STEP)).toBe(true);
    expect(SPEED_STEP).toBeGreaterThan(0);
    expect((MAX_SPEED - MIN_SPEED + 1) % SPEED_STEP).toBe(0);
  });
});

describe('normalizeWheelDeltaY', () => {
  const VIEWPORT = 497;

  it('treats a pixel delta as pixels', () => {
    expect(normalizeWheelDeltaY({ deltaY: 300, deltaMode: 0 }, VIEWPORT)).toBeCloseTo(
      300 * WHEEL_STEP_FACTOR,
      6,
    );
  });

  it('converts line and page deltas to pixels first', () => {
    // Most mice report pixels, but some devices and platforms report lines or
    // pages. Without normalising, the same physical gesture would scroll wildly
    // different distances depending on the operator's hardware.
    expect(normalizeWheelDeltaY({ deltaY: 3, deltaMode: 1 }, VIEWPORT)).toBeCloseTo(
      3 * WHEEL_LINE_HEIGHT_PX * WHEEL_STEP_FACTOR,
      6,
    );
    expect(normalizeWheelDeltaY({ deltaY: 1, deltaMode: 2 }, VIEWPORT)).toBeCloseTo(
      VIEWPORT * WHEEL_STEP_FACTOR,
      6,
    );
  });

  it('preserves direction', () => {
    expect(normalizeWheelDeltaY({ deltaY: -300, deltaMode: 0 }, VIEWPORT)).toBeLessThan(0);
    expect(normalizeWheelDeltaY({ deltaY: -3, deltaMode: 1 }, VIEWPORT)).toBeLessThan(0);
  });

  it('scales a notch down, so one notch is a nudge rather than a jump', () => {
    // The wheel is for nudging back to the Granthi's line, not for navigating.
    // A raw notch overshot, and larger impulses also read as coarser because each
    // notch is its own ease curve.
    expect(WHEEL_STEP_FACTOR).toBeLessThan(1);
    expect(Math.abs(normalizeWheelDeltaY({ deltaY: 300, deltaMode: 0 }, VIEWPORT))).toBeLessThan(
      300,
    );
  });
});

describe('timing constants', () => {
  it('broadcasts the scroll anchor at least once per frame', () => {
    // During a wheel gesture and the hand-back pause the preview and projection
    // move at different rates, so the projection steps once per broadcast -- the
    // interval, not the frame rate, is what the eye sees. Raising this back to
    // one broadcast every other frame reintroduces visible stepping.
    expect(SCROLL_SYNC_INTERVAL_MS).toBeLessThanOrEqual(1000 / 60);
  });

  it('treats an anchor as stale only well after several missed broadcasts', () => {
    // Follower mode is inferred from anchor freshness. Too tight and a single
    // dropped frame flips the projection into scrolling autonomously mid-Paatth.
    expect(REMOTE_SYNC_STALE_MS).toBeGreaterThan(SCROLL_SYNC_INTERVAL_MS * 10);
  });

  it('caps the viewport repair well below the seek settle', () => {
    // The viewport repair pins the deck against the autoscroll, so an over-long
    // backstop reads as the scroll stalling. The seek settle has no such conflict
    // (the autoscroll is already held) and can afford to be patient.
    expect(VIEWPORT_REPAIR_MAX_MS).toBeLessThan(ANCHOR_SETTLE_MAX_MS);
  });
});

describe('wheel glide velocity clamp', () => {
  it('keeps a usable band between the floor and the cap', () => {
    // A plain ease-out swung between a spike as each notch lands and a near-zero
    // limp as it approaches -- the pulsing that reads as judder. The floor removes
    // the tail, the cap trims the spike. Inverting or collapsing them turns the
    // glide back into a step.
    expect(WHEEL_GLIDE_MIN_STEP_PX).toBeGreaterThan(0);
    expect(WHEEL_GLIDE_MAX_STEP_PX).toBeGreaterThan(WHEEL_GLIDE_MIN_STEP_PX * 2);
  });
});
