/**
 * Reads Shabads from the source for the infinitely scrolling deck.
 *
 * Two concerns live here rather than in the scroll hook: detaching rows from
 * Realm before they reach React state, and stepping over unused Shabad ids so
 * that a gap in the source is not mistaken for its end.
 *
 * Shabad ids ascend through a source but are not contiguous. The SGGS has a
 * handful of unused ids -- the first at 1640, a little under a third of the way
 * through -- and asking for one returns no verses. Reading that as the end of
 * the source would strand an unattended Akhand Paatth mid-programme, so a short
 * run of empty ids is stepped over before the source is taken to have ended.
 */

const banidb = require('../../banidb');

/**
 * How many consecutive empty ids to step over before concluding that the source
 * has ended. Every known gap in the SGGS is a single id, so this is generous;
 * it only needs to be small enough that the true end of the source is still
 * reached promptly. Each probe is one indexed lookup (~1ms).
 */
export const MAX_SHABAD_ID_GAP = 10;

/** Shabad ids are 1-indexed, so this is the floor for backward reads. */
const FIRST_SHABAD_ID = 1;

// The only verse fields the deck (the `Slide` subtree) and the overlay
// (`filterOverlayVerseItems` + the downstream OBS / broadcast pipeline) ever
// read. Everything here is a scalar string, so copying them severs the Realm
// binding completely -- see below -- without pulling in any linked objects.
const VERSE_DISPLAY_FIELDS = ['ID', 'Gurmukhi', 'English', 'Translations', 'Visraam'];

// Detach verses from Realm the instant they load. The deck and the overlay hold
// them in React state across many later store actions; if the Realm instance
// that produced them is reclaimed (Akhand Paatth's continuous JIT loading opens
// a fresh one per Shabad) the proxies revoke and the next access throws.
//
// An explicit shallow pick -- rather than `toJSON()` -- is essential for
// performance: a Verse links to its `Shabads`, and each Shabad links back to
// all of its `Verses`, so `toJSON()` serialises that whole graph for every row,
// i.e. O(n^2) in the Shabad's length. On a long Shabad (e.g. 399 verses) that
// blocked the renderer for ~10s (white screen on load; frozen scroll controls
// mid-scroll). Copying the handful of scalar fields the UI actually consumes is
// O(n) and yields the exact plain shape those consumers already expect.
const materializeVerse = (row) => {
  const verse = {};
  VERSE_DISPLAY_FIELDS.forEach((field) => {
    verse[field] = row[field];
  });
  return verse;
};

const materializeVerses = (rows) => Array.from(rows || []).map(materializeVerse);

/**
 * Walk outwards from a candidate id until one yields verses, the id space runs
 * out, or the gap budget is spent.
 *
 * Recursive rather than a loop so each probe stays a plain promise chain; the
 * depth is bounded by `MAX_SHABAD_ID_GAP`.
 *
 * @param {number} candidateId Id to try
 * @param {1|-1} step Direction to walk on a miss
 * @param {number} remainingTries Probes left before giving up
 * @returns {Promise<{shabadId: number, verses: object[]}|null>} Null once the source ends
 */
const readShabadFrom = (candidateId, step, remainingTries) => {
  if (candidateId < FIRST_SHABAD_ID || remainingTries <= 0) {
    return Promise.resolve(null);
  }
  return banidb.loadShabadSafe(candidateId).then((rows) => {
    const verses = materializeVerses(rows);
    if (verses.length) {
      return { shabadId: candidateId, verses };
    }
    return readShabadFrom(candidateId + step, step, remainingTries - 1);
  });
};

/**
 * The Shabad with exactly this id.
 *
 * Seeding uses this rather than the continuation readers: the reader chose a
 * specific Shabad, so landing on a neighbouring one would be wrong. An empty
 * result is the caller's cue to retry, not to move on.
 *
 * @param {number} shabadId
 * @returns {Promise<{shabadId: number, verses: object[]}|null>} Null if it has no verses
 */
export const readShabad = (shabadId) =>
  banidb.loadShabadSafe(shabadId).then((rows) => {
    const verses = materializeVerses(rows);
    return verses.length ? { shabadId, verses } : null;
  });

/**
 * The next Shabad after `afterShabadId` that has verses.
 *
 * @param {number} afterShabadId Id of the Shabad currently at the window's tail
 * @returns {Promise<{shabadId: number, verses: object[]}|null>} Null at the end of the source
 */
export const readNextShabad = (afterShabadId) =>
  readShabadFrom(afterShabadId + 1, 1, MAX_SHABAD_ID_GAP);

/**
 * The nearest Shabad before `beforeShabadId` that has verses.
 *
 * @param {number} beforeShabadId Id of the Shabad currently at the window's head
 * @returns {Promise<{shabadId: number, verses: object[]}|null>} Null at the start of the source
 */
export const readPrevShabad = (beforeShabadId) =>
  readShabadFrom(beforeShabadId - 1, -1, MAX_SHABAD_ID_GAP);
