/**
 * The arithmetic of the scroll itself, kept apart from the machinery that drives
 * it: how a follower closes on the window it mirrors, and how a position that is
 * not a whole number of pixels reaches a container that only scrolls to whole
 * ones.
 *
 * These two decide whether the reading looks smooth, and smoothness is otherwise
 * only assessable by eye, on one particular display, in one particular room. As
 * pure functions they can simply be asserted.
 */

import { SUB_PIXEL_EPSILON_PX, SYNC_CORRECTION_GAIN } from './scroll-config';

/**
 * How far a follower should move this frame, on top of its own motion, to close
 * on the window it is mirroring.
 *
 * A fraction of the error rather than all of it, because a follower is running
 * its own copy of the same motion and the two only ever disagree by the small
 * amount their different typography and pixel grids allow. Taking the whole
 * error every frame -- which is what assigning the remote position amounts to --
 * turns that disagreement into visible judder; taking a fraction of it low-passes
 * the disagreement away and leaves a single, smoothly-biased motion.
 *
 * @param {number} position Where this window currently is, in px
 * @param {number} target Where the window it mirrors currently is, in px
 * @returns {number} px to add this frame; 0 once the two agree to within a pixel
 */
export const remoteCorrection = (position, target) => {
  const error = target - position;
  return Math.abs(error) < SUB_PIXEL_EPSILON_PX ? 0 : error * SYNC_CORRECTION_GAIN;
};

/**
 * The whole pixels of a scroll position, which is all a container will take.
 *
 * @param {number} position A scroll position in px, fractions included
 * @returns {number} The position rounded down to a whole pixel
 */
export const wholePixels = (position) => Math.floor(position);

/**
 * The CSS transform that paints the fraction of a pixel `wholePixels` discarded.
 *
 * Chromium quantises `scrollTop` to a whole *physical* pixel -- measured on
 * Electron 26: at a device pixel ratio of 2 it keeps 100.5 but rounds 100.25 to
 * 100, and at 4 it keeps all four quarters. So on a 1x display, which is what an
 * ordinary projector is, the quantum is a whole CSS pixel and a velocity of
 * 3.3px per frame is rendered 3, 4, 3, 3, 4. Shifting the content by the
 * remainder restores the motion the scroll position could not express.
 *
 * The sign matters: the content moves *up* by the fraction `scrollTop` was
 * short, so the two together land on the requested position.
 *
 * @param {number} position A scroll position in px, fractions included
 * @returns {string} A transform to set on the scrolled content, or '' if none is needed
 */
export const subPixelTransform = (position) => {
  const fraction = position - wholePixels(position);
  return fraction ? `translateY(${-fraction}px)` : '';
};
