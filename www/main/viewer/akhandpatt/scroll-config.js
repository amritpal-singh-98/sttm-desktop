/**
 * Tunable constants and the speed model for Akhand Paatth infinite scroll.
 *
 * Velocity is expressed in *verses per second* -- a property of the Gurbani being
 * read rather than of the screen reading it. Multiplying by a container's own
 * average rendered verse height yields its pixels/second, and every animation
 * frame advances by `pxPerSecond * deltaSeconds` so the scroll stays frame-rate
 * independent.
 *
 * Anchoring the speed to content, not to the viewport, is what keeps the in-app
 * preview and the external presentation display showing the same line at the
 * same instant. A viewport-relative model ("screens per second") cannot: the
 * viewer's typography is sized in `vh` but each verse also carried a fixed px
 * box (`.verse-slide` padding, translation/transliteration margins), so the
 * constant part is a much larger share of a short verse on a small preview than
 * of a tall one on a projector. Measured on a 907x497 preview beside a 2560x1440
 * display that is 3.75 vs 5.69 verses per screen, so an identical screens/second
 * made the projector read 1.5x faster than the operator's preview -- an unbounded
 * drift of about three verses every twenty seconds. Verses/second removes the
 * divergence at its source, and does so for any cause of it (font settings,
 * translation visibility, window aspect), because each window converts the
 * shared rate through its own layout.
 *
 * The speed model does not depend on how the deck happens to be styled: it is
 * defined in verses, and each window measures its own. That holds whether the
 * per-verse boxes are expressed in pixels or, as they currently are, in `vh`
 * (see `_verse-slide.scss`).
 */

/** Lowest and highest values of the `akhandpatt-scroll-speed` user setting. */
export const MIN_SPEED = 1;
export const MAX_SPEED = 100;

/**
 * How far the speed steppers beside the slider move per press. Coarse enough
 * that a few presses cover a useful range, fine enough to settle on a pace the
 * slider alone can only approximate.
 */
export const SPEED_STEP = 5;

/**
 * Verses/second scrolled at the slowest and fastest speeds -- 1.2 and 30 verses
 * per minute.
 *
 * The pace of a recited Akhand Paatth is around 0.35 verses/second (the Granth's
 * ~60,000 lines over 48 hours), and the range deliberately places that high on
 * the slider, near speed 70, rather than in the middle. Reading along with a
 * scrolling page wants a good deal less than the reciter's own pace, because the
 * eye needs a line to sit still long enough to be read and not merely to pass
 * by. Operators therefore settle at the low end, and that is where the slider's
 * resolution is spent. A wider range would spread it over speeds nobody uses.
 */
const MIN_VERSES_PER_SECOND = 0.02;
const MAX_VERSES_PER_SECOND = 0.5;

/**
 * Convert the 1-100 speed setting into a scroll velocity expressed in verses per
 * second. Multiply by a scroll container's average rendered verse height (see
 * `measureAverageVerseHeight`) to obtain its pixels/second.
 *
 * @param {number} speed The `akhandpatt-scroll-speed` setting value
 * @returns {number} Scroll velocity in verses/second
 */
export const speedToVersesPerSecond = (speed) => {
  const clamped = Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed));
  const progress = (clamped - MIN_SPEED) / (MAX_SPEED - MIN_SPEED);
  return MIN_VERSES_PER_SECOND + progress * (MAX_VERSES_PER_SECOND - MIN_VERSES_PER_SECOND);
};

/**
 * How often (seconds) to recompute the centred verse and push the overlay.
 * Four times a second is smooth enough for the OBS/bottom-bar overlay without
 * doing work on every animation frame.
 */
export const CENTER_SAMPLE_INTERVAL = 0.25;

/** How often (seconds) to evaluate just-in-time loading and pruning. */
export const JIT_SAMPLE_INTERVAL = 0.2;

/**
 * Minimum gap (ms) between scroll-position broadcasts to the external display.
 *
 * The external display mirrors the operator's preview by converging on the
 * preview's content anchor (see `SYNC_CORRECTION_GAIN`), and predicts the gaps
 * between broadcasts using the same speed setting -- so during autoplay each
 * arriving anchor is already where the projection is heading and the correction
 * is invisible. The gap only shows when the two are moving at different rates:
 * during a manual wheel gesture, where the preview glides many times faster
 * than the shared speed, and in the hand-back pause afterwards, where the
 * preview holds still while the follower is still coasting. In both cases the
 * projection is chasing a target that is only as fresh as the last broadcast,
 * so the interval -- not the frame rate -- is what the eye sees.
 *
 * One frame at 60Hz. A per-frame anchor costs a couple of dozen bytes and a
 * handful of layout reads the loop is making anyway, which is nothing next to
 * rendering the deck, and it buys motion that is smooth by construction under
 * every gesture rather than only during autoplay.
 */
export const SCROLL_SYNC_INTERVAL_MS = 16;

/**
 * How much of its remaining error a follower closes each frame.
 *
 * A follower is not told where to be; it runs its own copy of the same motion
 * (the speed is in verses/second precisely so both windows advance through the
 * same Gurbani), and a received anchor is a *correction* to that motion. This
 * distinction is the difference between smooth and juddery: writing the
 * resolved anchor straight to `scrollTop` makes the projection's position the
 * sum of two writers -- its own sub-pixel accumulation and a target re-derived
 * every frame through different typography, different width and the browser's
 * integer-pixel scroll quantum -- so it lurches forward and back around the
 * true position even though both windows agree on where that is.
 *
 * Feeding the error through a first-order low-pass instead leaves one writer.
 * The follower converges with a lag of roughly `1 / gain` frames (~5 frames,
 * imperceptible on a mirrored display) while attenuating the frame-to-frame
 * disagreement between the two layouts by the same factor.
 */
export const SYNC_CORRECTION_GAIN = 0.2;

/**
 * Fraction of a viewport of error beyond which a follower stops converging and
 * simply goes there.
 *
 * Above this the windows are not drifting apart, they are showing different
 * Gurbani -- a seek, a search result, a manual scrub -- and easing across the
 * gap would be a slow smear through unrelated verses rather than a correction.
 */
export const SYNC_SNAP_RATIO = 0.5;

/**
 * Longest frame interval (seconds) the scroll loop will integrate in one step.
 *
 * The loop advances by `velocity * elapsed`, which is what keeps the reading
 * rate honest when the display is not a clean 60Hz. Left unbounded it also
 * faithfully converts any hitch outside our control -- a garbage collection, a
 * compositor stall, the operating system scheduling something else -- into a
 * single proportional leap, which is far more noticeable than the missing
 * motion it is compensating for. Three frames' worth: long enough that ordinary
 * jitter still integrates exactly, short enough that a stall reads as a brief
 * pause and the reading simply resumes.
 */
export const MAX_FRAME_DELTA_SECONDS = 0.05;

/**
 * How long (ms) a received scroll anchor keeps a viewer in follower mode.
 *
 * Follower mode is inferred rather than configured: a window that is being told
 * where to scroll is, by definition, not the one deciding. If the broadcasts
 * stop -- the preview left Akhand Paatth view, or the external display was
 * detached -- the window falls back to scrolling autonomously rather than
 * freezing, so the projection degrades gracefully instead of stalling.
 */
export const REMOTE_SYNC_STALE_MS = 1000;

/**
 * After a manual wheel gesture settles, how long (ms) to wait before handing
 * scroll control back to the autoscroll. Resetting this timer on every wheel
 * event lets a burst of notches be treated as one gesture, then autoscroll
 * resumes in whatever play state it was already in -- the wheel is a momentary
 * override and never flips the global autoplay toggle.
 */
export const WHEEL_RESUME_DELAY_MS = 400;

/**
 * Fraction of each frame's remaining distance the manual-wheel glide eases
 * through. Low enough to look smooth, high enough to settle quickly.
 */
export const WHEEL_GLIDE_EASING = 0.22;

/**
 * Per-frame velocity clamp for the manual-wheel glide, in pixels. A plain
 * ease-out (distance x easing) swings the velocity wildly -- it spikes as a
 * fresh notch lands (the target jumps ahead) then decays to a near-zero limp as
 * it approaches, so slow scrolling reads as a pulsing spike/limp/pause rather
 * than a steady drift (measured coefficient of variation ~0.86, deltas ranging
 * 0.5-23px/frame). Clamping each frame's step between a floor and a cap keeps
 * the velocity uniform: the cap trims the landing spike so stacked notches don't
 * lurch, and the floor removes the slow decaying tail so each notch finishes at
 * a steady clip. The glide still lands exactly on the target because the caller
 * never lets the clamped step exceed the remaining distance.
 */
export const WHEEL_GLIDE_MIN_STEP_PX = 3.5;
export const WHEEL_GLIDE_MAX_STEP_PX = 18;

/**
 * Scale applied to a normalised wheel delta before it feeds the glide. A raw
 * notch scrolls further than feels comfortable when nudging back to the
 * Granthi's line, and larger impulses read as coarser (each notch is its own
 * ease-in/out, so the bigger the step the more the non-uniform velocity shows).
 * Scaling the step down makes manual scrolling gentler and, because the impulses
 * are smaller, visibly smoother at slow speeds. A third of the raw notch (a
 * typical 300px wheel notch glides ~100px) gives a gentle one-off correction.
 */
export const WHEEL_STEP_FACTOR = 0.33;

/**
 * Assumed pixel height of one "line" for a wheel event reported in line units
 * (`deltaMode === 1`). Most mice report pixels, but some devices/OSes report
 * lines; normalising to pixels keeps the scroll distance consistent everywhere.
 */
export const WHEEL_LINE_HEIGHT_PX = 40;

/**
 * Normalise a wheel event's vertical delta to pixels and apply the step scale.
 *
 * `deltaMode` tells us the unit of `deltaY`: pixels (0), lines (1) or pages (2).
 * Converting everything to pixels -- then scaling -- means the same physical
 * gesture scrolls the same distance regardless of the input device or platform.
 *
 * @param {WheelEvent} event The wheel event
 * @param {number} viewportHeight The scroll container's client height (for page deltas)
 * @returns {number} Signed pixel distance to add to the glide target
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
 * After a deliberate seek (search result / navigator click / fresh seed) the
 * chosen line is re-pinned to its target on-screen position every frame for this
 * long (ms) while late reflow settles. A freshly-mounted Shabad's verse heights
 * are not final on the frame the seek is applied -- the Gurmukhi web font and
 * other async content land a few frames later and push every line above the
 * target down -- so a one-shot seek would leave the wrong line centred. The pin
 * runs for the whole window (never exits early on transient stability, since the
 * line briefly looks settled right after placement, a beat before the font
 * reflow shoves it); a fonts.ready backstop covers a font load that finishes
 * after the window closes.
 */
export const SEEK_SETTLE_MS = 800;

/**
 * Dead band for the seek pin: drift smaller than this is left alone.
 *
 * The pin re-measures every frame for the whole `SEEK_SETTLE_MS` window and
 * deliberately does not stop early (see above); this governs only whether a
 * given frame's drift is worth correcting. A sub-pixel nudge cannot be seen and
 * is another scroll write, so anything under a pixel counts as on target.
 */
export const SEEK_SETTLE_TOLERANCE_PX = 1;

/**
 * Below this, a movement is not a movement.
 *
 * `scrollTop` is written as an integer, so a change of less than half a pixel
 * rounds to nothing on screen. Both places that compare distances -- deciding
 * whether a reflow grew the content above the anchor, and deciding whether a
 * wheel glide has arrived -- use it to stop chasing a difference the reader
 * could never see.
 */
export const SUB_PIXEL_EPSILON_PX = 0.5;

/**
 * After a backward prepend (scroll-up loads the previous Shabad above the
 * viewport) the freshly-mounted verses have near-zero height for a few frames --
 * the Gurmukhi web font and async content land late and inflate them, growing
 * the content above the anchor by the whole Shabad's height. With overflow
 * anchoring disabled the browser does not absorb that, so the anchor (and all
 * content below) lurches down -- a large backward skip. The settle tracks the
 * anchor verse's content offset each frame and folds any late growth above it
 * into scrollTop (and the wheel glide target), holding the view visually still
 * while the prepended Shabad inflates. It only ever compensates reflow -- never
 * the scroll itself -- so an in-flight upward glide stays smooth.
 *
 * The settle stops adaptively: once the anchor's height has held steady for a
 * short run of frames (reflow finished) it exits, so a reflow that lands quickly
 * is not chased pointlessly and one that dribbles in over many frames (a long
 * Shabad, a slow font swap) is still fully absorbed. A stable run only counts
 * AFTER a minimum floor, because the prepended verses first mount at fallback-
 * font height and can sit there -- deceptively "stable" -- for a beat before the
 * async Gurmukhi font lands and inflates them; exiting on that early false-stable
 * would miss the real reflow. The floor covers that latency; the cap is a safety
 * backstop above any real reflow. (A blind fixed window either under-compensated
 * a long reflow -- the residual growth lurched the view -- or over-ran a short one.)
 */
export const ANCHOR_SETTLE_STABLE_FRAMES = 6;
export const ANCHOR_SETTLE_MIN_MS = 900;
export const ANCHOR_SETTLE_MAX_MS = 2500;

/**
 * Safety cap on how long the viewport repair (see the sync loop) keeps re-pinning
 * the centre line after the deck is resized.
 *
 * The repair exits as soon as the layout has been stable for
 * `ANCHOR_SETTLE_STABLE_FRAMES` -- the same "has it stopped moving yet" test the
 * seek settle uses, since it is the same phenomenon -- which in practice is ~330ms
 * for a workspace switch. This cap only matters if `scrollHeight` never holds
 * still, and it is deliberately far shorter than `ANCHOR_SETTLE_MAX_MS`: this
 * repair pins the deck against the autoscroll, so an over-long backstop would
 * read as the scroll stalling. There is no minimum floor to match: unlike a
 * seek, nothing here mounts at fallback-font height and then inflates, so a
 * genuine run of stable frames cannot be a false positive.
 */
export const VIEWPORT_REPAIR_MAX_MS = 1200;

/**
 * Load the next/previous Shabad once the un-scrolled remainder in the scroll
 * direction drops below this many screenfuls, giving the DB read time to
 * complete before it is reached. Used symmetrically for forward (autoscroll and
 * wheel-down) and backward (wheel-up) loading.
 */
export const LOAD_AHEAD_SCREENS = 1.5;

/**
 * Keep at least this many Shabads mounted before pruning from either end. A
 * small buffer avoids removing anything the viewer might immediately scroll
 * back to.
 */
export const MIN_MOUNTED_SEGMENTS = 3;

/**
 * Only prune an edge Shabad once it sits at least this many screenfuls beyond
 * the viewport (above it for a top prune, below it for a bottom prune), so the
 * removal is always safely off-screen.
 *
 * Deliberately greater than {@link LOAD_AHEAD_SCREENS}. If the two ranges met,
 * a Shabad could be far enough out to prune while still being close enough in
 * to want loading, and a short one -- two or three verses, well under a
 * screenful -- would be fetched, pruned, and fetched again, indefinitely. The
 * gap between the thresholds is the hysteresis band that makes that impossible
 * by arithmetic rather than by which caller happens to run when.
 *
 * The cost of the wider margin is holding half a screenful more of DOM at each
 * end than the removal strictly requires, which is far cheaper than the churn.
 */
export const PRUNE_SAFETY_SCREENS = 2;
