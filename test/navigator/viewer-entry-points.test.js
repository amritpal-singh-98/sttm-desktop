/**
 * The viewer shows exactly one thing at a time, and `isMiscSlide` outranks all of
 * it: while that flag is set, `ShabadDeck` skips every one of its three content
 * effects (Shabad, Sundar Gutka, ceremony). So any code that asks the viewer to
 * open something must clear the flag first, or the request is dropped in silence
 * -- no error, no log, just a button that appears not to work.
 *
 * That rule was never written down, so it was followed in some places and not
 * others, and each new entry point had to rediscover it. Auditing found seven
 * routes that did not follow it, including "pick the Shabad you were just
 * reading out of History", which is how it was finally noticed.
 *
 * Point-in-time fixes would not have helped: the same omission would arrive with
 * the next entry point. This suite therefore asserts the *rule*, by finding every
 * caller that switches on a content source rather than by listing the ones known
 * today. A new route that forgets fails here on the day it is written.
 */
const fs = require('fs');
const path = require('path');

const MAIN = path.join(__dirname, '..', '..', 'www', 'main');

/** Every `.js`/`.jsx` file under `www/main`, keyed by path relative to it. */
const sourceFiles = () => {
  const found = new Map();
  const walk = (dir) => {
    fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.jsx?$/.test(entry.name)) {
        const key = path.relative(MAIN, full).split(path.sep).join('/');
        found.set(key, fs.readFileSync(full, 'utf8'));
      }
    });
  };
  walk(MAIN);
  return found;
};

// The three content sources `ShabadDeck` loads from. Switching any of them on is
// what makes a caller an entry point.
const OPENS_VIEWER_CONTENT = [
  /setActiveShabadId\(/,
  /setIsSundarGutkaBani\(true\)/,
  /setIsCeremonyBani\(true\)/,
];

const CLEARS_MISC_SLIDE = /setIsMiscSlide\(false\)/;

/**
 * Shared helpers that switch on a content source but are only ever reached
 * through an entry point that has already cleared the flag. Each names the
 * caller it relies on, and that claim is checked below rather than trusted.
 */
const DELEGATED = {
  'navigator/shabad/utils/change-verse.js': {
    exportedAs: 'changeVerse',
    clearedBy: 'navigator/shabad/ShabadText.jsx',
  },
};

const files = sourceFiles();

const entryPoints = [...files.entries()]
  .filter(([, source]) => OPENS_VIEWER_CONTENT.some((pattern) => pattern.test(source)))
  .map(([file]) => file);

describe('every route into the viewer stands down the misc slide', () => {
  it('finds the entry points at all, so the suite cannot pass by scanning nothing', () => {
    expect(entryPoints.length).toBeGreaterThanOrEqual(9);
  });

  it.each(entryPoints)('%s', (file) => {
    if (DELEGATED[file]) {
      return;
    }
    expect(files.get(file)).toMatch(CLEARS_MISC_SLIDE);
  });
});

describe('the delegated helpers really are covered by the caller they name', () => {
  it.each(Object.keys(DELEGATED))('%s', (file) => {
    const { exportedAs, clearedBy } = DELEGATED[file];

    expect(files.has(clearedBy)).toBe(true);
    expect(files.get(clearedBy)).toMatch(CLEARS_MISC_SLIDE);

    // The exemption only holds while that caller is the *only* one, so count them
    // rather than assuming. `utils/index.js` re-exports and does not call.
    const callers = [...files.entries()]
      .filter(([name]) => name !== file && !name.endsWith('utils/index.js'))
      .filter(([, source]) => new RegExp(`\\b${exportedAs}\\(`).test(source))
      .map(([name]) => name);

    expect(callers).toEqual([clearedBy]);
  });
});

describe('showing a misc slide interrupts the reading rather than ending it', () => {
  /**
   * REGRESSION GUARD. `addMiscSlide` used to turn the `akhandpatt` setting off,
   * a workaround from when the continuous view could not stand a misc slide
   * down. The viewer has gated on `akhandpatt && !isMiscSlide` since, so the
   * write was redundant -- but it is a *persisted* setting, so one tap on Quick
   * Insert dropped the operator out of a live Akhand Paatth for good, mid
   * programme, and the change survived a restart.
   *
   * Autoplay is a different matter and is deliberately still stopped: coming
   * back to a stationary reading and pressing play is safer than motion the
   * operator did not ask for.
   */
  const useSlides = files.get('common/hooks/useSlides.js');
  const addMiscSlide = useSlides.slice(
    useSlides.indexOf('const addMiscSlide'),
    useSlides.indexOf('const displayWaheguruSlide'),
  );

  it('leaves the chosen view alone', () => {
    expect(addMiscSlide).not.toMatch(/setAkhandpatt\(/);
  });

  it('still stops autoplay', () => {
    expect(addMiscSlide).toMatch(/setAutoplayToggle\(false\)/);
  });
});
