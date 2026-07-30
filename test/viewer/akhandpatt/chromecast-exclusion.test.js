const fs = require('fs');
const path = require('path');

const { settings } = require('../../../www/configs/user-settings.json');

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

// Casting sends the receiver a snapshot of the viewer's markup, re-taken per
// slide change. A continuously scrolling deck has no slide changes, so it would
// arrive as one frozen page of Gurbani and stay there for the whole session.
// The two modes are therefore mutually exclusive, and the settings UI says so.
//
// The promise and its enforcement live in different files and neither language
// checks the other, which is how the original enforcement came to be silently
// inert for six years: it wrote to a settings path that stopped backing the
// setting when the store was introduced, and nobody noticed because nothing
// fails when a write goes nowhere.
describe('Akhand Paatth and Chromecast are mutually exclusive', () => {
  it('advertises the exclusion against the setting', () => {
    expect(settings.akhandpatt.notes).toBe('CHROMECAST_UNAVAILABLE');
  });

  it('turns the setting off when a cast session starts', () => {
    const body = handlerBody(controller, 'cast-session-active');
    expect(body).toMatch(/actionName:\s*'setAkhandpatt'/);
    expect(body).toMatch(/payload:\s*false/);
  });
});
