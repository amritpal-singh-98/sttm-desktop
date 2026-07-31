/**
 * The arithmetic of the scroll itself, kept apart from the machinery that drives
 * it. Smoothness is otherwise only assessable by eye, on one display, in one
 * room; as pure functions these can simply be asserted.
 */

import { SUB_PIXEL_EPSILON_PX, SYNC_CORRECTION_GAIN } from './scroll-config';

/**
 * How far a follower should move this frame, on top of its own motion, to close
 * on the window it mirrors.
 *
 * A fraction of the error rather than all of it. A follower runs its own copy of
 * the same motion, so the two only ever disagree by the small amount their
 * different typography and pixel grids allow. Taking the whole error every frame
 * turns that disagreement into visible judder; taking a fraction low-passes it
 * away.
 */
export const remoteCorrection = (position, target) => {
  const error = target - position;
  return Math.abs(error) < SUB_PIXEL_EPSILON_PX ? 0 : error * SYNC_CORRECTION_GAIN;
};

/** The whole pixels of a scroll position, which is all a container will take. */
export const wholePixels = (position) => Math.floor(position);

/**
 * The CSS transform that paints the fraction of a pixel `wholePixels` discarded.
 *
 * Chromium quantises `scrollTop` to a whole *physical* pixel. Measured on
 * Electron 26: at a device pixel ratio of 2 it keeps 100.5 but rounds 100.25 to
 * 100; at 4 it keeps all four quarters. So on the 1x display an ordinary
 * projector is, the quantum is a whole CSS pixel and a velocity of 3.3px per
 * frame renders 3, 4, 3, 3, 4. Shifting the content by the remainder restores
 * the motion the scroll position could not express.
 *
 * The sign matters: the content moves *up* by the fraction `scrollTop` was short.
 */
export const subPixelTransform = (position) => {
  const fraction = position - wholePixels(position);
  return fraction ? `translateY(${-fraction}px)` : '';
};

/**
 * Where the deck actually sits, given both the position we last asked for and
 * the one the container reports.
 *
 * Normally the same position described twice, since `wholePixels` throws away a
 * fraction on the way in. Anything moving the deck *relative to where it is* has
 * to start from the position we asked for, or it re-truncates that fraction every
 * time -- and unlike a step, which recomputes from scratch each frame, a relative
 * move never gets it back.
 *
 * A gap of a whole pixel or more cannot have come from that truncation, so
 * something outside this hook moved the scroll: a scrollbar drag, or the
 * container clamping when its content shrank. Then the container is the one
 * telling the truth.
 */
export const currentScrollTop = (requested, reported) =>
  Math.abs(requested - reported) < 1 ? requested : reported;
