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
const useSocketListeners =
  require('../../www/main/addons/bani-controller/hooks/use-socket-listeners').default;

const PIN = 4821;

let sent;
let changeActiveShabad;

const listen = (socketData) => {
  useSocketListeners({
    socketData,
    adminPin: PIN,
    navigator: {
      activeShabadId: 100,
      activeVerseId: 11,
      homeVerse: 1,
      ceremonyId: null,
      sundarGutkaBaniId: null,
      isSundarGutkaBani: false,
      isCeremonyBani: false,
      isMiscSlide: false,
      miscSlideText: '',
      isMiscSlideGurmukhi: false,
      savedCrossPlatformId: null,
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

const replies = () => sent.filter((m) => m.type === protocol.RESPONSE_CONTROL);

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
    listen(wrongPin);
    expect(changeActiveShabad).not.toHaveBeenCalled();
  });

  it('is told plainly that it failed', () => {
    listen(wrongPin);
    expect(replies()).toHaveLength(1);
    expect(replies()[0].success).toBe(false);
  });

  it('is not told the PIN', () => {
    listen(wrongPin);
    expect(JSON.stringify(sent)).not.toContain(String(PIN));
  });

  it('is not sent what the desktop is showing', () => {
    listen(wrongPin);
    expect(sent.filter((m) => m.type === protocol.SHABAD)).toHaveLength(0);
  });
});

describe('a phone with the right PIN', () => {
  it('is obeyed', () => {
    listen({ host: 'sttm-web', type: protocol.SHABAD, pin: PIN, shabadId: 7, verseId: 8 });
    expect(changeActiveShabad).toHaveBeenCalledWith(7, 8);
  });

  it('is let in, and sent what is showing so it opens in step', () => {
    listen({ host: 'sttm-web', type: protocol.REQUEST_CONTROL, pin: PIN });

    expect(replies()[0].success).toBe(true);
    const opened = sent.find((m) => m.type === protocol.SHABAD);
    expect(opened.id).toBe(100);
    expect(opened.verseChange).toBe(false);
  });

  it('is accepted whether the PIN arrives as a number or as text', () => {
    listen({ host: 'sttm-web', type: protocol.REQUEST_CONTROL, pin: String(PIN) });
    expect(replies()[0].success).toBe(true);
  });
});

describe('a message this desktop sent', () => {
  it('is ignored, because the relay echoes it back', () => {
    listen({ host: 'sttm-desktop', type: protocol.SHABAD, pin: PIN, shabadId: 7, verseId: 8 });
    expect(changeActiveShabad).not.toHaveBeenCalled();
    expect(sent).toHaveLength(0);
  });
});

describe('a message of a type this desktop does not know', () => {
  it('is dropped rather than throwing', () => {
    expect(() => listen({ host: 'sttm-web', type: 'something-new', pin: PIN })).not.toThrow();
  });

  it('is dropped rather than throwing when there is no message at all', () => {
    expect(() => listen(null)).not.toThrow();
  });
});
