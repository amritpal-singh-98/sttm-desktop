/**
 * @jest-environment jsdom
 */

/**
 * Waiting for socket.io before reporting a session as live.
 *
 * socket.io is fetched from the sync API at runtime rather than bundled, so
 * `window.io` is absent at startup and may never arrive. The dialog used to
 * carry on regardless and show a code for a session with no socket behind it,
 * which is the intermittent "the controller just does not work".
 */

const connection = require('../../www/main/common/sync/connection');

const scriptTags = () => document.querySelectorAll('script[src*="socket.io"]');

beforeEach(() => {
  document.body.innerHTML = '';
  delete window.io;
  window.socket = null;
  window.namespaceString = null;
});

describe('waiting for the socket.io library', () => {
  it('does not wait at all when it is already there', async () => {
    window.io = jest.fn();
    await expect(connection.socketLibraryReady(50)).resolves.toBe(true);
  });

  it('asks for it when it is missing', async () => {
    const waiting = connection.socketLibraryReady(10);
    expect(scriptTags()).toHaveLength(1);
    await waiting;
  });

  it('waits for it to arrive rather than assuming it has', async () => {
    const waiting = connection.socketLibraryReady(2000);
    setTimeout(() => {
      window.io = jest.fn();
    }, 120);

    await expect(waiting).resolves.toBe(true);
  });

  it('gives up rather than waiting for ever', async () => {
    await expect(connection.socketLibraryReady(80)).resolves.toBe(false);
  });

  it('asks only once, however many attempts a session takes', async () => {
    await connection.socketLibraryReady(10);
    await connection.socketLibraryReady(10);
    expect(scriptTags()).toHaveLength(1);
  });
});

describe('opening the socket for a session', () => {
  it('refuses rather than reporting a session nothing is listening to', async () => {
    await expect(connection.openSocket('ABC-XYZ', 60)).resolves.toBeNull();
    expect(window.socket).toBeNull();
  });

  it('connects to the namespace the sync API issued', async () => {
    const socket = { id: 'socket' };
    window.io = jest.fn(() => socket);

    await expect(connection.openSocket('ABC-XYZ')).resolves.toBe(socket);
    expect(window.io).toHaveBeenCalledWith(expect.stringContaining('/ABC-XYZ'));
    expect(window.socket).toBe(socket);
    expect(window.namespaceString).toBe('ABC-XYZ');
  });

  it('keeps the socket it has rather than stacking up another', async () => {
    window.io = jest.fn(() => ({ id: 'socket' }));
    const first = await connection.openSocket('ABC-XYZ');
    const second = await connection.openSocket('ABC-XYZ');

    expect(second).toBe(first);
    expect(window.io).toHaveBeenCalledTimes(1);
  });
});

describe('ending a session', () => {
  it('hangs up and forgets the code', () => {
    const disconnect = jest.fn();
    window.socket = { disconnect };
    window.namespaceString = 'ABC-XYZ';

    connection.closeSocket();

    expect(disconnect).toHaveBeenCalled();
    expect(window.socket).toBeNull();
    expect(window.namespaceString).toBeNull();
  });

  it('copes with there being no socket to hang up', () => {
    window.socket = null;
    expect(() => connection.closeSocket()).not.toThrow();
  });
});

describe('following whether the link is up', () => {
  const fakeSocket = () => {
    const handlers = {};
    return {
      on: (event, handler) => {
        handlers[event] = handler;
      },
      off: (event) => {
        delete handlers[event];
      },
      fire: (event) => handlers[event] && handlers[event](),
      has: (event) => !!handlers[event],
    };
  };

  it('says when the link comes up and when it goes', () => {
    const socket = fakeSocket();
    const onUp = jest.fn();
    const onDown = jest.fn();
    connection.watchSocket(socket, { onUp, onDown, onReconnect: jest.fn() });

    socket.fire('connect');
    expect(onUp).toHaveBeenCalled();

    socket.fire('disconnect');
    expect(onDown).toHaveBeenCalled();
  });

  it('treats a refused connection as the link being down', () => {
    const socket = fakeSocket();
    const onDown = jest.fn();
    connection.watchSocket(socket, { onUp: jest.fn(), onDown, onReconnect: jest.fn() });

    socket.fire('connect_error');
    expect(onDown).toHaveBeenCalled();
  });

  it('only calls back for a reconnect once something has actually dropped', () => {
    const socket = fakeSocket();
    const onReconnect = jest.fn();
    connection.watchSocket(socket, { onUp: jest.fn(), onDown: jest.fn(), onReconnect });

    socket.fire('connect');
    expect(onReconnect).not.toHaveBeenCalled();

    socket.fire('disconnect');
    socket.fire('connect');
    expect(onReconnect).toHaveBeenCalledTimes(1);
  });

  it('lets go of the socket, so a session does not leave handlers behind', () => {
    const socket = fakeSocket();
    const detach = connection.watchSocket(socket, {
      onUp: jest.fn(),
      onDown: jest.fn(),
      onReconnect: jest.fn(),
    });

    expect(socket.has('connect')).toBe(true);
    detach();
    expect(socket.has('connect')).toBe(false);
    expect(socket.has('disconnect')).toBe(false);
    expect(socket.has('connect_error')).toBe(false);
  });
});
