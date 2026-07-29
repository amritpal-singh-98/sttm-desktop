/**
 * Keeps `LAYOUT_AFFECTING_SETTINGS` honest.
 *
 * The Akhand Paatth deck holds the reader's place across a reflow by being told
 * that one happened. If a setting that changes a verse's height is missing from
 * that list, nothing breaks loudly -- the deck slides the reader's place
 * away when they adjust it, a defect that is easy to miss. So the list is
 * checked here against the settings the Slide subtree actually reads.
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
  path.join(VIEWER_DIR, 'akhandpatt', 'font-sizes.js'),
];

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
    const control = fs.readFileSync(path.join(VIEWER_DIR, 'Slide', 'LineSpacingTools.jsx'), 'utf8');
    const offered = new Set(
      (control.match(/stateName: '(\w+)'/g) || []).map((m) => m.split("'")[1]),
    );

    expect(offered.size).toBeGreaterThan(0);
    offered.forEach((name) => {
      expect(LAYOUT_AFFECTING_VIEWER_SETTINGS).toContain(name);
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
        source.match(/\b(?:akhandpatt)?(?:[Gg]urbani|[Cc]ontent[123])FontSize\b/g) || [];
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
      const matches = source.match(/\bcontent[123]Visibility\b/g) || [];
      matches.forEach((name) => readFlags.add(name));
    });

    expect(readFlags.size).toBeGreaterThan(0);
    readFlags.forEach((name) => {
      expect(LAYOUT_AFFECTING_SETTINGS).toContain(name);
    });
  });
});
