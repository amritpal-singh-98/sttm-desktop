/**
 * Keeping the highlighted line in step with the active verse.
 *
 * The pane highlights by index, but everything that moves the reading sets a
 * verse id: the operator clicking a line, the arrow keys, and a phone on the
 * Bani Controller. The index has to be worked out from the id.
 *
 * It used to come from a line number the phone sent alongside its selection,
 * which failed in both directions. The web controller does not send one when
 * the reader picks from search results, so nothing moved; and once set it was
 * never cleared, so a stale number silently held the highlight still. Reading
 * the index off the verses on screen has neither problem and works whoever
 * moved the verse.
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
