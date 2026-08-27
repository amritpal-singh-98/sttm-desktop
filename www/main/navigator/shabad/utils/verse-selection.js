/**
 * Follow a verse the pane is not already showing.
 *
 * The index is read off the verses on screen rather than taken from a line
 * number the phone sends, which its search results omit. Gurbani repeats
 * verses, so that search finds the first line carrying one; what settles it is
 * whether the highlighted line carries the verse, not whether the searched one
 * does, or reading past a repeat snaps back to the earlier line.
 *
 * The highlight is checked against the list as well as the verse, so an entry
 * left over from other content, or the -1 written when a verse is not on screen
 * yet, cannot pass for a line that is showing.
 */
export const followActiveVerse = (verses, activeVerse, activeVerseId) => {
  const showing = Object.keys(activeVerse || {}).some(
    (line) =>
      activeVerse[line] === activeVerseId && verses[line] && verses[line].verseId === activeVerseId,
  );
  if (showing) {
    return null;
  }
  const index = verses.findIndex((verse) => verse.verseId === activeVerseId);
  return index < 0 ? null : { [index]: activeVerseId };
};

/**
 * Find the line a phone picked, by the cross-platform id Banis and ceremonies
 * are indexed by on both platforms.
 *
 * Returns `{ verseId, verseIndex }`. The verse and its position are different
 * fields on the same object, `verseId` and `ID`, and the pane matches on the id.
 *
 * The pick names the content it belongs to, because up to three panes watch the
 * same one and each searches its own verses. Without that, a pick meant for one
 * pane is consumed by whichever other pane happens to hold a matching id, and
 * ceremony ids and Bani ids are drawn from ranges that overlap.
 */
export const findVerseByCrossPlatformId = (verses, pick, content) => {
  if (!pick || !pick.crossPlatformId) {
    return null;
  }
  if (pick.baniType !== content.baniType || pick.shabadId !== content.shabadId) {
    return null;
  }
  const verseIndex = verses.findIndex((verse) => verse.crossPlatformId === pick.crossPlatformId);
  if (verseIndex < 0) {
    return null;
  }
  return { verseId: verses[verseIndex].verseId, verseIndex };
};
