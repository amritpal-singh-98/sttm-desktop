/**
 * Keeping the highlighted line in step with the active verse.
 *
 * This is what used to depend on a line number the phone sent with its
 * selection: absent from the web controller's search results, and never
 * cleared once set, so a stale one held the highlight still.
 */

const { followActiveVerse } = require('../../www/main/navigator/shabad/utils/follow-active-verse');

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
