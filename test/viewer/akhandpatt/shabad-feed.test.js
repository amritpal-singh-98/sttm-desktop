/**
 * Reading Shabads for the infinitely scrolling deck.
 *
 * The behaviour worth pinning here is gap tolerance. Shabad ids ascend but are
 * not contiguous, and treating a gap as the end of the source would silently
 * stall an unattended Akhand Paatth part-way through -- a failure that only
 * shows up hours into a real programme, so it has to be caught in a unit test.
 */

jest.mock('../../../www/main/banidb', () => ({ loadShabadSafe: jest.fn() }));

const banidb = require('../../../www/main/banidb');

const {
  readShabad,
  readNextShabad,
  readPrevShabad,
  MAX_SHABAD_ID_GAP,
} = require('../../../www/main/viewer/akhandpatt/shabad-feed');

/**
 * Serve a source whose only populated ids are those listed, so a gap is simply
 * an id that was left out.
 */
const sourceWith = (populatedIds) => {
  banidb.loadShabadSafe.mockImplementation((shabadId) =>
    Promise.resolve(
      populatedIds.includes(shabadId)
        ? [{ ID: shabadId * 1000, Gurmukhi: `verse ${shabadId}` }]
        : [],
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
    expect(banidb.loadShabadSafe).toHaveBeenCalledTimes(MAX_SHABAD_ID_GAP);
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
    expect(banidb.loadShabadSafe).not.toHaveBeenCalled();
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
