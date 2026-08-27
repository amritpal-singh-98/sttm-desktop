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
const BANI_CONTENT = { baniType: 'bani', shabadId: 7 };
const pick = (crossPlatformId) => ({ ...BANI_CONTENT, crossPlatformId });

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
    expect(findVerseByCrossPlatformId(baniVerses, pick(93), BANI_CONTENT)).toEqual({
      verseId: 4503,
      verseIndex: 2,
    });
  });

  it('gives back a verse and a position that describe the same line', () => {
    const picked = findVerseByCrossPlatformId(baniVerses, pick(92), BANI_CONTENT);
    expect(baniVerses[picked.verseIndex].verseId).toBe(picked.verseId);
  });

  it('is not confused by a position that looks like a cross-platform id', () => {
    // `1` is a valid position but no line's cross-platform id.
    expect(findVerseByCrossPlatformId(baniVerses, pick(1), BANI_CONTENT)).toBeNull();
  });
});

describe('a line picked before the Bani finished loading', () => {
  it('resolves to nothing, so the caller can apply it once the verses arrive', () => {
    expect(findVerseByCrossPlatformId([], pick(93), BANI_CONTENT)).toBeNull();
  });
});

describe('no line picked at all', () => {
  it('resolves to nothing rather than to the first line', () => {
    expect(findVerseByCrossPlatformId(baniVerses, null, BANI_CONTENT)).toBeNull();
    expect(findVerseByCrossPlatformId(baniVerses, undefined, BANI_CONTENT)).toBeNull();
    expect(findVerseByCrossPlatformId(baniVerses, pick(''), BANI_CONTENT)).toBeNull();
  });

  it('does not seize on a Shabad, where no verse has a cross-platform id', () => {
    // `filterRequiredVerseItems` gives a verse without one the empty string, so
    // every line of an ordinary Shabad carries the same empty id. Matching on it
    // would drag the reading to the first line the moment a Shabad was open.
    const shabadVerses = [
      { ID: 0, verseId: 3001, crossPlatformId: '' },
      { ID: 1, verseId: 3002, crossPlatformId: '' },
    ];
    expect(findVerseByCrossPlatformId(shabadVerses, pick(''), BANI_CONTENT)).toBeNull();
    expect(findVerseByCrossPlatformId(shabadVerses, null, BANI_CONTENT)).toBeNull();
  });
});

describe('a pick meant for other content', () => {
  it('is left for the pane that owns it', () => {
    // Every pane watches the same pick and each searches its own verses, so
    // without this the first pane holding a matching id consumes it.
    const forAnotherBani = { baniType: 'bani', shabadId: 99, crossPlatformId: 93 };
    expect(findVerseByCrossPlatformId(baniVerses, forAnotherBani, BANI_CONTENT)).toBeNull();
  });

  it('is not taken by a pane showing a different kind of content', () => {
    // Ceremony ids and Bani ids are drawn from ranges that overlap, so a
    // ceremony pick can match a Bani verse by number alone.
    const ceremonyPick = { baniType: 'ceremony', shabadId: 7, crossPlatformId: 93 };
    expect(findVerseByCrossPlatformId(baniVerses, ceremonyPick, BANI_CONTENT)).toBeNull();
  });
});
