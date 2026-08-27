/**
 * @jest-environment jsdom
 */

/**
 * The ceremony id a phone sends, against the real database.
 *
 * The ceremonies API gives the phone a `verseId` for each line, and the desktop
 * has to turn that back into a verse. Nothing recorded what those ids were, so
 * `load-ceremony` never carried one and a ceremony line picked on a phone could
 * never be resolved. This checks the mapping against the database the app
 * actually ships with, rather than against an assumption about it.
 *
 * Skipped where the database is absent, so a checkout without one still runs
 * the suite. It is present on any machine that has opened the app.
 */

const path = require('path');
const fs = require('fs');

const {
  filterRequiredVerseItems,
} = require('../../www/main/navigator/shabad/utils/filter-verse-items');
const {
  findVerseByCrossPlatformId,
} = require('../../www/main/navigator/shabad/utils/verse-selection');

const USER_DATA = path.join(process.env.APPDATA || '', 'SikhiToTheMax');
const REALM_PATH = path.join(USER_DATA, 'sttmdesktop-evergreen-v2.realm');
const SCHEMA_PATH = path.join(USER_DATA, 'realm-schema-evergreen.json');

const hasDatabase = fs.existsSync(REALM_PATH) && fs.existsSync(SCHEMA_PATH);
const describeWithDatabase = hasDatabase ? describe : describe.skip;

/** What `load-ceremony` builds, over rows straight from the database. */
const mapCeremonyRows = (rows, ceremonyId) =>
  rows
    .map((rowDb) => {
      let row = rowDb;
      if (rowDb.Verse) {
        row = rowDb.Verse;
      }
      if (rowDb.Custom && rowDb.Custom.ID) {
        row = rowDb.Custom;
      }
      row.shabadID = `ceremony-${rowDb.Ceremony.Token}`;
      row.ceremonyName = rowDb.Ceremony.Gurmukhi;
      row.ceremonyId = rowDb.Ceremony.ID;
      row.crossPlatformID = rowDb.ID;
      if (rowDb.VerseRange && rowDb.VerseRange.length) {
        row = rowDb.VerseRange.map((verse) => Object.assign(verse, { crossPlatformID: rowDb.ID }));
      }
      row.sessionKey = `ceremony-${ceremonyId}`;
      return row;
    })
    .filter(Boolean);

describeWithDatabase('a ceremony line picked on a phone', () => {
  let realm;
  let Realm;

  beforeAll(async () => {
    // eslint-disable-next-line global-require
    Realm = require('realm');
    // eslint-disable-next-line global-require, import/no-dynamic-require
    const schema = require(SCHEMA_PATH);
    realm = await Realm.open({
      path: REALM_PATH,
      readOnly: true,
      schema: schema.schemas,
      schemaVersion: schema.schemaVersion,
    });
  }, 60000);

  afterAll(() => {
    if (realm) {
      realm.close();
    }
  });

  const ceremonyVerses = (ceremonyId) => {
    const rows = realm
      .objects('Ceremonies_Shabad')
      .filtered('Ceremony.ID == $0', ceremonyId)
      .sorted('Seq');
    return {
      rows: Array.from(rows),
      verses: filterRequiredVerseItems(mapCeremonyRows(Array.from(rows), ceremonyId)),
    };
  };

  it.each([2, 3, 5, 6])('resolves to a line of ceremony %i', (ceremonyId) => {
    const { rows, verses } = ceremonyVerses(ceremonyId);
    expect(verses.length).toBeGreaterThan(0);

    // The ids the API gives the phone are these row ids, so a tap arrives as one.
    [0, Math.floor(rows.length / 2), rows.length - 1].forEach((position) => {
      const found = findVerseByCrossPlatformId(
        verses,
        { baniType: 'ceremony', shabadId: ceremonyId, crossPlatformId: rows[position].ID },
        { baniType: 'ceremony', shabadId: ceremonyId },
      );
      expect(found).not.toBeNull();
      expect(verses[found.verseIndex].verseId).toBe(found.verseId);
    });
  });

  it('carries an id for every line, so none of them is unreachable', () => {
    const { verses } = ceremonyVerses(3);
    expect(verses.every((verse) => verse.crossPlatformId)).toBe(true);
  });

  it('is ignored when it names a line of some other ceremony', () => {
    const { rows, verses } = ceremonyVerses(3);
    const found = findVerseByCrossPlatformId(
      verses,
      { baniType: 'ceremony', shabadId: 5, crossPlatformId: rows[0].ID },
      { baniType: 'ceremony', shabadId: 3 },
    );
    expect(found).toBeNull();
  });
});
