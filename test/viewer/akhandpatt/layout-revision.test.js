/**
 * Keeps `LAYOUT_AFFECTING_SETTINGS` honest.
 *
 * The Akhand Paatth deck holds the reader's place across a reflow by being told
 * that one happened. If a setting that changes a verse's height is missing from
 * that list, nothing breaks loudly -- the deck slides the reader's place
 * away when they adjust it, a defect that is easy to miss.
 *
 * So every setting the Slide subtree reads is partitioned here: it is either
 * height-affecting, and named in the module's list, or height-neutral, and named
 * in the allow-list below. A new setting that nobody has classified fails the
 * build, which is the only way this list stays true as the subtree grows.
 */
const fs = require('fs');
const path = require('path');

const {
  LAYOUT_AFFECTING_SETTINGS,
  LAYOUT_AFFECTING_VIEWER_SETTINGS,
  buildLayoutRevision,
} = require('../../../www/main/viewer/akhandpatt/layout-revision');

const SLIDE_DIR = path.join(__dirname, '..', '..', '..', 'www', 'main', 'viewer', 'Slide');
const VIEWER_DIR = path.join(__dirname, '..', '..', '..', 'www', 'main', 'viewer');
// The Slide subtree reads its type sizes through these, so the names they can
// land on are part of what the list has to cover.
const EXTRA_SOURCES = [
  path.join(VIEWER_DIR, 'hooks', 'bakePanktee.js'),
  path.join(VIEWER_DIR, 'hooks', 'useContentFontSizes.js'),
  path.join(VIEWER_DIR, 'font-sizes.js'),
];

/**
 * Settings the Slide subtree reads that cannot change a verse's height.
 *
 * Kept in the test rather than the module because nothing in the app needs to
 * know them -- their only purpose is to make the partition below total, so that
 * "not in `LAYOUT_AFFECTING_SETTINGS`" is a decision someone made rather than
 * something nobody got round to.
 */
const HEIGHT_NEUTRAL_SETTINGS = [
  'announcements',
  // Colour and decoration only.
  'theme',
  'themeBg',
  // Vishraams and Larivaar assist are rendered by adding a class to a word
  // (`bakePanktee`'s `getVishraamStyle`), never by inserting glyphs or spacing,
  // so they recolour a verse without resizing it. `larivaar` itself does change
  // the height -- it removes the spaces and so changes where lines wrap -- and
  // is classified as height-affecting.
  'vishraamType',
  'vishraamOption',
  'vishraamSource',
  'vishraams',
  'displayVishraams',
  'larivaarAssist',
  'larivaarAssistType',
  // Alignment moves a line across the page, not down it.
  'leftAlign',
  'centerAlign',
  'displayOptions',
  'autoslide',
  'slideTransitions',
  'akhandpatt',
  'autoplayToggle',
  'akhandpattScrollSpeed',
  'gurbaniFont',
  'baniLength',
  'mangalPosition',
  'liveFeed',
];

/**
 * Viewer settings the deck reads that cannot move a verse.
 *
 * The counterpart of `HEIGHT_NEUTRAL_SETTINGS` for the other store slice, and
 * empty today: everything `ShabadDeck` takes from `viewerSettings` currently
 * affects layout. It exists so that adding one is a decision rather than an
 * omission.
 */
const HEIGHT_NEUTRAL_VIEWER_SETTINGS = [];

const readSlideSubtree = () => {
  const files = fs
    .readdirSync(SLIDE_DIR)
    .filter((name) => /^Slide.*\.jsx?$/.test(name))
    .map((name) => path.join(SLIDE_DIR, name))
    .concat(EXTRA_SOURCES);

  return files.map((file) => ({ file, source: fs.readFileSync(file, 'utf8') }));
};

describe('buildLayoutRevision', () => {
  const base = Object.fromEntries(LAYOUT_AFFECTING_SETTINGS.map((key, i) => [key, i]));
  const viewer = Object.fromEntries(
    LAYOUT_AFFECTING_VIEWER_SETTINGS.map((key, i) => [key, 16 + i]),
  );

  it('is stable for unchanged settings', () => {
    expect(buildLayoutRevision(base, viewer)).toBe(buildLayoutRevision({ ...base }, { ...viewer }));
  });

  it.each(LAYOUT_AFFECTING_VIEWER_SETTINGS)('changes when %s changes', (key) => {
    const changed = { ...viewer, [key]: 40 };
    expect(buildLayoutRevision(base, changed)).not.toBe(buildLayoutRevision(base, viewer));
  });

  it.each(LAYOUT_AFFECTING_SETTINGS)('changes when %s changes', (key) => {
    const changed = { ...base, [key]: 'different' };
    expect(buildLayoutRevision(changed, viewer)).not.toBe(buildLayoutRevision(base, viewer));
  });

  it('is not confused by two settings swapping values', () => {
    // A naive `Object.values(...).sort().join()` would collide here.
    const swapped = { ...base, gurbaniFontSize: base.content1FontSize };
    const alsoSwapped = { ...base, content1FontSize: base.gurbaniFontSize };
    expect(buildLayoutRevision(swapped, viewer)).not.toBe(buildLayoutRevision(alsoSwapped, viewer));
  });

  it('is not confused by the two spacing axes swapping values', () => {
    // The axes do different jobs, so a deck laid out 28/26 is not the same deck
    // as one laid out 26/28 -- the token has to tell them apart.
    expect(buildLayoutRevision(base, { verseSpacing: 28, lineSpacing: 26 })).not.toBe(
      buildLayoutRevision(base, { verseSpacing: 26, lineSpacing: 28 }),
    );
  });

  describe('container padding', () => {
    // The only setting in either list that is an object rather than a number.
    // Joined directly it renders as `[object Object]` for every value it can
    // hold, so every padding would look identical to the anchor repair.
    const padded = (edges) => ({ ...viewer, containerPadding: { ...edges } });
    const DEFAULT_EDGES = { top: 20, right: 10, bottom: 20, left: 10 };

    it('reaches the token at all', () => {
      expect(buildLayoutRevision(base, padded(DEFAULT_EDGES))).not.toContain('[object Object]');
    });

    it('changes when a vertical edge moves, which translates every verse', () => {
      expect(buildLayoutRevision(base, padded({ ...DEFAULT_EDGES, top: 60 }))).not.toBe(
        buildLayoutRevision(base, padded(DEFAULT_EDGES)),
      );
    });

    it('changes when a horizontal edge moves, which rewraps every verse', () => {
      expect(buildLayoutRevision(base, padded({ ...DEFAULT_EDGES, left: 60 }))).not.toBe(
        buildLayoutRevision(base, padded(DEFAULT_EDGES)),
      );
    });

    it('is stable when the same edges arrive in a different key order', () => {
      expect(buildLayoutRevision(base, padded({ left: 10, bottom: 20, right: 10, top: 20 }))).toBe(
        buildLayoutRevision(base, padded(DEFAULT_EDGES)),
      );
    });
  });

  it('ignores settings that do not affect layout', () => {
    const themed = { ...base, theme: 'dark', vishraamType: 'colored-words' };
    expect(buildLayoutRevision(themed, viewer)).toBe(buildLayoutRevision(base, viewer));
  });
});

describe('LAYOUT_AFFECTING_VIEWER_SETTINGS', () => {
  // The control writes through `setVerseSpacing` / `setLineSpacing`, so the two
  // lists are really one contract split across a store boundary. If a third axis
  // is ever added to the control it has to reach the anchor repair too.
  it('covers every spacing axis the control offers', () => {
    const control = fs.readFileSync(path.join(VIEWER_DIR, 'Slide', 'SpacingTools.jsx'), 'utf8');
    const offered = new Set(
      (control.match(/stateName: '(\w+)'/g) || []).map((m) => m.split("'")[1]),
    );

    expect(offered.size).toBeGreaterThan(0);
    offered.forEach((name) => {
      expect(LAYOUT_AFFECTING_VIEWER_SETTINGS).toContain(name);
    });
  });

  /**
   * The spacing axes are not the only viewer settings that move the deck --
   * `containerPadding` is applied to the scrolled content itself, from
   * `ShabadDeck` rather than from the Slide subtree, which is why scanning the
   * subtree alone could never have caught it. So the deck's own viewer settings
   * are partitioned here too.
   */
  it('classifies every viewer setting the deck reads', () => {
    const deck = fs.readFileSync(path.join(VIEWER_DIR, 'ShabadDeck', 'ShabadDeck.jsx'), 'utf8');
    const destructured = deck.match(
      /const\s*\{([^}]*)\}\s*=\s*useStoreState\(\s*\(state\)\s*=>\s*state\.viewerSettings/,
    );

    expect(destructured).not.toBeNull();
    const read = destructured[1]
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean);

    expect(read.length).toBeGreaterThan(0);
    read.forEach((name) => {
      expect(
        LAYOUT_AFFECTING_VIEWER_SETTINGS.includes(name) ||
          HEIGHT_NEUTRAL_VIEWER_SETTINGS.includes(name),
      ).toBe(true);
    });
  });
});

describe('LAYOUT_AFFECTING_SETTINGS', () => {
  it('has no duplicates', () => {
    expect(new Set(LAYOUT_AFFECTING_SETTINGS).size).toBe(LAYOUT_AFFECTING_SETTINGS.length);
  });

  it('lists every font size the Slide subtree renders with', () => {
    // Font sizes are the clearest case: any `*FontSize` a Slide component reads
    // scales rendered text, so it must be able to trigger an anchor repair.
    const readSizes = new Set();
    readSlideSubtree().forEach(({ source }) => {
      const matches =
        source.match(/\b(?:akhandpatt)?(?:[Gg]urbani|[Cc]ontent\d+)FontSize\b/g) || [];
      matches.forEach((name) => readSizes.add(name));
    });

    expect(readSizes.size).toBeGreaterThan(0);
    readSizes.forEach((name) => {
      expect(LAYOUT_AFFECTING_SETTINGS).toContain(name);
    });
  });

  it('lists every content-visibility flag the Slide subtree renders with', () => {
    const readFlags = new Set();
    readSlideSubtree().forEach(({ source }) => {
      const matches = source.match(/\bcontent\d+Visibility\b/g) || [];
      matches.forEach((name) => readFlags.add(name));
    });

    expect(readFlags.size).toBeGreaterThan(0);
    readFlags.forEach((name) => {
      expect(LAYOUT_AFFECTING_SETTINGS).toContain(name);
    });
  });

  it('classifies every setting the Slide subtree reads exactly once', () => {
    // The two tests above pin the settings we already know matter. This one
    // catches the setting nobody thought about: anything the subtree reads off
    // `userSettings` has to be a deliberate member of one list or the other.
    const read = new Set();
    readSlideSubtree().forEach(({ source }) => {
      const matches = source.match(/\buserSettings\.(\w+)/g) || [];
      matches.forEach((match) => read.add(match.split('.')[1]));
    });

    expect(read.size).toBeGreaterThan(0);
    const unclassified = [...read].filter(
      (name) =>
        !LAYOUT_AFFECTING_SETTINGS.includes(name) && !HEIGHT_NEUTRAL_SETTINGS.includes(name),
    );
    expect(unclassified).toEqual([]);
  });

  it('does not classify any setting as both', () => {
    // Totality alone is not a partition. Without this, a key sitting in both
    // lists satisfies the test above while the two lists state opposite reasons
    // for it -- which is exactly how `content1`..`content3` came to be described
    // as height-affecting in the module and height-neutral here at the same time.
    const both = LAYOUT_AFFECTING_SETTINGS.filter((name) => HEIGHT_NEUTRAL_SETTINGS.includes(name));
    expect(both).toEqual([]);
  });
});
