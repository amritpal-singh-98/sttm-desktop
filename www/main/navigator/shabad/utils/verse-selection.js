/**
 * Which line the pane should highlight, when the operator did not click it.
 */

/**
 * Follow the verse that is now active.
 *
 * The index is read off the verses on screen rather than taken from a line
 * number the phone sends, which its search results omit. Returns null when the
 * highlight is already right, so a caller does not re-render for nothing.
 */
export const followActiveVerse = (verses, activeVerse, activeVerseId) => {
  const index = verses.findIndex((verse) => verse.verseId === activeVerseId);
  if (index < 0 || (activeVerse && activeVerse[index] === activeVerseId)) {
    return null;
  }
  return { [index]: activeVerseId };
};

/**
 * Find the line a phone picked, by the cross-platform id Banis and ceremonies
 * are indexed by on both platforms.
 *
 * Returns `{ verseId, verseIndex }`. The verse and its position are different
 * fields on the same object, `verseId` and `ID`, and the pane matches on the id.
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
