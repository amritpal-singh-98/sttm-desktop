import fs from 'fs';
import path from 'path';
import {
  rememberReadingPosition,
  recallReadingPosition,
  forgetReadingPosition,
} from '../../../www/main/viewer/akhandpatt/reading-position';

/**
 * Resuming a reading across a deck remount.
 *
 * The distinction that matters is between a remount (same selection, resume in
 * place) and a deliberate new selection (open where the reader asked). Getting
 * that backwards is invisible in a short test session and ruinous during a
 * multi-day Akhand Paatth, so it is pinned here.
 */

const SELECTION = 1200;

beforeEach(() => {
  forgetReadingPosition();
});

describe('reading position', () => {
  it('resumes a reading that is remounting', () => {
    rememberReadingPosition(SELECTION, 1387, 55123);
    expect(recallReadingPosition(SELECTION)).toEqual({ shabadId: 1387, verseId: 55123 });
  });

  it('does not resume into a different selection', () => {
    // The reader deliberately opened something else; it must open where they
    // asked, not hours downstream of the previous reading.
    rememberReadingPosition(SELECTION, 1387, 55123);
    expect(recallReadingPosition(4200)).toBeNull();
  });

  it('keeps only the latest position within a reading', () => {
    rememberReadingPosition(SELECTION, 1387, 55123);
    rememberReadingPosition(SELECTION, 1388, 55140);
    expect(recallReadingPosition(SELECTION)).toEqual({ shabadId: 1388, verseId: 55140 });
  });

  it('forgets on request, so a re-opened selection starts fresh', () => {
    rememberReadingPosition(SELECTION, 1387, 55123);
    forgetReadingPosition();
    expect(recallReadingPosition(SELECTION)).toBeNull();
  });

  it('has nothing to recall before a reading starts', () => {
    expect(recallReadingPosition(SELECTION)).toBeNull();
  });
});

/**
 * Where the hook must drop the remembered place.
 *
 * The module above is small and easy to get right; every bug in this area has
 * instead been a missing call site. The memory is deliberately permissive --
 * it answers "where had this reading got to?" without knowing why it is being
 * asked -- so the hook alone can tell a remount, which should resume, from a
 * fresh intention, which must not. Each branch below is one of those
 * intentions, and each is a single line that reads as optional.
 */
describe('the hook forgets a reading that has ended', () => {
  const hook = fs.readFileSync(
    path.join(__dirname, '../../../www/main/viewer/akhandpatt/useAkhandpattScroll.js'),
    'utf8',
  );

  /** The body of a branch, from its opening test to the given terminator. */
  const branch = (from, to) => {
    const start = hook.indexOf(from);
    expect(start).toBeGreaterThan(-1);
    const end = hook.indexOf(to, start);
    expect(end).toBeGreaterThan(start);
    return hook.slice(start, end);
  };

  it('when the reader leaves Akhand Paatth view', () => {
    // Otherwise re-entering on the same Shabad later resumes wherever the last
    // reading drifted to, rather than opening the line they selected.
    expect(branch('if (!akhandpatt) {', 'return undefined;')).toMatch(/forgetReadingPosition\(\)/);
  });

  it('when the reader selects a verse that has been pruned away', () => {
    // The deck is rebuilt from the same seed, which is indistinguishable from a
    // remount unless the memory is dropped first -- so the resume would win and
    // the selection would be silently discarded.
    expect(branch("traceScroll('reseedForPrunedVerse'", 'setSeedNonce')).toMatch(
      /forgetReadingPosition\(\)/,
    );
  });

  it('when a different Shabad is opened', () => {
    // At most one reading is remembered, and it is the one on screen.
    expect(branch('const resume = recallReadingPosition(', 'const loadShabadId')).toMatch(
      /forgetReadingPosition\(\)/,
    );
  });
});
