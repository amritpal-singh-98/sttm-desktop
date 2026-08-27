/**
 * What the pane tells the phone when the operator moves a line.
 *
 * The message type comes from the pane's own `baniType`. The navigator's mode
 * flags cannot be used: they are set by an action queued moments earlier in the
 * same pass, so on a switch between a Shabad, a Bani and a ceremony they still
 * describe the old content while the pane already holds the new id.
 */

const { sendToBaniController } = require('../../www/main/navigator/shabad/utils/change-verse');
const broadcast = require('../../www/main/common/sync/broadcast');
const protocol = require('../../www/main/common/sync/protocol');

let sent;

const verses = [
  { ID: 0, verseId: 4501, crossPlatformId: 91 },
  { ID: 1, verseId: 4502, crossPlatformId: 92 },
];

const send = (baniType, activeShabad, verseIndex, homeVerse = 0) =>
  sendToBaniController(verses, { verseId: verses[verseIndex].verseId, verseIndex }, 'medium', {
    baniType,
    paneAttributes: { activeShabad, homeVerse },
  });

beforeEach(() => {
  sent = [];
  broadcast.reset();
  global.window = { socket: { emit: (event, payload) => sent.push(payload) } };
});

describe('the pane the operator is working in', () => {
  it('announces a Bani as a Bani', () => {
    send('bani', 7, 0);
    expect(sent[0].type).toBe(protocol.BANI);
    expect(sent[0].id).toBe(7);
  });

  it('announces a ceremony as a ceremony', () => {
    send('ceremony', 3, 0);
    expect(sent[0].type).toBe(protocol.CEREMONY);
  });

  it('announces a Shabad as a Shabad', () => {
    send('shabad', 100, 0);
    expect(sent[0].type).toBe(protocol.SHABAD);
  });

  it('names a Bani or ceremony line by its cross-platform id', () => {
    // The phone fetches these from the API and indexes lines that way; the
    // desktop's own verse id means nothing to it.
    send('bani', 7, 1);
    expect(sent[0].highlight).toBe(92);
  });

  it('sends the home line as a verse, not as its position in the list', () => {
    // `homeVerse` is an index, and the phone matches home against verse ids.
    send('shabad', 100, 0, 1);
    expect(sent[0].homeId).toBe(4502);
  });
});

describe('the pane switching from one kind of content to another', () => {
  it('does not describe the new content with the old type', () => {
    // The failure this guards: a ceremony pane opening a Bani announced
    // `{ type: 'ceremony', id: <the Bani> }`, which named a real but entirely
    // different Baani, and the reader's next tap took the projector into it.
    send('ceremony', 3, 0);
    sent = [];

    send('bani', 2, 0);

    expect(sent[0].type).toBe(protocol.BANI);
    expect(sent[0].id).toBe(2);
  });

  it('resolves the line against the verses now on screen', () => {
    // `filteredItems` is state and still holds the previous content during the
    // pass that loads the new one, so the caller passes the fresh list. With
    // the stale one the index and the verse id disagree and the line is left
    // out, rather than naming whichever line happens to sit at that position.
    const staleList = [{ ID: 0, verseId: 100, crossPlatformId: 11 }];
    sendToBaniController(staleList, { verseId: 4501, verseIndex: 0 }, 'medium', {
      baniType: 'bani',
      paneAttributes: { activeShabad: 2, homeVerse: 0 },
    });
    expect(sent[0].highlight).toBeUndefined();

    sent = [];
    broadcast.reset();
    send('bani', 2, 0);
    expect(sent[0].highlight).toBe(91);
  });

  it('names the line the operator is on when a verse repeats', () => {
    // Rehras Sahib at its longest carries verse 471 twice, at two different
    // cross-platform ids. Naming it by a search would send the phone back to
    // the first one every time the reader reached the second.
    const repeats = [
      { ID: 0, verseId: 471, crossPlatformId: 2734 },
      { ID: 1, verseId: 999, crossPlatformId: 2735 },
      { ID: 2, verseId: 471, crossPlatformId: 2802 },
    ];
    sendToBaniController(repeats, { verseId: 471, verseIndex: 2 }, 'long', {
      baniType: 'bani',
      paneAttributes: { activeShabad: 9, homeVerse: 0 },
    });
    expect(sent[0].highlight).toBe(2802);
  });
});

describe('a pane with nothing open', () => {
  it('announces nothing', () => {
    send('bani', null, 0);
    expect(sent).toHaveLength(0);
  });

  it('announces nothing for a kind of content it does not recognise', () => {
    send('something-else', 7, 0);
    expect(sent).toHaveLength(0);
  });
});
