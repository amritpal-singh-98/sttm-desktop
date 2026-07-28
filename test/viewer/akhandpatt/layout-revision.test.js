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
  buildLayoutRevision,
} = require('../../../www/main/viewer/akhandpatt/layout-revision');

const SLIDE_DIR = path.join(__dirname, '..', '..', '..', 'www', 'main', 'viewer', 'Slide');
const BAKE_PANKTEE = path.join(
  __dirname,
  '..',
  '..',
  '..',
  'www',
  'main',
  'viewer',
  'hooks',
  'bakePanktee.js',
);

const readSlideSubtree = () => {
  const files = fs
    .readdirSync(SLIDE_DIR)
    .filter((name) => /^Slide.*\.jsx?$/.test(name))
    .map((name) => path.join(SLIDE_DIR, name))
    .concat(BAKE_PANKTEE);

  return files.map((file) => ({ file, source: fs.readFileSync(file, 'utf8') }));
};

describe('buildLayoutRevision', () => {
  const base = Object.fromEntries(LAYOUT_AFFECTING_SETTINGS.map((key, i) => [key, i]));

  it('is stable for unchanged settings', () => {
    expect(buildLayoutRevision(base, 16)).toBe(buildLayoutRevision({ ...base }, 16));
  });

  it('changes when the line spacing changes', () => {
    expect(buildLayoutRevision(base, 16)).not.toBe(buildLayoutRevision(base, 20));
  });

  it.each(LAYOUT_AFFECTING_SETTINGS)('changes when %s changes', (key) => {
    const changed = { ...base, [key]: 'different' };
    expect(buildLayoutRevision(changed, 16)).not.toBe(buildLayoutRevision(base, 16));
  });

  it('is not confused by two settings swapping values', () => {
    // A naive `Object.values(...).sort().join()` would collide here.
    const swapped = { ...base, gurbaniFontSize: base.content1FontSize };
    const alsoSwapped = { ...base, content1FontSize: base.gurbaniFontSize };
    expect(buildLayoutRevision(swapped, 16)).not.toBe(buildLayoutRevision(alsoSwapped, 16));
  });

  it('ignores settings that do not affect layout', () => {
    const themed = { ...base, theme: 'dark', vishraamType: 'colored-words' };
    expect(buildLayoutRevision(themed, 16)).toBe(buildLayoutRevision(base, 16));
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
      const matches = source.match(/\b(?:gurbani|content[123])FontSize\b/g) || [];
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
