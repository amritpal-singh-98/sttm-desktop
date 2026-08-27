/**
 * @jest-environment jsdom
 */

/**
 * What happens to a session when the link drops.
 *
 * The two halves are tested on their own elsewhere. This is the contract
 * between them, which otherwise exists only in the component: a socket that
 * comes back has to be told again what the desktop is showing, because nothing
 * sent while it was down reached the phone. The relay does not hold messages
 * for a client that is not there.
 */

const broadcast = require('../../www/main/common/sync/broadcast');
const connection = require('../../www/main/common/sync/connection');
const protocol = require('../../www/main/common/sync/protocol');

const shabad = (verseId) => ({
  type: protocol.SHABAD,
  id: 100,
  verseId,
  homeVerseId: 1,
});

let sent;
let socket;
let handlers;
let linkUp;

beforeEach(() => {
  sent = [];
  handlers = {};
  linkUp = null;
  broadcast.reset();

  socket = {
    on: (event, handler) => {
      handlers[event] = handler;
    },
    off: (event) => {
      delete handlers[event];
    },
    emit: (event, payload) => sent.push(payload),
  };
  window.socket = socket;

  connection.watchSocket(socket, {
    onUp: () => {
      linkUp = true;
    },
    onDown: () => {
      linkUp = false;
    },
    onReconnect: () => broadcast.reopen(),
  });
});

afterEach(() => {
  window.socket = null;
});

describe('a session whose link drops and comes back', () => {
  it('tells the phone again what is showing, so it is not left behind', () => {
    broadcast.showVerse(shabad(11));
    broadcast.showVerse(shabad(12));
    sent = [];

    handlers.disconnect();
    handlers.connect();

    expect(sent).toHaveLength(1);
    expect(sent[0].highlight).toBe(12);
  });

  it('sends that as an open, because the phone may have lost the Shabad', () => {
    broadcast.showVerse(shabad(11));
    sent = [];

    handlers.disconnect();
    handlers.connect();

    expect(sent[0].verseChange).toBe(false);
    expect(sent[0].homeId).toBe(1);
  });

  it('goes back to moving for the next line, not re-opening every time', () => {
    broadcast.showVerse(shabad(11));
    handlers.disconnect();
    handlers.connect();
    sent = [];

    broadcast.showVerse(shabad(12));

    expect(sent[0].verseChange).toBe(true);
  });

  it('reports the link as down while it is down, and up once it returns', () => {
    handlers.connect();
    expect(linkUp).toBe(true);

    handlers.disconnect();
    expect(linkUp).toBe(false);

    handlers.connect();
    expect(linkUp).toBe(true);
  });
});

describe('a session that connects for the first time', () => {
  it('does not re-announce, because nothing has been missed', () => {
    broadcast.showVerse(shabad(11));
    sent = [];

    handlers.connect();

    expect(sent).toHaveLength(0);
  });
});

describe('a link that cannot be re-established', () => {
  it('is reported as down for as long as it keeps failing', () => {
    handlers.connect();
    handlers.connect_error();
    handlers.connect_error();

    expect(linkUp).toBe(false);
  });

  it('announces once when it finally succeeds, not once per attempt', () => {
    broadcast.showVerse(shabad(11));
    sent = [];

    handlers.connect_error();
    handlers.connect_error();
    handlers.connect();

    expect(sent).toHaveLength(1);
  });
});

describe('a line chosen while the link is down', () => {
  it('is what the phone is told once the link returns', () => {
    broadcast.showVerse(shabad(11));
    handlers.disconnect();

    // The operator carries on; the projector is not waiting for the phone.
    broadcast.showVerse(shabad(20));
    sent = [];

    handlers.connect();

    expect(sent[0].highlight).toBe(20);
  });
});
