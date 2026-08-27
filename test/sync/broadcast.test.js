/**
 * @jest-environment jsdom
 */

/**
 * Choosing between opening something and moving inside it.
 *
 * This is the decision no single place used to be able to make, which is why
 * every message said `verseChange: false` and every desktop click reset the
 * phone. The state it needs is here, so the tests are about that state.
 */

const broadcast = require('../../www/main/common/sync/broadcast');
const protocol = require('../../www/main/common/sync/protocol');

const shabad = (verseId) => ({
  type: protocol.SHABAD,
  id: 100,
  verseId,
  homeVerseId: 1,
});

let sent;

beforeEach(() => {
  sent = [];
  broadcast.reset();
  window.socket = { emit: (event, payload) => sent.push({ event, payload }) };
});

afterEach(() => {
  window.socket = null;
});

describe('the first line of a Shabad the phone has not got', () => {
  it('opens it', () => {
    broadcast.showVerse(shabad(11));
    expect(sent).toHaveLength(1);
    expect(sent[0].payload.verseChange).toBe(false);
  });
});

describe('the next line of the Shabad the phone already has', () => {
  it('moves, rather than opening it again', () => {
    broadcast.showVerse(shabad(11));
    broadcast.showVerse(shabad(12));

    expect(sent).toHaveLength(2);
    expect(sent[1].payload.verseChange).toBe(true);
    expect(sent[1].payload.highlight).toBe(12);
  });

  it('is what stops the phone losing the line the reader is tapping', () => {
    // The regression this feature exists to fix: a move sent as an open makes
    // the web controller run `setState({ shabadData: null })`, which unmounts
    // the list of lines. See test/sync/protocol.test.js for that branch.
    broadcast.showVerse(shabad(11));
    sent = [];
    broadcast.showVerse(shabad(12));
    broadcast.showVerse(shabad(13));

    expect(sent.map((message) => message.payload.verseChange)).toEqual([true, true]);
  });
});

describe('a different Shabad', () => {
  it('opens, because the phone has nothing to move within', () => {
    broadcast.showVerse(shabad(11));
    broadcast.showVerse({ ...shabad(21), id: 200 });

    expect(sent[1].payload.verseChange).toBe(false);
    expect(sent[1].payload.id).toBe(200);
  });
});

describe('the same id under a different type', () => {
  it('opens, because a Bani 100 is not the Shabad 100', () => {
    broadcast.showVerse(shabad(11));
    broadcast.showVerse({ type: protocol.BANI, id: 100, verseId: 11, baniLength: 'long' });

    expect(sent[1].payload.verseChange).toBe(false);
    expect(sent[1].payload.type).toBe(protocol.BANI);
  });
});

describe('a line selected while the socket is away', () => {
  it('sends nothing and says so', () => {
    window.socket = null;
    expect(broadcast.showVerse(shabad(11))).toBe(false);
  });

  it('is opened, not moved, once the socket is back', () => {
    // Nothing reached the phone, so it has no Shabad to move within.
    window.socket = null;
    broadcast.showVerse(shabad(11));

    window.socket = { emit: (event, payload) => sent.push({ event, payload }) };
    broadcast.showVerse(shabad(12));

    expect(sent[0].payload.verseChange).toBe(false);
  });

  it('does not take the operator down with it when the socket throws', () => {
    window.socket = {
      emit: () => {
        throw new Error('socket closed');
      },
    };
    expect(() => broadcast.showVerse(shabad(11))).not.toThrow();
    expect(broadcast.showVerse(shabad(11))).toBe(false);
  });
});

describe('coming back after a drop', () => {
  it('opens the current line again, because the phone missed it', () => {
    broadcast.showVerse(shabad(11));
    broadcast.showVerse(shabad(12));
    sent = [];

    broadcast.reopen();

    expect(sent).toHaveLength(1);
    expect(sent[0].payload.verseChange).toBe(false);
    expect(sent[0].payload.highlight).toBe(12);
  });

  it('has nothing to say if nothing was ever sent', () => {
    expect(broadcast.reopen()).toBe(false);
    expect(sent).toHaveLength(0);
  });
});

describe('a Shabad that is not open yet', () => {
  it('is not announced, so the phone is not sent an empty selection', () => {
    expect(broadcast.showVerse({ type: protocol.SHABAD, id: null, verseId: 1 })).toBe(false);
    expect(sent).toHaveLength(0);
  });
});

describe('changing which verses a Bani includes', () => {
  const bani = (verseId, baniLength) => ({
    type: protocol.BANI,
    id: 7,
    verseId,
    baniLength,
  });

  it('opens it again, because the phone has to fetch the other list', () => {
    broadcast.showVerse(bani(11, 'medium'));
    sent = [];

    broadcast.showVerse(bani(12, 'extralong'));

    expect(sent[0].payload.verseChange).toBe(false);
    expect(sent[0].payload.baniLength).toBe('extralong');
  });

  it('still moves within the same list', () => {
    broadcast.showVerse(bani(11, 'medium'));
    sent = [];

    broadcast.showVerse(bani(12, 'medium'));

    expect(sent[0].payload.verseChange).toBe(true);
  });
});

describe('a move with no line to highlight', () => {
  it('is not sent, because it would clear the phone highlight', () => {
    broadcast.showVerse(shabad(11));
    sent = [];

    expect(broadcast.showVerse({ ...shabad(11), verseId: undefined })).toBe(false);
    expect(sent).toHaveLength(0);
  });

  it('does not stop an open, where the phone starts at the first line', () => {
    expect(
      broadcast.showVerse({ type: protocol.BANI, id: 7, verseId: undefined, baniLength: 'long' }),
    ).toBe(true);
    expect(sent[0].payload.verseChange).toBe(false);
  });
});

describe('bringing a newly connected phone up to date', () => {
  it('prefers what was last sent over the caller description of it', () => {
    // Only the broadcast record carries a Bani line cross-platform id; the
    // navigator does not keep one.
    broadcast.showVerse({ type: protocol.BANI, id: 7, verseId: 4242, baniLength: 'long' });
    sent = [];

    broadcast.reopen({ type: protocol.SHABAD, id: 100, verseId: 11 });

    expect(sent[0].payload.type).toBe(protocol.BANI);
    expect(sent[0].payload.highlight).toBe(4242);
  });

  it('falls back to the caller when nothing has been sent yet', () => {
    broadcast.reopen({ type: protocol.SHABAD, id: 100, verseId: 11 });

    expect(sent[0].payload.type).toBe(protocol.SHABAD);
    expect(sent[0].payload.id).toBe(100);
  });
});
