/**
 * Working out which line the pane should highlight.
 *
 * The pane highlights by index, but everything that moves the reading names a
 * verse: the operator clicking a line, the arrow keys, and a phone on the Bani
 * Controller. Both helpers here turn what arrived into the `{ index: verseId }`
 * pair the pane draws from, and both answer null when there is nothing to do,
 * so a caller never re-renders for a highlight that is already right.
 */

/**
 * Follow the verse that is now active.
 *
 * The index used to come from a line number the phone sent alongside its
 * selection, which failed in both directions: the web controller does not send
 * one from its search results, so nothing moved, and once set it was never
 * cleared, so a stale one silently held the highlight still. Reading the index
 * off the verses on screen has neither problem and works whoever moved.
 *
 * @param {Array} verses The verses on screen, in order
 * @param {Object} activeVerse The current highlight, as `{ index: verseId }`
 * @param {number} activeVerseId The verse that should be highlighted
 * @returns {Object|null} The new highlight, or null if it is already right
 */
export const followActiveVerse = (verses, activeVerse, activeVerseId) => {
  const index = verses.findIndex((verse) => verse.verseId === activeVerseId);
  if (index < 0 || (activeVerse && activeVerse[index] === activeVerseId)) {
    return null;
  }
  return { [index]: activeVerseId };
};

/**
 * Find the line a phone picked.
 *
 * Banis and ceremonies are indexed across platforms by a cross-platform id
 * rather than by verse, because the phone fetches them from the API and the
 * desktop reads them from its own database. Only that id is common to both.
 *
 * Returns the verse id, not the position: they are different fields on the same
 * object, `verseId` and `ID`, and passing the position is what stopped a line
 * picked on a phone from ever highlighting. The pane compares the id it is given
 * against each verse's own id, so a position silently matches nothing.
 *
 * @param {Array} verses The verses on screen, in order
 * @param {number} crossPlatformId The line the phone picked
 * @returns {Object|null} `{ verseId, verseIndex }`, or null if not on screen
 */
export const findVerseByCrossPlatformId = (verses, crossPlatformId) => {
  if (!crossPlatformId) {
    return null;
  }
  const verseIndex = verses.findIndex((verse) => verse.crossPlatformId === crossPlatformId);
  if (verseIndex < 0) {
    return null;
  }
  return { verseId: verses[verseIndex].verseId, verseIndex };
};
