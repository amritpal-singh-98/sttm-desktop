/**
 * Reading Shabads for the infinitely scrolling deck.
 *
 * Two behaviours are worth pinning. Gap tolerance: Shabad ids ascend but are not
 * contiguous, and treating a gap as the end would stall an unattended Akhand
 * Paatth part-way through. Scripture boundaries: ids ascend across scriptures
 * too, so a reading that ran on numerically would roll from the end of one into
 * the start of another. Both failures only show up hours into a real programme,
 * so they have to be caught here.
 */

jest.mock('../../../www/main/banidb', () => ({ loadShabadSafe: jest.fn() }));

const banidb = require('../../../www/main/banidb');

const {
  readShabad,
  readNextShabad,
  readPrevShabad,
  MAX_SHABAD_ID_GAP,
} = require('../../../www/main/viewer/akhandpatt/shabad-feed');

const verseRow = (shabadId, sourceId) => ({
  ID: shabadId * 1000,
  Gurmukhi: `verse ${shabadId}`,
  ...(sourceId ? { Source: { SourceID: sourceId } } : {}),
});

/**
 * Serve a source whose only populated ids are those listed, so a gap is simply
 * an id that was left out. Rows carry no `Source`, which doubles as the case
 * where the DB does not supply one.
 */
const sourceWith = (populatedIds) => {
  banidb.loadShabadSafe.mockImplementation((shabadId) =>
    Promise.resolve(populatedIds.includes(shabadId) ? [verseRow(shabadId)] : []),
  );
};

/**
 * Serve ids that each belong to a named scripture, so a boundary is simply two
 * ids whose sources differ.
 */
const scripturesById = (sourceIdByShabadId) => {
  banidb.loadShabadSafe.mockImplementation((shabadId) =>
    Promise.resolve(
      sourceIdByShabadId[shabadId] ? [verseRow(shabadId, sourceIdByShabadId[shabadId])] : [],
    ),
  );
};

describe('readNextShabad', () => {
  it('steps over a gap in the id space', async () => {
    // 1640 is unused in the real SGGS, roughly a third of the way through.
    sourceWith([1639, 1641]);
    await expect(readNextShabad(1639)).resolves.toMatchObject({ shabadId: 1641 });
  });

  it('returns the immediate next id when there is no gap', async () => {
    sourceWith([10, 11]);
    await expect(readNextShabad(10)).resolves.toMatchObject({ shabadId: 11 });
  });

  it('reports the end of the source once the gap budget is spent', async () => {
    sourceWith([5540]);
    await expect(readNextShabad(5540)).resolves.toBeNull();
    // The budget, plus the one lookup that establishes the origin's scripture.
    expect(banidb.loadShabadSafe).toHaveBeenCalledTimes(MAX_SHABAD_ID_GAP + 1);
  });

  it('detaches verses from Realm rather than passing rows through', async () => {
    // Rows arrive as Realm proxies that revoke when their instance is reclaimed.
    // Only the fields the deck renders are copied, and by value.
    const row = {
      ID: 7,
      Gurmukhi: 'g',
      English: 'e',
      Translations: 't',
      Visraam: 'v',
      Shabads: [],
      Source: { SourceID: 'G' },
    };
    banidb.loadShabadSafe.mockResolvedValue([row]);
    const { verses } = await readShabad(7);
    expect(verses[0]).toEqual({
      ID: 7,
      Gurmukhi: 'g',
      English: 'e',
      Translations: 't',
      Visraam: 'v',
    });
    expect(verses[0]).not.toBe(row);
  });
});

describe('scripture boundaries', () => {
  // The one place in the DB where two scriptures meet with no gap to hide
  // behind: Bhai Gurdas Singh Ji Vaaran ends at 41027, Bhai Gurdas Ji Vaaran
  // begins at 41028.
  const atTheJoin = { 41026: 'S', 41027: 'S', 41028: 'B', 41029: 'B' };

  it('ends the reading rather than rolling into the next scripture', async () => {
    scripturesById(atTheJoin);
    await expect(readNextShabad(41027)).resolves.toBeNull();
  });

  it('ends the reading walking backwards too', async () => {
    scripturesById(atTheJoin);
    await expect(readPrevShabad(41028)).resolves.toBeNull();
  });

  it('still steps over a gap within one scripture', async () => {
    // The check must not be so eager that it mistakes a gap for a boundary.
    scripturesById({ 1639: 'G', 1641: 'G' });
    await expect(readNextShabad(1639)).resolves.toMatchObject({ shabadId: 1641 });
  });

  it('reads on when the DB supplies no source to compare', async () => {
    // Stopping early would strand a programme; the gap budget still bounds it.
    sourceWith([10, 11]);
    await expect(readNextShabad(10)).resolves.toMatchObject({ shabadId: 11 });
  });
});

describe('readPrevShabad', () => {
  it('steps over a gap walking backwards', async () => {
    sourceWith([1639, 1641]);
    await expect(readPrevShabad(1641)).resolves.toMatchObject({ shabadId: 1639 });
  });

  it('stops at the start of the source without requesting id 0', async () => {
    // Ids are 1-indexed. Walking below that would thrash against empty results
    // on every wheel-up rather than settling.
    sourceWith([]);
    await expect(readPrevShabad(1)).resolves.toBeNull();
    expect(banidb.loadShabadSafe).not.toHaveBeenCalledWith(0);
  });
});

describe('readShabad', () => {
  it('returns exactly the requested Shabad, never a neighbour', async () => {
    // Seeding must land on the Shabad the reader chose; an empty result is the
    // caller's cue to retry, not to move on.
    sourceWith([21]);
    await expect(readShabad(20)).resolves.toBeNull();
    expect(banidb.loadShabadSafe).toHaveBeenCalledTimes(1);
  });
});
