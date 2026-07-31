/**
 * The one place that knows how a verse is found in the DOM.
 *
 * `viewer/Slide/Slide.jsx` stamps `data-verseid` on each rendered verse. That
 * attribute is a contract between a React component and a scroll loop that never
 * meet, and it was previously spelled out at nine call sites across two modules.
 */

const VERSE_SELECTOR = '[data-verseid]';

/** Every verse currently mounted in a deck, in document order. */
export const mountedVerses = (container) => container.querySelectorAll(VERSE_SELECTOR);

/** A specific verse, if this window happens to have it loaded. */
export const verseElement = (container, verseId) =>
  container.querySelector(`[data-verseid="${verseId}"]`);

/** The verse an arbitrary element sits inside, for hit-testing the centre line. */
export const enclosingVerse = (element) => element && element.closest(VERSE_SELECTOR);

/** The verse id carried by a verse element, or NaN if it is not stamped. */
export const verseIdOf = (element) => Number(element.dataset.verseid);
