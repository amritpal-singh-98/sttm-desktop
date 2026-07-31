const fs = require('fs');
const path = require('path');

/**
 * The viewer settings replay.
 *
 * `viewerSettings` reaches a deck as a stream of individual changes, so a deck
 * created after an adjustment would render at the built-in defaults unless the
 * slice is replayed to it on arrival. That replay is an explicit list, and an
 * explicit list drifts: adding a layout setting without adding it here is
 * silent, and only shows up as the operator's pane and the sangat's screen
 * disagreeing. This asserts the two stay in step.
 *
 * Read from source rather than imported because `GlobalState` pulls in Electron.
 */

const MAIN_DIR = path.join(__dirname, '..', '..', 'www', 'main');

const globalState = fs.readFileSync(
  path.join(MAIN_DIR, 'common', 'store', 'GlobalState.js'),
  'utf8',
);

/**
 * Value keys of the `viewerSettings` slice, taken from its declaration in the
 * store. Actions are declared in the same object literal, so they are filtered
 * out by name.
 */
const declaredSettings = () => {
  const slice = globalState.match(/viewerSettings: \{([\s\S]*?)\n {2}\},\n/);
  expect(slice).not.toBeNull();
  return (slice[1].match(/^ {4}(\w+):/gm) || [])
    .map((line) => line.trim().replace(':', ''))
    .filter((name) => !/^set[A-Z]/.test(name));
};

const syncBody = () => {
  const body = globalState.match(/export const syncViewerSettings = \(\) => \{([\s\S]*?)\n\};/);
  expect(body).not.toBeNull();
  return body[1];
};

// Panel open/closed state belongs to whichever deck draws the controls. Pushing
// it would open the operator's tool panels on the sangat's screen.
//
// Both spellings: the deck's own store calls these `quickToolsOpen` /
// `paddingToolsOpen`, and those are the ones actually read. The unsuffixed pair
// declared here has no actions and no consumers.
const PANEL_STATE = ['quickTools', 'paddingTools', 'quickToolsOpen', 'paddingToolsOpen'];

describe('syncViewerSettings', () => {
  it('replays every layout setting the store declares', () => {
    const layoutSettings = declaredSettings().filter((name) => !PANEL_STATE.includes(name));
    const body = syncBody();

    expect(layoutSettings.length).toBeGreaterThan(0);
    layoutSettings.forEach((name) => {
      expect(body).toContain(name);
    });
  });

  it('replays no panel state', () => {
    const body = syncBody();
    PANEL_STATE.forEach((name) => {
      expect(body).not.toContain(name);
    });
  });

  it('is invoked wherever a deck becomes ready', () => {
    // Two decks, created at different moments by different processes: the
    // preview `<webview>` when the navigator mounts, and the presentation
    // window when the operator opens it. Both need the replay.
    const viewerContent = fs.readFileSync(
      path.join(MAIN_DIR, 'navigator', 'viewer', 'ViewerContent.jsx'),
      'utf8',
    );
    const navigatorIndex = fs.readFileSync(path.join(MAIN_DIR, 'index.js'), 'utf8');

    expect(viewerContent).toContain('syncViewerSettings()');
    expect(navigatorIndex).toContain('syncViewerSettings()');

    // The presentation window is opened by the main process, which cannot read
    // the settings, so it asks the main window over this channel.
    const appEntry = fs.readFileSync(path.join(MAIN_DIR, '..', '..', 'app.js'), 'utf8');
    expect(appEntry).toContain("send('viewer-window-ready')");
    expect(navigatorIndex).toContain("on('viewer-window-ready'");
  });
});
