/**
 * Guards the wiring that carries a verse selection from the navigator to the
 * deck -- the links no behavioural test can see, because a test that drives the
 * hook supplies the props itself.
 *
 * Akhand Paatth scrolls away from the active verse without reselecting it, so the
 * line the reader wants to return to is very often the one still marked active.
 * Keying the seek on `activeVerseId` alone therefore makes the most natural
 * recovery gesture -- click the line in the navigator -- do nothing at all.
 * `verseSelectionNonce` exists purely to distinguish "asked again" from "nothing
 * happened", and each link in its chain looks like tidy-uppable noise in
 * isolation: a field in a config, one setter call among several, one more prop.
 *
 * What the nonce *does* once it arrives is covered by `selection-intent.test.js`,
 * which drives the real hook. The division was measured: removing the nonce from
 * the seek effect's dependencies, and deleting the `forgetReadingPosition()` call
 * it guards, are both caught there, so neither is asserted here.
 */
const fs = require('fs');
const path = require('path');

const WWW = path.join(__dirname, '..', '..', '..', 'www');
const read = (...segments) => fs.readFileSync(path.join(WWW, ...segments), 'utf8');

const navigatorSettings = JSON.parse(read('configs', 'navigator-settings.json'));
const shabadText = read('main', 'navigator', 'shabad', 'ShabadText.jsx');
const shabadDeck = read('main', 'viewer', 'ShabadDeck', 'ShabadDeck.jsx');

describe('verse selection nonce', () => {
  it('is declared in the navigator schema, which is what syncs it to the viewer', () => {
    // The store builds its state and its cross-window setters from this file, so
    // a field missing here silently never reaches the presenter window.
    expect(navigatorSettings).toHaveProperty('verseSelectionNonce');
    expect(typeof navigatorSettings.verseSelectionNonce).toBe('number');
  });

  it('is advanced when the navigator moves the reader to a line', () => {
    expect(shabadText).toMatch(/setVerseSelectionNonce\(verseSelectionNonce \+ 1\)/);
  });

  it('is handed to the scroll hook', () => {
    expect(shabadDeck).toMatch(/useAkhandpattScroll\({[\s\S]*?verseSelectionNonce,[\s\S]*?}\)/);
  });
});
