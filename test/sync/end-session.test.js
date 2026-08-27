/**
 * @jest-environment jsdom
 */

/**
 * Ending a session, and the order it has to happen in.
 *
 * Reissuing a code ends the old session and starts a new one in the same
 * breath. If ending it waits on the network first, the new session looks up
 * `window.namespaceString`, finds the old code still joinable, and hands the
 * same code straight back; the late close then drops the socket the new
 * session had just adopted. So the socket goes first, synchronously, and
 * telling the relay is best effort afterwards.
 */

jest.mock('@electron/remote', () => ({
  getGlobal: () => ({ trackEvent: () => {} }),
  require: () => ({ store: { get: () => 'user' }, i18n: { t: (key) => key } }),
}));
jest.mock('noty', () => jest.fn(() => ({ show: () => {} })));

let resolveEnd;
jest.mock('axios', () => ({
  request: jest.fn(
    () =>
      new Promise((resolve) => {
        resolveEnd = resolve;
      }),
  ),
  get: jest.fn(() => Promise.resolve({})),
}));

const shareSync = require('../../www/main/addons/bani-controller/utils/share-sync').default;

beforeEach(() => {
  window.socket = { disconnect: jest.fn() };
  window.namespaceString = 'ABC-XYZ';
});

describe('ending a session', () => {
  it('drops the socket before it waits on the relay', async () => {
    const ending = shareSync.onEnd('ABC-XYZ');

    // The relay has not answered yet, and must not need to have.
    expect(window.socket).toBeNull();
    expect(window.namespaceString).toBeNull();

    resolveEnd({});
    await ending;
  });

  it('leaves nothing for a new session to mistake for a live one', async () => {
    const ending = shareSync.onEnd('ABC-XYZ');

    // This is what starting a new session reads to decide whether to reuse a
    // code. Anything left here would be handed back as the "new" code.
    expect(window.namespaceString).toBeNull();

    resolveEnd({});
    await ending;
  });

  it('finishes even when the relay never answers properly', async () => {
    const ending = shareSync.onEnd('ABC-XYZ');
    resolveEnd(Promise.reject(new Error('gateway timeout')));

    await expect(ending).resolves.toBeUndefined();
    expect(window.socket).toBeNull();
  });
});
