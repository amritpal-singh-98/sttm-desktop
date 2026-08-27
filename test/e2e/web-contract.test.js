/**
 * The model of the phone, against the source it was taken from.
 *
 * `test/e2e/phone.js` reproduces the decisions `sttm-web` makes, and a
 * transcription can drift from its source without anyone noticing. This does
 * not re-implement those decisions; it checks that the conditions the model was
 * built from are still the ones in the web app's own files, so a rewrite
 * upstream surfaces here rather than at a Gurdwara.
 *
 * The web app is not a dependency of this repo, so this is skipped unless a
 * clone is present. `files/probe/web-controller-parity.js` goes further and
 * runs both past a real browser; it is a tool rather than a test because
 * Playwright cannot be loaded inside Jest's module sandbox.
 */

const fs = require('fs');
const path = require('path');

const CONTROLLER = path.join(process.env.TEMP || '/tmp', 'sttm-web/src/js/pages/WebController');
const hasWebSource = fs.existsSync(path.join(CONTROLLER, 'index.js'));
const describeWithWebSource = hasWebSource ? describe : describe.skip;

const read = (file) => fs.readFileSync(path.join(CONTROLLER, file), 'utf8');

describeWithWebSource('the contract the phone still keeps', () => {
  it('replaces what it is showing when verseChange is absent or false', () => {
    // Sending this for a verse move is what unmounted the list of lines.
    expect(read('index.js')).toContain(
      "} else if (!data.verseChange && data['host'] !== 'sttm-web') {",
    );
    expect(read('index.js')).toContain('this.setState({ searchData: data, shabadData: null })');
  });

  it('moves its highlight only when verseChange is true', () => {
    expect(read('Pankti.js')).toContain("data['verseChange'] &&");
  });

  it('still vetoes a move that carries homeId', () => {
    // The discriminator that predates `verseChange`, kept beside it.
    expect(read('Pankti.js')).toContain(
      '!data.homeId && this.setState({ highlightId: data.highlight',
    );
  });

  it('shows or hides its controls on the success field alone', () => {
    expect(read('index.js')).toContain("data['type'] === 'response-control'");
    expect(read('index.js')).toContain("data['success'] ?");
  });

  it('reads a Bani line list built with whatever baniLength arrived', () => {
    expect(read('index.js')).toContain("handleBani = (baniID, highlight, baniLength = 'extralong'");
  });

  it('sends no line number when a Shabad is chosen from its search results', () => {
    // Which is why the desktop cannot depend on one.
    const search = read('search.js');
    const emit = search.slice(search.indexOf('onShabadClick'), search.indexOf('componentDidMount'));
    expect(emit).toContain("type: 'shabad'");
    expect(emit).not.toContain('lineCount');
  });
});
