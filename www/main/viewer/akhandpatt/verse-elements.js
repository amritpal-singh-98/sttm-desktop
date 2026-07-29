/**
 * The one place that knows how a verse is found in the DOM.
 *
 * The scroll engine is geometry: it needs to know which verse the centre line
 * falls on, how tall each verse is, and where a given verse sits. All of that is
 * measured off real elements, because layout is the only honest source for it --
 * verse heights depend on font size, spacing, translation visibility and the
 * window's width, none of which the engine models.
 *
 * The elements come from `viewer/Slide/Slide.jsx`, which stamps `data-verseid`
 * on each rendered verse. That attribute is therefore a contract between a React
 * component and a scroll loop that never meet, and it used to be spelled out at
 * nine separate call sites across two modules. It lives here instead, so that
 * changing it is a single edit and finding everything that depends on it is a
 * single grep.
 *
 * These are deliberately thin. Wrapping the DOM in an adapter with a swappable
 * implementation would buy nothing today -- there is one renderer -- and would
 * put indirection in a loop that runs on every animation frame.
 */

const VERSE_SELECTOR = '[data-verseid]';

/**
 * Every verse currently mounted in a deck, in document order.
 *
 * @param {HTMLElement} container The scrollable deck element
 * @returns {NodeListOf<HTMLElement>} Mounted verse elements, possibly empty
 */
export const mountedVerses = (container) => container.querySelectorAll(VERSE_SELECTOR);

/**
 * A specific verse, if this window happens to have it loaded.
 *
 * @param {HTMLElement} container The scrollable deck element
 * @param {number} verseId Verse to look for
 * @returns {HTMLElement|null} The verse element, or null if not mounted
 */
export const verseElement = (container, verseId) =>
  container.querySelector(`[data-verseid="${verseId}"]`);

/**
 * The verse an arbitrary element sits inside, for hit-testing the centre line.
 *
 * @param {Element|null} element Starting point, typically from `elementFromPoint`
 * @returns {HTMLElement|null} The enclosing verse element, or null
 */
export const enclosingVerse = (element) => element && element.closest(VERSE_SELECTOR);

/**
 * The verse id carried by a verse element.
 *
 * @param {HTMLElement} element A verse element
 * @returns {number} The verse id, or NaN if the element is not stamped
 */
export const verseIdOf = (element) => Number(element.dataset.verseid);
