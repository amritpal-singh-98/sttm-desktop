/**
 * Pure, framework-free helpers that maintain the sliding window of Shabads
 * rendered during Akhand Paatth infinite scroll.
 *
 * "Window" here means a range of the reading, not a browser or Electron window:
 * the stretch of Shabads currently mounted, which advances as the reader does.
 * `shabad-feed` supplies what goes in; this module decides what stays.
 *
 * The window is modelled as an ordered list of `segments` (one per loaded
 * Shabad) alongside a flattened `verses` array (the exact list handed to the
 * renderer). Keeping the two in lock-step lets the scroller append the next
 * Shabad at the bottom and drop exhausted Shabads from the top without ever
 * re-scanning the whole collection.
 *
 * These helpers hold no DOM or React state and are therefore trivially
 * unit-testable; all scroll-position bookkeeping lives in the hook that
 * consumes them.
 *
 * @typedef {{ shabadId: number, count: number }} WindowSegment
 * @typedef {{ segments: WindowSegment[], verses: object[] }} ShabadWindow
 */

/**
 * Build a fresh window seeded with a single Shabad.
 *
 * @param {number} shabadId The seed Shabad's id
 * @param {object[]} verses The seed Shabad's verse rows, in order
 * @returns {ShabadWindow}
 */
export const createWindow = (shabadId, verses) => ({
  segments: [{ shabadId, count: verses.length }],
  verses: [...verses],
});

/**
 * Append a Shabad to the bottom of the window.
 *
 * A no-op (returns the same window) when the Shabad has no verses, so callers
 * can treat an empty result as "end of the Granth".
 *
 * @param {ShabadWindow} shabadWindow
 * @param {number} shabadId
 * @param {object[]} verses
 * @returns {ShabadWindow}
 */
export const appendShabad = (shabadWindow, shabadId, verses) => {
  if (!verses.length) {
    return shabadWindow;
  }
  return {
    segments: [...shabadWindow.segments, { shabadId, count: verses.length }],
    verses: [...shabadWindow.verses, ...verses],
  };
};

/**
 * Prepend a Shabad to the top of the window.
 *
 * A no-op (returns the same window) when the Shabad has no verses, so callers
 * can treat an empty result as "start of the Granth". The caller must
 * compensate scroll position afterwards, since inserting verses above the
 * viewport shifts everything on screen down.
 *
 * @param {ShabadWindow} shabadWindow
 * @param {number} shabadId
 * @param {object[]} verses
 * @returns {ShabadWindow}
 */
export const prependShabad = (shabadWindow, shabadId, verses) => {
  if (!verses.length) {
    return shabadWindow;
  }
  return {
    segments: [{ shabadId, count: verses.length }, ...shabadWindow.segments],
    verses: [...verses, ...shabadWindow.verses],
  };
};

/**
 * Drop the first (top-most) Shabad from the window.
 *
 * Removes at most one segment and never empties the window, so there is always
 * something on screen. The `removedCount` lets the caller compensate scroll
 * position for the verses that disappeared from the top.
 *
 * @param {ShabadWindow} shabadWindow
 * @returns {{ shabadWindow: ShabadWindow, removedCount: number }}
 */
export const dropFirstSegment = (shabadWindow) => {
  if (shabadWindow.segments.length <= 1) {
    return { shabadWindow, removedCount: 0 };
  }
  const [first, ...rest] = shabadWindow.segments;
  return {
    shabadWindow: {
      segments: rest,
      verses: shabadWindow.verses.slice(first.count),
    },
    removedCount: first.count,
  };
};

/**
 * Drop the last (bottom-most) Shabad from the window.
 *
 * The mirror of {@link dropFirstSegment}. Removing content below the viewport
 * shifts nothing on screen, so -- unlike a top prune -- the caller needs no
 * scroll compensation. Never empties the window.
 *
 * @param {ShabadWindow} shabadWindow
 * @returns {{ shabadWindow: ShabadWindow, removedCount: number }}
 */
export const dropLastSegment = (shabadWindow) => {
  if (shabadWindow.segments.length <= 1) {
    return { shabadWindow, removedCount: 0 };
  }
  const last = shabadWindow.segments[shabadWindow.segments.length - 1];
  return {
    shabadWindow: {
      segments: shabadWindow.segments.slice(0, -1),
      verses: shabadWindow.verses.slice(0, shabadWindow.verses.length - last.count),
    },
    removedCount: last.count,
  };
};

/**
 * The id of the Shabad at the window's tail.
 *
 * Continuation is not simply this + 1: ids are not contiguous, so finding the
 * Shabad that actually follows is `shabad-feed.js`'s job.
 *
 * @param {ShabadWindow} shabadWindow
 * @returns {number|null} Tail Shabad id, or `null` for an empty window
 */
export const lastShabadId = (shabadWindow) => {
  if (!shabadWindow.segments.length) {
    return null;
  }
  return shabadWindow.segments[shabadWindow.segments.length - 1].shabadId;
};

/**
 * The id of the Shabad at the window's head.
 *
 * @param {ShabadWindow} shabadWindow
 * @returns {number|null} Head Shabad id, or `null` for an empty window
 */
export const firstShabadId = (shabadWindow) => {
  if (!shabadWindow.segments.length) {
    return null;
  }
  return shabadWindow.segments[0].shabadId;
};

/**
 * The id of the Shabad a given verse belongs to.
 *
 * Verses carry only display fields, so ownership is recovered from the segment
 * counts -- which is the point of keeping `segments` and `verses` in lock-step.
 *
 * @param {ShabadWindow} shabadWindow
 * @param {number} verseId
 * @returns {number|null} Owning Shabad id, or `null` if the verse is not mounted
 */
export const shabadIdOfVerse = (shabadWindow, verseId) => {
  const index = shabadWindow.verses.findIndex((verse) => verse.ID === verseId);
  if (index === -1) {
    return null;
  }
  let firstIndexOfSegment = 0;
  for (let i = 0; i < shabadWindow.segments.length; i += 1) {
    firstIndexOfSegment += shabadWindow.segments[i].count;
    if (index < firstIndexOfSegment) {
      return shabadWindow.segments[i].shabadId;
    }
  }
  return null;
};
