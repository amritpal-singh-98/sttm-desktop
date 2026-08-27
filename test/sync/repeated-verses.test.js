/**
 * @jest-environment jsdom
 */

/**
 * Gurbani repeats verses, so a verse id does not name a line.
 *
 * Rehras Sahib at its longest carries verse 471 at two places, and the Anand
 * Karaj reads a passage of twenty-four verses twice. Searching the verse list
 * for the active verse therefore finds the first line carrying it, which is not
 * where the operator is once the reading passes the second. What settles it is
 * where the highlight already sits.
 *
 * The repeats are read out of the database the app ships with rather than made
 * up, so this keeps testing the real shape of the text.
 */

const path = require('path');
const fs = require('fs');

const {
  filterRequiredVerseItems,
} = require('../../www/main/navigator/shabad/utils/filter-verse-items');
const { followActiveVerse } = require('../../www/main/navigator/shabad/utils/verse-selection');

const USER_DATA = path.join(process.env.APPDATA || '', 'SikhiToTheMax');
const REALM_PATH = path.join(USER_DATA, 'sttmdesktop-evergreen-v2.realm');
const SCHEMA_PATH = path.join(USER_DATA, 'realm-schema-evergreen.json');
const hasDatabase = fs.existsSync(REALM_PATH) && fs.existsSync(SCHEMA_PATH);

// Rehras Sahib at `long`, shortened: verse 471 sits at both 98 and 161.
const REPEATED = 471;
const rehras = Array.from({ length: 200 }, (unused, i) => ({ verseId: 1000 + i }));
rehras[98] = { verseId: REPEATED };
rehras[161] = { verseId: REPEATED };

const positionsIn = (verses, verseId) =>
  verses.reduce((found, verse, index) => {
    if (verse.verseId === verseId) found.push(index);
    return found;
  }, []);

describe('a verse that names more than one line', () => {
  const [firstLine, laterLine] = positionsIn(rehras, REPEATED);

  it('is what this fixture holds', () => {
    // The cases below are only meaningful on a list that repeats: without it
    // a highlight at `laterLine` would be a state the app cannot produce.
    expect(positionsIn(rehras, REPEATED)).toHaveLength(2);
  });

  it('leaves the highlight on the line the operator reached', () => {
    // Searching would find the earlier line and drag the reading back
    // sixty-three lines, where the space bar walks the passage again for ever.
    expect(followActiveVerse(rehras, { [laterLine]: REPEATED }, REPEATED)).toBeNull();
  });

  it('still settles when the first line is the one highlighted', () => {
    expect(followActiveVerse(rehras, { [firstLine]: REPEATED }, REPEATED)).toBeNull();
  });

  it('moves to it at all when the highlight is somewhere else', () => {
    // The control for the two above: proves they are suppressed because the
    // highlight is already on the verse, not because nothing ever moves.
    expect(followActiveVerse(rehras, { 5: 1005 }, REPEATED)).toEqual({ [firstLine]: REPEATED });
  });
});

describe('what decides whether to move', () => {
  const [firstLine] = positionsIn(rehras, REPEATED);

  it('is where the highlight is, not where the pane has been', () => {
    // Away from a verse and back to it, as re-picking a line from search or
    // history does. Deciding from the last line the pane moved to itself
    // suppressed the return and left the highlight behind on the other one.
    const away = followActiveVerse(rehras, { [firstLine]: REPEATED }, 1005);
    expect(away).toEqual({ 5: 1005 });
    expect(followActiveVerse(rehras, away, REPEATED)).toEqual({ [firstLine]: REPEATED });
  });

  it('ignores a verse the pane is not showing', () => {
    expect(followActiveVerse(rehras, { 5: 1005 }, 99999)).toBeNull();
  });

  it('copes with nothing highlighted yet', () => {
    expect(followActiveVerse(rehras, {}, 1005)).toEqual({ 5: 1005 });
  });

  it('corrects a highlight left over from other content', () => {
    // The line the highlight names does not carry the verse in this list, so
    // it is not showing it and the pane has to move.
    expect(followActiveVerse(rehras, { 10: 1005 }, 1005)).toEqual({ 5: 1005 });
  });

  it('corrects the -1 written when a verse is not on screen yet', () => {
    // ShabadText sets `{ [findIndex(...)]: activeVerseId }`, and that search
    // returns -1 while the verses are still loading.
    expect(followActiveVerse(rehras, { '-1': 1005 }, 1005)).toEqual({ 5: 1005 });
  });
});

(hasDatabase ? describe : describe.skip)('the repeats in the shipped text', () => {
  let realm;
  let verses;

  beforeAll(async () => {
    // eslint-disable-next-line global-require
    const Realm = require('realm');
    // eslint-disable-next-line global-require, import/no-dynamic-require
    const schema = require(SCHEMA_PATH);
    realm = await Realm.open({
      path: REALM_PATH,
      readOnly: true,
      schema: schema.schemas,
      schemaVersion: schema.schemaVersion,
    });
    const rows = realm
      .objects('Banis_Shabad')
      .filtered('Bani.ID == 21 && existsTaksal == true')
      .sorted('Seq');
    verses = filterRequiredVerseItems(
      Array.from(rows)
        .filter((row) => row.MangalPosition !== 'above')
        .map((row) => row.Custom || row.Verse || row),
    );
  }, 60000);

  afterAll(() => realm && realm.close());

  const positionsOf = (verseId) => positionsIn(verses, verseId);

  it('are still there, so this is worth guarding', () => {
    // Without this the two below would pass on a text that never repeats.
    expect(positionsOf(471).length).toBeGreaterThan(1);
  });

  it('do not drag the reading backwards', () => {
    const [first, later] = positionsOf(471);
    expect(later).toBeGreaterThan(first);
    expect(followActiveVerse(verses, { [later]: 471 }, 471)).toBeNull();
  });

  it('are reachable from elsewhere in the Bani', () => {
    const [first] = positionsOf(471);
    expect(followActiveVerse(verses, { 0: verses[0].verseId }, 471)).toEqual({ [first]: 471 });
  });
});
