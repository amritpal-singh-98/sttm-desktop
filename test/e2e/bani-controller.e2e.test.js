/**
 * @jest-environment jsdom
 */

/**
 * The Bani Controller, end to end.
 *
 * These run the desktop's real sync modules against a real socket, through a
 * stand-in relay in its own process, to a phone whose logic is transcribed from
 * `sttm-web`. Nothing on the desktop side is mocked, so a change that breaks the
 * wire contract fails here even when the unit tests still pass.
 *
 * The invariant throughout: after any sequence, the phone shows the Shabad or
 * Bani the desktop is showing, highlights the line the desktop is on, and still
 * has a list of lines to tap.
 */

const {
  startRelayProcess,
  loadDesktopSync,
  provideSocketLibrary,
  connectAs,
  settle,
} = require('./harness');
const { createPhone } = require('./phone');

jest.setTimeout(90000);

const PIN = 4821;

let relay;
let desktop;
let socket;
let phone;
let phoneSocket;
let desktopInbox = [];

/** Drive the desktop as an operator would, then let the relay carry it. */
const operator = {
  opensShabad: async (id, verseId, homeVerseId = verseId) => {
    desktop.broadcast.showVerse({
      type: desktop.protocol.SHABAD,
      id,
      verseId,
      homeVerseId,
    });
    await settle();
  },
  movesToVerse: async (id, verseId) => {
    desktop.broadcast.showVerse({ type: desktop.protocol.SHABAD, id, verseId });
    await settle();
  },
  opensBani: async (id, verseId, baniLength = 'medium') => {
    desktop.broadcast.showVerse({ type: desktop.protocol.BANI, id, verseId, baniLength });
    await settle();
  },
  grantsControl: async () => {
    desktop.broadcast.answerControlRequest({ granted: true, fontSizes: { gurbani: 40 } });
    desktop.broadcast.reopen();
    await settle();
  },
};

beforeAll(async () => {
  relay = await startRelayProcess();
  provideSocketLibrary();
  desktop = loadDesktopSync(relay.url);
});

afterAll(async () => {
  await relay.stop();
});

beforeEach(async () => {
  await relay.reset();
  desktop.broadcast.reset();
  desktopInbox = [];

  const code = `T${Math.floor(Math.random() * 899 + 100)}-XYZ`;
  socket = await desktop.connection.openSocket(code);
  await new Promise((resolve) => {
    socket.on('connect', resolve);
  });

  phone = createPhone({ pin: PIN });
  phoneSocket = await connectAs(relay.url, code);
  phoneSocket.on('data', (data) => phone.receive(data));

  // The desktop ignores its own echo, exactly as the app does.
  socket.on('data', (data) => {
    if (desktop.protocol.isFromElsewhere(data)) {
      desktopInbox.push(data);
    }
  });
});

afterEach(async () => {
  if (phoneSocket) phoneSocket.disconnect();
  desktop.connection.closeSocket();
  await settle(50);
});

describe('an operator working the desktop while a phone is connected', () => {
  it('leaves the phone able to tap a line, however many lines the operator picks', async () => {
    await operator.opensShabad(100, 11);
    expect(phone.view().hasLineList).toBe(true);

    await operator.movesToVerse(100, 12);
    await operator.movesToVerse(100, 13);

    const view = phone.view();
    expect(view.hasLineList).toBe(true);
    expect(view.highlightId).toBe(13);
  });

  it('does not make the phone reload the Shabad for every line', async () => {
    await operator.opensShabad(100, 11);
    const afterOpen = phone.view().reloads;

    await operator.movesToVerse(100, 12);
    await operator.movesToVerse(100, 13);
    await operator.movesToVerse(100, 14);

    expect(phone.view().reloads).toBe(afterOpen);
  });

  it('leaves the record of which lines have been read intact', async () => {
    // A message that replaces what the phone is showing resets this, so a
    // reader loses the ticks against the lines already sung.
    await operator.opensShabad(100, 11);
    await operator.movesToVerse(100, 12);
    await operator.movesToVerse(100, 13);

    expect(phone.view().visited).toEqual([11, 12, 13]);
  });

  it('brings the phone with it to a different Shabad', async () => {
    await operator.opensShabad(100, 11);
    await operator.opensShabad(200, 21);

    const view = phone.view();
    expect(view.openId).toBe(200);
    expect(view.highlightId).toBe(21);
    expect(view.hasLineList).toBe(true);
  });
});

describe('a phone working while the operator watches', () => {
  it('reaches the desktop', async () => {
    phoneSocket.emit(
      'data',
      phone.tapLine({ type: 'shabad', shabadId: 100, verseId: 12, lineCount: 2 }),
    );
    await settle();

    expect(desktopInbox).toHaveLength(1);
    expect(desktopInbox[0].verseId).toBe(12);
  });

  it('reaches the desktop from its search results too, which send no line number', async () => {
    phoneSocket.emit('data', phone.tapSearchResult({ shabadId: 300, verseId: 31 }));
    await settle();

    expect(desktopInbox[0].shabadId).toBe(300);
    expect(desktopInbox[0].lineCount).toBeUndefined();
  });
});

describe('a phone connecting to a desktop that is already presenting', () => {
  it('opens on the line the operator is on, not the top of the Shabad', async () => {
    await operator.opensShabad(100, 11);
    await operator.movesToVerse(100, 17);

    const fresh = createPhone({ pin: PIN });
    const freshSocket = await connectAs(relay.url, socket.nsp.replace('/', ''));
    freshSocket.on('data', (data) => fresh.receive(data));

    await operator.grantsControl();

    expect(fresh.view().openId).toBe(100);
    expect(fresh.view().highlightId).toBe(17);
    freshSocket.disconnect();
  });
});

describe('a Bani', () => {
  it('opens on the phone with the verses the desktop is using', async () => {
    await operator.opensBani(7, 4501, 'medium');

    const view = phone.view();
    expect(view.openId).toBe(7);
    expect(view.hasLineList).toBe(true);
  });

  it('moves line by line without fetching the whole Bani again', async () => {
    await operator.opensBani(7, 4501, 'medium');
    const afterOpen = phone.view().fetches;

    desktop.broadcast.showVerse({
      type: desktop.protocol.BANI,
      id: 7,
      verseId: 4502,
      baniLength: 'medium',
    });
    await settle();
    desktop.broadcast.showVerse({
      type: desktop.protocol.BANI,
      id: 7,
      verseId: 4503,
      baniLength: 'medium',
    });
    await settle();

    expect(phone.view().highlightId).toBe(4503);
    // Every replace costs a round trip to the API. One per line is what makes
    // the controller feel broken on the wifi a Gurdwara actually has.
    expect(phone.view().fetches).toBe(afterOpen);
  });

  it('gives the phone the same verses the operator is using', async () => {
    await operator.opensBani(7, 4501, 'medium');
    expect(phone.view().listBuiltWith).toBe('medium');

    await operator.opensBani(7, 4599, 'extralong');

    // Without this the phone keeps the shorter list, which need not contain the
    // line on the projector, and a move carries nothing that would correct it.
    expect(phone.view().listBuiltWith).toBe('extralong');
    expect(phone.view().highlightId).toBe(4599);
  });
});

describe('the link dropping under a live session', () => {
  it('leaves the phone on the line the operator reached while it was away', async () => {
    await operator.opensShabad(100, 11);

    phoneSocket.disconnect();
    await operator.movesToVerse(100, 20);

    phoneSocket = await connectAs(relay.url, socket.nsp.replace('/', ''));
    phoneSocket.on('data', (data) => phone.receive(data));

    // What the desktop does on its own reconnect.
    desktop.broadcast.reopen();
    await settle();

    expect(phone.view().highlightId).toBe(20);
    expect(phone.view().hasLineList).toBe(true);
  });
});

describe('the operator issuing a new code', () => {
  it('sends the phone back to its prompt rather than leaving it looking connected', async () => {
    await operator.opensShabad(100, 11);
    phone.receive({ host: 'sttm-desktop', type: 'response-control', success: true });
    expect(phone.view().connected).toBe(true);

    desktop.broadcast.answerControlRequest({ granted: false });
    await settle();

    expect(phone.view().connected).toBe(false);
    expect(phone.view().pinError).toBe(true);
    expect(phone.view().hasLineList).toBe(false);
  });
});

describe('the desktop changing font size', () => {
  it('tells the phone, so its controls agree with the screen', async () => {
    desktop.broadcast.showSettings({
      gurbani: 44,
      translation: 20,
      teeka: 18,
      transliteration: 16,
    });
    await settle();

    expect(phone.view().fontSizes.gurbani).toBe(44);
  });
});
