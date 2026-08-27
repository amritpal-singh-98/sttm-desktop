/**
 * @jest-environment jsdom
 */

/**
 * The pane passes on the line it moved to.
 *
 * `scrollToVerse` takes the position as well as the verse id, and needs it
 * wherever a verse repeats. Its own tests cannot see whether the pane actually
 * hands it over, which is where an earlier version of this fix stopped short:
 * the module was right and every call site still searched.
 *
 * Every call passes it, so the rule needs no exceptions. An earlier version of
 * this suite exempted calls whose first argument was not `something.verseId`,
 * which let destructuring or an inlined getter reintroduce the fault and stay
 * green.
 */

const fs = require('fs');
const path = require('path');

const SOURCE = path.join(
  __dirname,
  '..',
  '..',
  'www',
  'main',
  'navigator',
  'shabad',
  'ShabadText.jsx',
);

const callsToScrollToVerse = () => {
  const source = fs.readFileSync(SOURCE, 'utf8');
  const calls = [];
  const opener = /scrollToVerse\(/g;
  let match = opener.exec(source);
  while (match) {
    let depth = 1;
    let i = match.index + match[0].length;
    while (i < source.length && depth > 0) {
      if (source[i] === '(') depth += 1;
      if (source[i] === ')') depth -= 1;
      i += 1;
    }
    calls.push(source.slice(match.index, i).replace(/\s+/g, ' '));
    match = opener.exec(source);
  }
  return calls;
};

// Splits on the commas between arguments, ignoring those inside nested calls.
const argumentsOf = (call) => {
  const inner = call.slice(call.indexOf('(') + 1, call.lastIndexOf(')'));
  const args = [];
  let depth = 0;
  let current = '';
  Array.from(inner).forEach((character) => {
    if ('([{'.includes(character)) depth += 1;
    if (')]}'.includes(character)) depth -= 1;
    if (character === ',' && depth === 0) {
      args.push(current.trim());
      current = '';
      return;
    }
    current += character;
  });
  if (current.trim()) args.push(current.trim());
  return args;
};

describe('every call the pane makes to scrollToVerse', () => {
  const calls = callsToScrollToVerse();

  it('is found by this scan', () => {
    // Without this the rule below passes on an empty list, which is how a
    // rename or a move would slip through looking tested.
    expect(calls.length).toBeGreaterThanOrEqual(5);
  });

  it.each(calls)('says which line, not just which verse: %s', (call) => {
    expect(argumentsOf(call)).toHaveLength(4);
  });
});
