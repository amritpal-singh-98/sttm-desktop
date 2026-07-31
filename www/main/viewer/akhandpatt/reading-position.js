/**
 * Where the reader had got to, held outside the React tree.
 *
 * A render fault unmounts the deck: `ErrorBoundary` catches it, waits, and React
 * mounts a fresh `ShabadDeck` whose refs all start empty. Seeding that from the
 * navigator's selection would rewind the reading to wherever the operator last
 * clicked -- on an unattended Akhand Paatth, potentially hours back. Module
 * state outlives the remount, so the deck can resume in place.
 *
 * Kept deliberately outside the store: this is not a setting, it should not
 * broadcast, and it must not survive a restart. It is a scratch note for the
 * few hundred milliseconds a remount takes.
 *
 * Recorded against the selection that began the reading so that a *deliberate*
 * new selection is never overridden -- only a remount of the same one resumes.
 */

let position = null;

/**
 * Note the verse currently on the centre line.
 *
 * @param {number} seedShabadId The selection this reading started from
 * @param {number} shabadId The Shabad that verse belongs to
 * @param {number} verseId The verse itself
 */
export const rememberReadingPosition = (seedShabadId, shabadId, verseId) => {
  position = { seedShabadId, shabadId, verseId };
};

/**
 * The position to resume from, if this is the same reading.
 *
 * @param {number} seedShabadId The selection about to be seeded
 * @returns {{shabadId: number, verseId: number}|null} Null for a new selection
 */
export const recallReadingPosition = (seedShabadId) => {
  if (!position || position.seedShabadId !== seedShabadId) {
    return null;
  }
  return { shabadId: position.shabadId, verseId: position.verseId };
};

/** Discard the note -- the reader has left this reading. */
export const forgetReadingPosition = () => {
  position = null;
};
