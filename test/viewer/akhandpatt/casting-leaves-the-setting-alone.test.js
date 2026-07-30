const fs = require('fs');
const path = require('path');

const CONTROLLER_PATH = path.join(__dirname, '../../../www/main/controller.js');
const controller = fs.readFileSync(CONTROLLER_PATH, 'utf8');

/** Extract an IPC handler's body by brace matching from its registration. */
const handlerBody = (source, channel) => {
  const start = source.indexOf(`ipc.on('${channel}'`);
  if (start === -1) {
    throw new Error(`no handler registered for ${channel}`);
  }
  let depth = 0;
  for (let i = source.indexOf('{', start); i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        return source.slice(source.indexOf('{', start) + 1, i);
      }
    }
  }
  throw new Error(`unbalanced braces in the ${channel} handler`);
};

// `user-settings.json` notes that the Akhand Paatth view is unavailable while
// casting, and upstream tried to enforce that by writing
// `slide-layout.display-options.akhandpaatt`. Nothing has read that path since
// the store was introduced, so the enforcement has never once run: the note is a
// caveat to the operator, not a promise that the app will flip the switch.
//
// That distinction is load-bearing. `akhandpatt` is *persisted*, so enforcing it
// here means a cast session mutates a saved preference and must hand it back
// afterwards -- and `cast-session-stopped` does not fire when the app quits, so
// quitting mid-cast would strand the operator's reading mode off across
// restarts. Casting is also unreachable from the test suite and from CI.
//
// A dormant path that silently disables a persisted setting is worse than no
// path at all, so there is deliberately no enforcement. Implementing it properly
// means suppressing the *view* without touching the *setting* (the
// `akhandpattView` derivation in `ShabadDeck`), and belongs in a change that can
// actually exercise a Chromecast.
describe('casting leaves the Akhand Paatth setting alone', () => {
  it('does not write the setting when a cast session starts', () => {
    expect(handlerBody(controller, 'cast-session-active')).not.toMatch(/setAkhandpatt/);
  });

  it('does not write the setting when a cast session stops', () => {
    expect(handlerBody(controller, 'cast-session-stopped')).not.toMatch(/setAkhandpatt/);
  });

  it('has no akhandpatt machinery anywhere in the controller', () => {
    // Catches a helper or a remembered value being reintroduced outside the two
    // handlers, which is how the original enforcement was structured.
    expect(controller).not.toMatch(/setAkhandpatt|akhandpattBeforeCast/);
  });

  it('does not resurrect the settings path that never backed the setting', () => {
    expect(controller).not.toMatch(/display-options\.akhandpa+tt/);
  });
});
