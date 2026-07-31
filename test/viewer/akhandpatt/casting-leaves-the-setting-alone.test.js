const fs = require('fs');
const path = require('path');

const controller = fs.readFileSync(path.join(__dirname, '../../../www/main/controller.js'), 'utf8');

/*
 * `user-settings.json` notes that the Akhand Paatth view is unavailable while
 * casting, and upstream tried to enforce that by writing a settings path nothing
 * has read since the store was introduced -- so the enforcement never once ran.
 *
 * Reinstating it would be worse than leaving it out. `akhandpatt` is persisted,
 * so a cast session would mutate a saved preference and have to hand it back
 * afterwards, and `cast-session-stopped` does not fire when the app quits:
 * quitting mid-cast would strand the operator's reading mode off across restarts.
 *
 * Suppressing the *view* without touching the *setting* is the correct shape (see
 * the `akhandpattView` derivation in `ShabadDeck`), and belongs in a change that
 * can actually exercise a Chromecast. This guards the absence in the meantime,
 * because the note in `user-settings.json` reads like an invitation to add it.
 */
describe('casting leaves the Akhand Paatth setting alone', () => {
  it('never writes the persisted setting from a cast session', () => {
    expect(controller).not.toMatch(/setAkhandpatt|akhandpattBeforeCast/);
  });

  it('does not resurrect the settings path that never backed the setting', () => {
    expect(controller).not.toMatch(/display-options\.akhandpa+tt/);
  });
});
