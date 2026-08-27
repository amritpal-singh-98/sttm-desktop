/**
 * @jest-environment jsdom
 */

/**
 * Awkward conditions, end to end.
 *
 * The happy paths are covered in `bani-controller.e2e.test.js`. These are the
 * ones a Gurdwara produces and a unit test cannot: two phones on one session, a
 * slow relay reordering nothing but delaying everything, a socket that buffers
 * while it is away, and a relay that drops everyone at once.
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
let code;
let connection;

const openSession = async () => {
  code = `X${Math.floor(Math.random() * 899 + 100)}-ABC`;
  socket = await desktop.connection.openSocket(code);
  await new Promise((resolve) => {
    socket.on('connect', resolve);
  });
};

/** A phone joined to the session, wired to the relay. */
const joinPhone = async () => {
  const phone = createPhone({ pin: PIN });
  const phoneSocket = await connectAs(relay.url, code);
  phoneSocket.on('data', (data) => phone.receive(data));
  return { phone, phoneSocket };
};

const shabad = (id, verseId, homeVerseId) => ({
  type: desktop.protocol.SHABAD,
  id,
  verseId,
  homeVerseId,
});

beforeAll(async () => {
  relay = await startRelayProcess();
  provideSocketLibrary();
  desktop = loadDesktopSync(relay.url);
  connection = desktop.connection;
});

afterAll(async () => {
  await relay.stop();
});

beforeEach(async () => {
  await relay.reset();
  desktop.broadcast.reset();
  await openSession();
});

afterEach(async () => {
  desktop.connection.closeSocket();
  await settle(50);
});

describe('two phones on one session', () => {
  it('both follow the operator', async () => {
    const first = await joinPhone();
    const second = await joinPhone();

    desktop.broadcast.showVerse(shabad(100, 11, 11));
    await settle();
    desktop.broadcast.showVerse(shabad(100, 12));
    await settle();

    expect(first.phone.view().highlightId).toBe(12);
    expect(second.phone.view().highlightId).toBe(12);

    first.phoneSocket.disconnect();
    second.phoneSocket.disconnect();
  });

  it('leaves the other one working when one of them taps a line', async () => {
    const first = await joinPhone();
    const second = await joinPhone();

    desktop.broadcast.showVerse(shabad(100, 11, 11));
    await settle();

    // A phone's own tap is echoed to the other phone, which ignores anything
    // sent by a phone, so only the desktop's reply moves it.
    second.phoneSocket.emit(
      'data',
      second.phone.tapLine({ type: 'shabad', shabadId: 100, verseId: 15, lineCount: 5 }),
    );
    await settle();
    desktop.broadcast.showVerse(shabad(100, 15));
    await settle();

    expect(first.phone.view().highlightId).toBe(15);
    expect(first.phone.view().hasLineList).toBe(true);
    expect(second.phone.view().highlightId).toBe(15);

    first.phoneSocket.disconnect();
    second.phoneSocket.disconnect();
  });

  it('sends a phone joining late to where the reading has got to', async () => {
    const early = await joinPhone();
    desktop.broadcast.showVerse(shabad(100, 11, 11));
    await settle();
    desktop.broadcast.showVerse(shabad(100, 19));
    await settle();

    const late = await joinPhone();
    // What a grant does.
    desktop.broadcast.answerControlRequest({ granted: true, fontSizes: { gurbani: 40 } });
    desktop.broadcast.reopen();
    await settle();

    expect(late.phone.view().openId).toBe(100);
    expect(late.phone.view().highlightId).toBe(19);
    // And the phone that was already there is not left behind by the reopen.
    expect(early.phone.view().highlightId).toBe(19);

    early.phoneSocket.disconnect();
    late.phoneSocket.disconnect();
  });
});

describe('a slow relay', () => {
  it('still leaves the phone on the last line, in order', async () => {
    const { phone, phoneSocket } = await joinPhone();
    await relay.setLatency(40);

    desktop.broadcast.showVerse(shabad(100, 11, 11));
    desktop.broadcast.showVerse(shabad(100, 12));
    desktop.broadcast.showVerse(shabad(100, 13));
    await settle(400);

    expect(phone.view().highlightId).toBe(13);
    expect(phone.view().hasLineList).toBe(true);

    await relay.setLatency(0);
    phoneSocket.disconnect();
  });
});

describe('a socket that was away while the operator worked', () => {
  it('does not leave the phone on a line the operator has left', async () => {
    const { phone, phoneSocket } = await joinPhone();
    desktop.broadcast.showVerse(shabad(100, 11, 11));
    await settle();

    // socket.io buffers an emit made while the socket is down and flushes it on
    // reconnect, so the desktop's own reopen has to end up last.
    socket.disconnect();
    desktop.broadcast.showVerse(shabad(100, 30));
    socket.connect();
    await settle(400);
    desktop.broadcast.reopen();
    await settle();

    expect(phone.view().highlightId).toBe(30);
    phoneSocket.disconnect();
  });
});

describe('the relay dropping everyone, as a restart would', () => {
  it('brings the desktop back on its own, and it re-announces the line', async () => {
    // socket.io retries a transport failure by itself but not a deliberate
    // close by the server, which arrives as `io server disconnect`. Without the
    // retry in `watchSocket` the session sits reporting itself as reconnecting
    // for the rest of the programme.
    const linkStates = [];
    connection.watchSocket(socket, {
      onUp: () => linkStates.push('up'),
      onDown: () => linkStates.push('down'),
      onReconnect: () => desktop.broadcast.reopen(),
    });

    desktop.broadcast.showVerse(shabad(100, 11, 11));
    await settle();

    await relay.dropEveryone();
    await settle(3000);

    expect(linkStates).toEqual(['down', 'up']);
    expect(socket.connected).toBe(true);

    // A phone that comes back finds the reading where the operator left it.
    const returning = await joinPhone();
    desktop.broadcast.reopen();
    await settle();

    expect(returning.phone.view().highlightId).toBe(11);
    expect(returning.phone.view().hasLineList).toBe(true);
    returning.phoneSocket.disconnect();
  });
});

describe('a phone that never had the Shabad', () => {
  it('is opened rather than moved, so it has lines to tap', async () => {
    // The desktop has been broadcasting to nobody; a phone arrives mid-Shabad.
    desktop.broadcast.showVerse(shabad(100, 11, 11));
    desktop.broadcast.showVerse(shabad(100, 12));

    const { phone, phoneSocket } = await joinPhone();
    desktop.broadcast.reopen();
    await settle();

    expect(phone.view().hasLineList).toBe(true);
    expect(phone.view().openId).toBe(100);
    phoneSocket.disconnect();
  });
});
