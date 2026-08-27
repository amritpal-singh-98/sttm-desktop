/**
 * Working out which line the pane should highlight.
 *
 * These cover the two ways a line is chosen when the operator did not click it:
 * the highlight following the active verse, and a line picked on a phone.
 */

const {
  followActiveVerse,
  findVerseByCrossPlatformId,
} = require('../../www/main/navigator/shabad/utils/verse-selection');

const verses = [{ verseId: 10 }, { verseId: 11 }, { verseId: 12 }];

describe('a verse someone else moved to', () => {
  it('is highlighted, whether or not a line number came with it', () => {
    expect(followActiveVerse(verses, { 0: 10 }, 12)).toEqual({ 2: 12 });
  });

  it('is found by id, so its position in the Shabad does not have to be sent', () => {
    expect(followActiveVerse(verses, {}, 11)).toEqual({ 1: 11 });
  });
});

describe('the verse already highlighted', () => {
  it('is left alone, so the pane is not told to re-render for nothing', () => {
    expect(followActiveVerse(verses, { 1: 11 }, 11)).toBeNull();
  });
});

describe('a verse that is not on screen', () => {
  it('is not highlighted, and does not land on the first line by accident', () => {
    expect(followActiveVerse(verses, { 0: 10 }, 999)).toBeNull();
  });

  it('is not highlighted when there is nothing on screen at all', () => {
    expect(followActiveVerse([], {}, 11)).toBeNull();
  });
});

describe('the first verse of a Shabad just opened', () => {
  it('is highlighted even though nothing was highlighted before', () => {
    expect(followActiveVerse(verses, undefined, 10)).toEqual({ 0: 10 });
  });
});

// A Bani or ceremony verse as the pane holds it: `verseId` is the verse, `ID`
// is its position, and `crossPlatformId` is what a phone names it by.
const baniVerses = [
  { ID: 0, verseId: 4501, crossPlatformId: 91 },
  { ID: 1, verseId: 4502, crossPlatformId: 92 },
  { ID: 2, verseId: 4503, crossPlatformId: 93 },
];

describe('a line picked on a phone', () => {
  it('resolves to the verse, not to its position in the Bani', () => {
    // The defect this replaces passed `ID`, the position, where the verse was
    // expected. The pane compares the id it is given against each verse's own
    // id, so a position matched nothing and the highlight never moved.
    expect(findVerseByCrossPlatformId(baniVerses, 93)).toEqual({
      verseId: 4503,
      verseIndex: 2,
    });
  });

  it('gives back a verse and a position that describe the same line', () => {
    const picked = findVerseByCrossPlatformId(baniVerses, 92);
    expect(baniVerses[picked.verseIndex].verseId).toBe(picked.verseId);
  });

  it('is not confused by a position that looks like a cross-platform id', () => {
    // `1` is a valid position but no line's cross-platform id.
    expect(findVerseByCrossPlatformId(baniVerses, 1)).toBeNull();
  });
});

describe('a line picked before the Bani finished loading', () => {
  it('resolves to nothing, so the caller can apply it once the verses arrive', () => {
    expect(findVerseByCrossPlatformId([], 93)).toBeNull();
  });
});

describe('no line picked at all', () => {
  it('resolves to nothing rather than to the first line', () => {
    expect(findVerseByCrossPlatformId(baniVerses, null)).toBeNull();
    expect(findVerseByCrossPlatformId(baniVerses, undefined)).toBeNull();
    expect(findVerseByCrossPlatformId(baniVerses, '')).toBeNull();
  });

  it('does not seize on a Shabad, where no verse has a cross-platform id', () => {
    // `filterRequiredVerseItems` gives a verse without one the empty string, so
    // every line of an ordinary Shabad carries the same empty id. Matching on it
    // would drag the reading to the first line the moment a Shabad was open.
    const shabadVerses = [
      { ID: 0, verseId: 3001, crossPlatformId: '' },
      { ID: 1, verseId: 3002, crossPlatformId: '' },
    ];
    expect(findVerseByCrossPlatformId(shabadVerses, '')).toBeNull();
    expect(findVerseByCrossPlatformId(shabadVerses, null)).toBeNull();
  });
});
