export { API_ENDPOINT } from './api-urls';

export { default as globalInit } from './global-init';
export const DEFAULT_OVERLAY = 'none';
/**
 * Default Akhand Paatth line spacing, in the reference-design pixels the Line
 * Spacing control and `_verse-slide.scss` both work in.
 *
 * `$akhandpatt-default-spacing` in `_verse-slide.scss` mirrors this as the CSS
 * fallback; keep the two in step.
 */
export const DEFAULT_LINE_SPACING = 28;
export const nitnemBaniIds = [2, 4, 6, 9, 10, 20, 21, 23];
export const popularBaniIds = [90, 30, 31, 22];
export const ceremoniesFilter = {
  visible: [1, 3, 5],
  englishToggle: [1],
  raagmalaToggle: [5],
  raagmalaMap: { 5: 6 },
};
export const ZOOM_LINK =
  'https://support.khalisfoundation.org/en/support/solutions/articles/63000255302-how-to-use-zoom-overlay-with-sikhitothemax';
