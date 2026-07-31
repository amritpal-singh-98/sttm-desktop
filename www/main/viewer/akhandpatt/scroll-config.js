/**
 * Tunable constants and the speed model for Akhand Paatth infinite scroll.
 *
 * Velocity is expressed in *verses per second* -- a property of the Gurbani being
 * read rather than of the screen reading it. Each window multiplies by its own
 * average rendered verse height to get pixels/second, and every frame advances by
 * `pxPerSecond * deltaSeconds`, so the scroll is frame-rate independent.
 *
 * Anchoring the speed to content is what keeps the preview and the projection on
 * the same line. A screens/second model cannot: verse boxes carry a fixed part
 * that is a larger share of a short verse on a small preview. Measured on a
 * 907x497 preview beside a 2560x1440 display, that is 3.75 vs 5.69 verses per
 * screen, so an identical screens/second made the projector read 1.5x faster --
 * about three verses of drift every twenty seconds.
 */

/** Lowest and highest values of the `akhandpatt-scroll-speed` user setting. */
export const MIN_SPEED = 1;
export const MAX_SPEED = 100;

/** How far the speed steppers beside the slider move per press. */
export const SPEED_STEP = 5;

/**
 * Verses/second at the slowest and fastest speeds -- 1.2 and 30 verses per minute.
 *
 * A recited Akhand Paatth runs at about 0.35 verses/second (the Granth's ~60,000
 * lines over 48 hours). The range places that high on the slider, near speed 70,
 * rather than in the middle: reading along with a scrolling page wants rather
 * less than the reciter's pace, because the eye needs a line to sit still long
 * enough to be read. Operators settle at the low end, so that is where the
 * slider's resolution is spent.
 */
const MIN_VERSES_PER_SECOND = 0.02;
const MAX_VERSES_PER_SECOND = 0.5;

/**
 * Convert the 1-100 speed setting into verses per second. Multiply by a
 * container's average rendered verse height to obtain its pixels/second.
 */
export const speedToVersesPerSecond = (speed) => {
  const clamped = Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed));
  const progress = (clamped - MIN_SPEED) / (MAX_SPEED - MIN_SPEED);
  return MIN_VERSES_PER_SECOND + progress * (MAX_VERSES_PER_SECOND - MIN_VERSES_PER_SECOND);
};

/**
 * How often (seconds) to recompute the centred verse and push the overlay. Four
 * times a second is smooth enough without doing the work every frame.
 */
export const CENTER_SAMPLE_INTERVAL = 0.25;

/** How often (seconds) to evaluate just-in-time loading and pruning. */
export const JIT_SAMPLE_INTERVAL = 0.2;

/**
 * How much of its remaining error a follower closes each frame.
 *
 * A follower is not told where to be; it runs its own copy of the same motion and
 * treats a received anchor as a correction. Writing the anchor straight to
 * `scrollTop` makes the position the sum of two writers -- its own sub-pixel
 * accumulation, and a target re-derived every frame through different typography
 * and the browser's integer scroll quantum -- so it lurches around a position
 * both windows agree on. A first-order low-pass leaves one writer, converging in
 * roughly `1 / gain` frames.
 */
export const SYNC_CORRECTION_GAIN = 0.2;

/**
 * Fraction of a viewport of error beyond which a follower stops converging and
 * simply goes there. Above this the windows are not drifting apart, they are
 * showing different Gurbani -- a seek, a search result, a manual scrub -- and
 * easing across would be a slow smear through unrelated verses.
 */
export const SYNC_SNAP_RATIO = 0.5;

/**
 * Longest frame interval (seconds) the scroll loop will integrate in one step.
 *
 * Advancing by `velocity * elapsed` keeps the reading rate honest on a display
 * that is not a clean 60Hz, but left unbounded it also converts any hitch outside
 * our control into a single proportional leap, which is more noticeable than the
 * motion it compensates for. Three frames' worth: ordinary jitter still
 * integrates exactly, a stall reads as a brief pause.
 */
export const MAX_FRAME_DELTA_SECONDS = 0.05;

/**
 * How long (ms) a received scroll anchor keeps a viewer in follower mode. If the
 * broadcasts stop -- the preview left the view, the display was detached -- the
 * window scrolls autonomously rather than freezing.
 */
export const REMOTE_SYNC_STALE_MS = 1000;

/**
 * After a manual wheel gesture settles, how long (ms) before autoscroll resumes.
 * Resetting on every wheel event treats a burst of notches as one gesture. The
 * wheel is a momentary override and never flips the global autoplay toggle.
 */
export const WHEEL_RESUME_DELAY_MS = 400;

/** Fraction of the remaining distance the manual-wheel glide eases through. */
export const WHEEL_GLIDE_EASING = 0.22;

/**
 * Per-frame velocity clamp for the manual-wheel glide, in pixels.
 *
 * A plain ease-out (distance x easing) swings the velocity wildly: it spikes as a
 * fresh notch lands, then decays to a near-zero limp, so slow scrolling reads as
 * spike/limp/pause rather than a drift (measured coefficient of variation ~0.86,
 * deltas ranging 0.5-23px/frame). The cap trims the landing spike so stacked
 * notches do not lurch; the floor removes the decaying tail. The glide still
 * lands exactly on target because the caller never lets a step exceed the
 * distance remaining.
 */
export const WHEEL_GLIDE_MIN_STEP_PX = 3.5;
export const WHEEL_GLIDE_MAX_STEP_PX = 18;

/**
 * Scale applied to a normalised wheel delta before it feeds the glide. A raw
 * notch scrolls further than feels comfortable when nudging back to the Granthi's
 * line, and larger impulses read as coarser. A third of the raw notch turns a
 * typical 300px notch into a ~100px correction.
 */
export const WHEEL_STEP_FACTOR = 0.33;

/**
 * Assumed pixel height of one "line" for a wheel event reported in line units.
 * Most mice report pixels, but some devices and platforms report lines.
 */
export const WHEEL_LINE_HEIGHT_PX = 40;

/**
 * Normalise a wheel event's vertical delta to pixels and apply the step scale, so
 * the same physical gesture scrolls the same distance on any device.
 */
export const normalizeWheelDeltaY = (event, viewportHeight) => {
  const { deltaY, deltaMode } = event;
  let pixels;
  if (deltaMode === 1) {
    pixels = deltaY * WHEEL_LINE_HEIGHT_PX;
  } else if (deltaMode === 2) {
    pixels = deltaY * viewportHeight;
  } else {
    pixels = deltaY;
  }
  return pixels * WHEEL_STEP_FACTOR;
};

/**
 * After a deliberate seek, how long (ms) the chosen line is re-pinned to its
 * target position while late reflow settles.
 *
 * A freshly-mounted Shabad's verse heights are not final on the frame the seek is
 * applied: the Gurmukhi web font lands a few frames later and pushes every line
 * above the target down, so a one-shot seek leaves the wrong line centred. The
 * pin runs for the whole window rather than exiting on transient stability,
 * because the line briefly looks settled right after placement, a beat before the
 * font reflow shoves it. A `fonts.ready` backstop covers a load that finishes
 * after the window closes.
 */
export const SEEK_SETTLE_MS = 800;

/**
 * Dead band for the seek pin. A sub-pixel nudge cannot be seen and is another
 * scroll write, so anything under a pixel counts as on target.
 */
export const SEEK_SETTLE_TOLERANCE_PX = 1;

/**
 * Below this, a movement is not a movement. `scrollTop` is written as an integer,
 * so a change of less than half a pixel rounds to nothing on screen.
 */
export const SUB_PIXEL_EPSILON_PX = 0.5;

/**
 * How long the anchor settle absorbs late reflow after a backward prepend.
 *
 * Freshly-mounted verses have near-zero height for a few frames, then inflate by
 * the whole Shabad's height. With overflow anchoring disabled the browser does
 * not absorb that, so the anchor and everything below it lurches down. The settle
 * folds any growth above the anchor into `scrollTop` each frame, holding the view
 * visually still. It compensates reflow only, never the scroll, so an in-flight
 * upward glide stays smooth.
 *
 * It exits once the anchor's height holds steady for a short run of frames, but
 * only after a minimum floor: prepended verses first mount at fallback-font
 * height and can sit there, deceptively stable, before the Gurmukhi font lands.
 * Exiting on that false stable would miss the real reflow. The cap is a backstop
 * above any real reflow.
 */
export const ANCHOR_SETTLE_STABLE_FRAMES = 6;
export const ANCHOR_SETTLE_MIN_MS = 900;
export const ANCHOR_SETTLE_MAX_MS = 2500;

/**
 * Safety cap on how long the viewport repair keeps re-pinning the centre line
 * after the deck is resized.
 *
 * The repair exits as soon as layout has been stable for
 * `ANCHOR_SETTLE_STABLE_FRAMES`, which in practice is ~330ms for a workspace
 * switch; this cap only matters if `scrollHeight` never holds still. It is
 * deliberately far shorter than `ANCHOR_SETTLE_MAX_MS` because this repair pins
 * the deck against the autoscroll, so an over-long backstop reads as a stall.
 * There is no minimum floor to match: nothing here mounts at fallback-font height
 * and then inflates, so a run of stable frames cannot be a false positive.
 */
export const VIEWPORT_REPAIR_MAX_MS = 1200;

/**
 * Load the next or previous Shabad once the un-scrolled remainder in the scroll
 * direction drops below this many screenfuls, giving the DB read time to finish
 * before it is reached.
 */
export const LOAD_AHEAD_SCREENS = 1.5;

/** Keep at least this many Shabads mounted before pruning from either end. */
export const MIN_MOUNTED_SEGMENTS = 3;

/**
 * Only prune an edge Shabad once it sits at least this many screenfuls beyond the
 * viewport, so the removal is always safely off-screen.
 *
 * Deliberately greater than {@link LOAD_AHEAD_SCREENS}. If the two ranges met, a
 * Shabad could be far enough out to prune while still close enough in to want
 * loading, and a short one -- two or three verses -- would be fetched, pruned and
 * fetched again indefinitely. The gap is the hysteresis band that makes that
 * impossible by arithmetic rather than by which caller happens to run when.
 */
export const PRUNE_SAFETY_SCREENS = 2;

/**
 * How a seed that the database will not answer keeps trying.
 *
 * A cold first `Realm.open` in the viewer renderer can briefly reject, or return
 * no rows, before the database is ready. That resolves in milliseconds, so the
 * first attempts come quickly.
 *
 * Once those are spent the cause is more likely to be a real fault -- a locked
 * file, or one on a mount that has gone away -- which will not clear in a few
 * hundred milliseconds. The retry drops to a heartbeat and keeps going. Giving up
 * would leave the deck showing nothing, or the previous reading's Gurbani,
 * motionless and with nothing to say why: a stopped reading that looks like a
 * running one, which is the one failure this view exists to prevent.
 */
export const SEED_RETRY_DELAY_MS = 300;
export const SEED_SLOW_RETRY_DELAY_MS = 3000;
export const SEED_FAST_ATTEMPTS = 25;
