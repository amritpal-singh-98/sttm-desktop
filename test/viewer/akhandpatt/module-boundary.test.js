/**
 * Keeps the `akhandpatt/` folder a folder rather than a dumping ground.
 *
 * Its README tells a reader that everything inside is reached from two places,
 * `ShabadDeck` and `AutoPlayIcon`, and names the modules each reaches for. That
 * claim is what makes the folder safe to reason about in isolation -- and it is
 * exactly the kind of claim that rots the first time somebody reaches in for a
 * constant. So it is checked.
 *
 * A failure here is not necessarily a bug. It is a prompt: either the import
 * belongs somewhere shared (as `font-sizes.js` did, which is why it now sits in
 * `viewer/`), or it is a deliberate new entry point and belongs in the list
 * below and in the README.
 */
const fs = require('fs');
const path = require('path');

const MAIN_DIR = path.join(__dirname, '..', '..', '..', 'www', 'main');
const AKHANDPATT_DIR = path.join(MAIN_DIR, 'viewer', 'akhandpatt');

/** The documented entry points, as `importer -> module` pairs. */
const PUBLIC_ENTRY_POINTS = new Set([
  // The deck drives the scroll and is told when a reflow moved the reader's line.
  'viewer/ShabadDeck/ShabadDeck.jsx -> useAkhandpattScroll',
  'viewer/ShabadDeck/ShabadDeck.jsx -> layout-revision',
  // The scroll control shares the speed range so its slider and the scroll loop
  // cannot disagree about the bounds.
  'viewer/Slide/AutoPlayIcon.jsx -> scroll-config',
]);

const sourceFiles = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.jsx?$/.test(entry.name) ? [full] : [];
  });

describe('the akhandpatt module boundary', () => {
  it('is only entered through its documented modules', () => {
    const found = sourceFiles(MAIN_DIR)
      .filter((file) => !file.startsWith(AKHANDPATT_DIR))
      .flatMap((file) => {
        const importer = path.relative(MAIN_DIR, file).split(path.sep).join('/');
        const source = fs.readFileSync(file, 'utf8');
        const imports = source.match(/from '[^']*akhandpatt\/([\w-]+)'/g) || [];
        return imports.map((line) => `${importer} -> ${line.match(/akhandpatt\/([\w-]+)'/)[1]}`);
      });

    expect(found.length).toBeGreaterThan(0);
    expect(found.filter((entry) => !PUBLIC_ENTRY_POINTS.has(entry))).toEqual([]);
  });
});
