/**
 * @jest-environment jsdom
 */

/**
 * Scrolling the pane's list to a line, not to a verse id.
 *
 * Companion to repeated-verses.test.js. Where that one keeps the highlight on
 * the right line, this keeps the list under it: a caller that knows the
 * position passes it, so a repeated verse does not scroll the operator back to
 * the first line carrying it.
 */

jest.mock('@electron/remote', () => ({
  getGlobal: () => ({ trackEvent: () => {} }),
  require: () => ({ i18n: { t: (key) => key } }),
}));

const { scrollToVerse } = require('../../www/main/navigator/shabad/utils/scroll-to-verse');

// Verse 471 twice, as Rehras Sahib carries it at its longest.
const verses = [
  { verseId: 471, verse: 'first' },
  { verseId: 999, verse: 'between' },
  { verseId: 471, verse: 'second' },
];

let scrolledTo;
const virtuosoRef = { current: { scrollToIndex: ({ index }) => scrolledTo.push(index) } };

beforeEach(() => {
  scrolledTo = [];
});

describe('a caller that knows which line it moved to', () => {
  it('scrolls to that line', () => {
    scrollToVerse(471, verses, virtuosoRef, 2);
    expect(scrolledTo).toEqual([2]);
  });

  it('would scroll to the wrong one without it', () => {
    // The control: proves the index is what makes the test above pass, rather
    // than the search happening to agree.
    scrollToVerse(471, verses, virtuosoRef);
    expect(scrolledTo).toEqual([0]);
  });

  it('falls back to the search when the index names a different verse', () => {
    // The list is stale relative to the index, so the index means nothing.
    scrollToVerse(999, verses, virtuosoRef, 2);
    expect(scrolledTo).toEqual([1]);
  });
});

describe('the cases it already handled', () => {
  it('ignores a verse that is not in the list', () => {
    scrollToVerse(12345, verses, virtuosoRef);
    expect(scrolledTo).toEqual([]);
  });

  it('ignores the flower verse during Asa di Vaar', () => {
    scrollToVerse(61, [{ verseId: 61, verse: 'flower' }], virtuosoRef, 0);
    expect(scrolledTo).toEqual([]);
  });

  it('ignores a spacer line', () => {
    scrollToVerse(5, [{ verseId: 5, verse: ',' }], virtuosoRef, 0);
    expect(scrolledTo).toEqual([]);
  });
});
