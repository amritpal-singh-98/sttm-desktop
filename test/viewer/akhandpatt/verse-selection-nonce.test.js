/**
 * Guards "click a line and the deck goes there" -- including when that line is
 * already the active one.
 *
 * Akhand Paatth scrolls away from the active verse without reselecting it, so
 * the line the reader wants to return to is very often the one still marked
 * active. Keying the seek on `activeVerseId` alone therefore makes the most
 * natural recovery gesture -- click the line in the navigator -- do nothing at
 * all. `verseSelectionNonce` exists purely to distinguish "asked again" from
 * "nothing happened".
 *
 * That intent is invisible at each individual site: a passing dependency in an
 * array, one setter call among several, one more prop. Any of them could be
 * tidied away by someone who has not seen the symptom, and nothing would fail
 * loudly. So the chain is asserted end to end here.
 *
 * This suite reads source text, and is the weaker half of a pair. It catches a
 * link in the chain going missing, and says which link, which is what makes it
 * worth keeping. It cannot see whether the code it finds actually runs.
 * `selection-intent.test.js` covers that by driving the real hook and reading
 * the outcome.
 *
 * Measured rather than assumed. Deleting the `forgetReadingPosition()` call
 * below fails both suites; leaving the call in place but making it unreachable
 * fails only the behavioural one.
 */
const fs = require('fs');
const path = require('path');

const WWW = path.join(__dirname, '..', '..', '..', 'www');

const read = (...segments) => fs.readFileSync(path.join(WWW, ...segments), 'utf8');

const navigatorSettings = JSON.parse(read('configs', 'navigator-settings.json'));
const shabadText = read('main', 'navigator', 'shabad', 'ShabadText.jsx');
const shabadDeck = read('main', 'viewer', 'ShabadDeck', 'ShabadDeck.jsx');
const scrollHook = read('main', 'viewer', 'akhandpatt', 'useAkhandpattScroll.js');

describe('verse selection nonce', () => {
  it('is declared in the navigator schema, which is what syncs it to the viewer', () => {
    // The store builds its state and its cross-window setters from this file, so
    // a field missing here silently never reaches the presenter window.
    expect(navigatorSettings).toHaveProperty('verseSelectionNonce');
    expect(typeof navigatorSettings.verseSelectionNonce).toBe('number');
  });

  it('is advanced by every deliberate verse selection', () => {
    // `updateTraversedVerse` is the single funnel for navigator clicks, keyboard
    // line navigation and the mobile controller.
    const funnel = shabadText.slice(shabadText.indexOf('const updateTraversedVerse'));
    expect(funnel).toMatch(/setVerseSelectionNonce\(verseSelectionNonce \+ 1\)/);
  });

  it('reaches the scroll hook', () => {
    expect(shabadDeck).toMatch(/useAkhandpattScroll\({[\s\S]*?verseSelectionNonce,[\s\S]*?}\)/);
    expect(scrollHook).toMatch(
      /export const useAkhandpattScroll = \({[\s\S]*?verseSelectionNonce,/,
    );
  });

  it('re-triggers the seek effect', () => {
    // Find the effect that seeks to the active verse and check what re-runs it.
    const dependencyArrays = scrollHook.match(/}, \[[^\]]*activeVerseId[^\]]*\]\);/g) || [];
    const seekDependencies = dependencyArrays.filter((deps) =>
      deps.includes('verseSelectionNonce'),
    );

    expect(dependencyArrays.length).toBeGreaterThan(0);
    expect(seekDependencies).toHaveLength(1);
  });

  it('wins over the position the reading had drifted to', () => {
    // When the chosen line has been pruned off the top, the deck is rebuilt from
    // the same seed -- which is indistinguishable, at the seed effect, from the
    // deck remounting after a fault. A remount is meant to restore where the
    // reading had got to, so unless that memory is dropped first the restore
    // wins and the selection is discarded: the deck lands back where it already
    // was, which reads as jumping to the previous Shabad instead of the line
    // that was clicked.
    //
    // Four calls to `forgetReadingPosition()` sit at this indentation in the
    // hook, so the branch is located from its trace call rather than by
    // searching for the call itself.
    const fromTrace = scrollHook.slice(scrollHook.indexOf("traceScroll('reseedForPrunedVerse'"));
    const reseedBranch = fromTrace.slice(0, fromTrace.indexOf('setSeedNonce'));

    expect(reseedBranch).toMatch(/forgetReadingPosition\(\)/);
  });
});
