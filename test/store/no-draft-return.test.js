/**
 * Guards the whole store layer against a defect that has already broken this app
 * twice: an easy-peasy `action()` that RETURNS its Immer draft.
 *
 * easy-peasy's `simpleProduce` (see easy-peasy/dist/index.cjs.js) does, for any
 * action nested under a slice key:
 *
 *     const parent  = get(parentPath, state);   // the PREVIOUS committed state
 *     const current = get(path, draft);
 *     const result  = fn(current);
 *     if (result) parent[last] = result;        // stores a live draft on it
 *     return finishDraft(draft);                // ...which is then revoked
 *
 * So returning the draft plants a revoked proxy in the committed state tree. The
 * next dispatch throws `Cannot perform 'get' on a proxy that has been revoked`
 * and every store-driven control in the app goes inert -- while non-React
 * handlers (the viewer's native wheel listener) keep working, which makes the
 * failure look like a rendering bug rather than a state bug.
 *
 * The fix is always the same: mutate the draft, return nothing. This test exists
 * because the failure mode is delayed, silent, and hard to attribute back to the
 * line that caused it.
 */
const fs = require('fs');
const path = require('path');

const MAIN_DIR = path.join(__dirname, '..', '..', 'www', 'main');

const listJsFiles = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listJsFiles(full);
    return /\.jsx?$/.test(entry.name) ? [full] : [];
  });

/**
 * Finds `action(...)` calls and returns the source of each callback body, by
 * matching braces rather than using a regex -- action bodies routinely contain
 * nested objects, template literals and further parentheses.
 */
const extractActionBodies = (source) => {
  const bodies = [];
  const opener = /\baction\(\s*(?:function\s*)?\(/g;
  let match = opener.exec(source);

  while (match !== null) {
    const bodyStart = source.indexOf('{', match.index);
    if (bodyStart !== -1) {
      let depth = 0;
      let end = -1;
      for (let i = bodyStart; i < source.length; i += 1) {
        if (source[i] === '{') depth += 1;
        if (source[i] === '}') {
          depth -= 1;
          if (depth === 0) {
            end = i;
            break;
          }
        }
      }
      if (end !== -1) {
        bodies.push({ index: match.index, body: source.slice(bodyStart + 1, end) });
      }
    }
    match = opener.exec(source);
  }

  return bodies;
};

const lineOf = (source, index) => source.slice(0, index).split('\n').length;

/**
 * Comments routinely *describe* this rule (including in the files being checked),
 * so they must be removed before scanning for a real `return`.
 */
const stripComments = (source) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\w])\/\/.*$/gm, '$1');

describe('easy-peasy actions must not return their draft', () => {
  const storeFiles = listJsFiles(MAIN_DIR).filter((file) => {
    const source = fs.readFileSync(file, 'utf8');
    return source.includes('easy-peasy') && source.includes('action(');
  });

  it('finds the store files to check', () => {
    expect(storeFiles.length).toBeGreaterThan(0);
  });

  it.each(storeFiles.map((file) => [path.relative(MAIN_DIR, file), file]))(
    '%s returns nothing from every action',
    (_relative, file) => {
      const source = fs.readFileSync(file, 'utf8');

      const offenders = extractActionBodies(source)
        .map(({ index, body }) => ({ index, body: stripComments(body) }))
        // A bare `return;` is fine; only a returned *value* triggers the defect.
        .filter(({ body }) => /\breturn\s+[^;\s]/.test(body))
        .map(({ index, body }) => {
          const returned = /\breturn\s+([^;\n]+)/.exec(body);
          return `line ${lineOf(source, index)}: return ${returned[1].trim()}`;
        });

      expect(offenders).toEqual([]);
    },
  );
});
