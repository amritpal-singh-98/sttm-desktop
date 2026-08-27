import { FLOWER_VERSE_ID } from '.';

/**
 * Scroll the pane's list to a verse.
 *
 * A caller that knows the position passes it, since searching by verse id finds
 * the first line carrying it and would scroll away from a later repeat. The
 * index means nothing outside the list it was read from, so it is checked.
 */
export const scrollToVerse = (verseId, activeShabad, virtuosoRef, verseIndex) => {
  const known = activeShabad[verseIndex];
  const index =
    known && known.verseId === verseId
      ? verseIndex
      : activeShabad.findIndex((obj) => obj.verseId === verseId);
  // Ignoring flower verse to avoid unwanted scroll during asa di vaar
  if (index >= 0 && verseId !== FLOWER_VERSE_ID && activeShabad[index].verse !== ',') {
    virtuosoRef.current.scrollToIndex({
      index,
      behavior: 'smooth',
      align: 'center',
    });
  }
};
