/**
 * Who is allowed to drive the desktop.
 *
 * The listener used to hand `handleRequestControl` the PIN itself where the
 * function expected the result of checking it. Every PIN is a non-zero number,
 * so every attempt looked correct: a phone with the wrong PIN was told it had
 * succeeded, and the number it was told was the real PIN.
 */

jest.mock('@electron/remote', () => ({
  getGlobal: () => ({ trackEvent: () => {} }),
  require: () => ({ i18n: { t: (key) => key } }),
}));

jest.mock('../../www/main/quick-tools-utils', () => ({ changeFontSize: jest.fn() }));

const broadcast = require('../../www/main/common/sync/broadcast');
const protocol = require('../../www/main/common/sync/protocol');
const handleSocketData =
  require('../../www/main/addons/bani-controller/handle-socket-data').default;

const PIN = 4821;

let sent;
let changeActiveShabad;

/**
 * Hand the handler a message.
 *
 * @param {Object} socketData The message
 * @param {Object} [navigatorState] Overrides for what the desktop is showing
 */
const handleMessage = (socketData, navigatorState = {}) => {
  handleSocketData({
    socketData,
    adminPin: PIN,
    navigator: {
      activeShabadId: 100,
      activeVerseId: 11,
      ceremonyId: null,
      sundarGutkaBaniId: null,
      isSundarGutkaBani: false,
      isCeremonyBani: false,
      isMiscSlide: false,
      miscSlideText: '',
      isMiscSlideGurmukhi: false,
      savedCrossPlatformId: null,
      ...navigatorState,
    },
    actions: {
      setIsCeremonyBani: jest.fn(),
      setIsSundarGutkaBani: jest.fn(),
      setSundarGutkaBaniId: jest.fn(),
      setCeremonyId: jest.fn(),
      setIsMiscSlide: jest.fn(),
      setMiscSlideText: jest.fn(),
      setIsMiscSlideGurmukhi: jest.fn(),
      setSavedCrossPlatformId: jest.fn(),
    },
    settings: { fontSizes: { gurbani: 40 }, baniLength: 'medium' },
    changeActiveShabad,
    updatePane: jest.fn(),
  });
};

const replies = () => sent.filter((message) => message.type === protocol.RESPONSE_CONTROL);

beforeEach(() => {
  sent = [];
  changeActiveShabad = jest.fn();
  broadcast.reset();
  global.window = {
    socket: { emit: (event, payload) => sent.push(payload) },
  };
  global.document = { body: { classList: { toggle: jest.fn() } } };
});

describe('a phone with the wrong PIN', () => {
  const wrongPin = { host: 'sttm-web', type: protocol.SHABAD, pin: 1111, shabadId: 7, verseId: 8 };

  it('is not obeyed', () => {
    handleMessage(wrongPin);
    expect(changeActiveShabad).not.toHaveBeenCalled();
  });

  it('is told plainly that it failed', () => {
    handleMessage(wrongPin);
    expect(replies()).toHaveLength(1);
    expect(replies()[0].success).toBe(false);
  });

  it('is not told the PIN', () => {
    handleMessage(wrongPin);
    expect(JSON.stringify(sent)).not.toContain(String(PIN));
  });

  it('is not sent what the desktop is showing', () => {
    handleMessage(wrongPin);
    expect(sent.filter((m) => m.type === protocol.SHABAD)).toHaveLength(0);
  });
});

describe('a phone with the right PIN', () => {
  it('is obeyed', () => {
    handleMessage({ host: 'sttm-web', type: protocol.SHABAD, pin: PIN, shabadId: 7, verseId: 8 });
    expect(changeActiveShabad).toHaveBeenCalledWith(7, 8);
  });

  it('is let in, and sent what is showing so it opens in step', () => {
    handleMessage({ host: 'sttm-web', type: protocol.REQUEST_CONTROL, pin: PIN });

    expect(replies()[0].success).toBe(true);
    const opened = sent.find((m) => m.type === protocol.SHABAD);
    expect(opened.id).toBe(100);
    expect(opened.verseChange).toBe(false);
  });

  it('is accepted whether the PIN arrives as a number or as text', () => {
    handleMessage({ host: 'sttm-web', type: protocol.REQUEST_CONTROL, pin: String(PIN) });
    expect(replies()[0].success).toBe(true);
  });
});

describe('a message this desktop sent', () => {
  it('is ignored, because the relay echoes it back', () => {
    handleMessage({
      host: 'sttm-desktop',
      type: protocol.SHABAD,
      pin: PIN,
      shabadId: 7,
      verseId: 8,
    });
    expect(changeActiveShabad).not.toHaveBeenCalled();
    expect(sent).toHaveLength(0);
  });
});

describe('a message of a type this desktop does not know', () => {
  it('is dropped rather than throwing', () => {
    expect(() =>
      handleMessage({ host: 'sttm-web', type: 'something-new', pin: PIN }),
    ).not.toThrow();
  });

  it('is dropped rather than throwing when there is no message at all', () => {
    expect(() => handleMessage(null)).not.toThrow();
  });
});

describe('a message the desktop raised for itself over IPC', () => {
  // `app.js` forwards its local HTTP endpoint and its own IPC channel onto this
  // handler. Neither carries a PIN.
  const local = { host: 'local-ipc', type: protocol.SHABAD, shabadId: 7, verseId: 8 };

  it('is acted on, because it did not come over the relay', () => {
    handleMessage(local);
    expect(changeActiveShabad).toHaveBeenCalledWith(7, 8);
  });

  it('does not answer with a refusal that would bounce every phone', () => {
    // A refusal reaches the whole namespace, and the web reads any `success:
    // false` as its own rejection, so a connected phone would be returned to
    // its PIN prompt by a message it never sent.
    handleMessage(local);
    expect(replies()).toHaveLength(0);
  });
});

describe('a phone connecting while a Bani that has since closed is remembered', () => {
  it('is told about the Shabad on screen, not the stale Bani id', () => {
    // Neither id is cleared when its mode ends, so only the flags say which of
    // the three is really open.
    handleMessage(
      { host: 'sttm-web', type: protocol.REQUEST_CONTROL, pin: PIN },
      { sundarGutkaBaniId: 7, isSundarGutkaBani: false },
    );

    const opened = sent.find((message) => message.type !== protocol.RESPONSE_CONTROL);
    expect(opened.type).toBe(protocol.SHABAD);
    expect(opened.id).toBe(100);
  });
});

describe('every message the desktop puts on the wire', () => {
  it('carries a plain number where the phone expects a verse', () => {
    // The phone compares `highlight` against a parsed verse id, so anything
    // else silently matches nothing. A pending phone pick is an object, and it
    // once reached the wire through the grant path.
    const messages = [];
    const record = () => {
      handleMessage({ host: 'sttm-web', type: protocol.REQUEST_CONTROL, pin: PIN });
      sent.forEach((message) => messages.push(message));
    };

    record();
    handleMessage(
      { host: 'sttm-web', type: protocol.REQUEST_CONTROL, pin: PIN },
      { sundarGutkaBaniId: 7, isSundarGutkaBani: true },
    );
    sent.forEach((message) => messages.push(message));

    messages
      .filter((message) => 'highlight' in message)
      .forEach((message) => {
        expect(typeof message.highlight).toBe('number');
      });
    messages
      .filter((message) => 'homeId' in message && message.homeId !== undefined)
      .forEach((message) => {
        expect(typeof message.homeId).toBe('number');
      });
  });

  it('leaves the line out for a Bani rather than inventing one', () => {
    // Only the pane that rendered the verses knows a Bani line's cross-platform
    // id, and it sends one itself as soon as the operator moves. Left out, the
    // phone opens at the first line.
    handleMessage(
      { host: 'sttm-web', type: protocol.REQUEST_CONTROL, pin: PIN },
      { sundarGutkaBaniId: 7, isSundarGutkaBani: true },
    );
    const opened = sent.find((message) => message.type === protocol.BANI);
    expect(opened.highlight).toBeUndefined();
    expect(opened.baniLength).toBe('medium');
  });
});
