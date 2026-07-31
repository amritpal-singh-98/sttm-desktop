/**
 * Guards the three-link chain that carries a verse selection from the navigator
 * to the deck: a field in a config, one setter call, one prop. A test that drives
 * the hook supplies those props itself, so none of the links are visible to it.
 *
 * What the nonce does once it arrives is covered by `selection-intent.test.js`.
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
