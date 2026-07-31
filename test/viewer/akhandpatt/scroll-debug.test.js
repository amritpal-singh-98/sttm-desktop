/**
 * The trace buffer's docstring is the only index of what it can record, so it
 * has to stay true. It has drifted twice: first listing events that were never
 * emitted, then omitting `stepFailed` when the scroll loop learned to absorb a
 * throwing frame. Both times the docstring was the thing a reader would reach
 * for first when a reading misbehaved.
 *
 * This reads source text, which is usually the weaker way to test something.
 * Here it is the right way: the correspondence between a comment and a set of
 * call sites *is* a fact about the source, and there is no runtime behaviour
 * that could stand in for it.
 */
const fs = require('fs');
const path = require('path');

const SOURCE_ROOT = path.join(__dirname, '../../../www/main');
const DEBUG_MODULE = path.join(SOURCE_ROOT, 'viewer/akhandpatt/scroll-debug.js');

/** Event names listed in the docstring's grouped bullets. */
const documentedEvents = () => {
  const source = fs.readFileSync(DEBUG_MODULE, 'utf8');
  const bullets = source.match(/^\s*\*\s-\s.*$/gm) || [];
  const names = bullets.flatMap((line) =>
    [...line.matchAll(/`([a-zA-Z][a-zA-Z0-9]*)`/g)].map((m) => m[1]),
  );
  return new Set(names);
};

/** Event names actually passed to `traceScroll` anywhere in the renderer. */
const tracedEvents = () => {
  const found = new Set();
  const walk = (dir) => {
    fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.jsx?$/.test(entry.name)) {
        const source = fs.readFileSync(full, 'utf8');
        [...source.matchAll(/traceScroll\('([a-zA-Z0-9]+)'/g)].forEach((m) => found.add(m[1]));
      }
    });
  };
  walk(SOURCE_ROOT);
  return found;
};

describe('scroll trace docstring', () => {
  it('finds the events it is meant to be comparing', () => {
    // Without this, a regex that matched nothing would make both checks below
    // pass by comparing two empty sets.
    expect(documentedEvents().size).toBeGreaterThan(5);
    expect(tracedEvents().size).toBeGreaterThan(5);
  });

  it('documents every event the deck can record', () => {
    const documented = documentedEvents();
    const undocumented = [...tracedEvents()].filter((name) => !documented.has(name));

    expect(undocumented).toEqual([]);
  });

  it('records every event it documents', () => {
    const traced = tracedEvents();
    const phantom = [...documentedEvents()].filter((name) => !traced.has(name));

    expect(phantom).toEqual([]);
  });
});
