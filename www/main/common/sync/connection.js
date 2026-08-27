import { API_ENDPOINT } from '../constants/api-urls';
import globalInit from '../constants/global-init';

/**
 * Getting, and keeping, a live socket to the sync relay.
 *
 * socket.io is fetched from the relay at runtime rather than bundled, so
 * `window.io` is absent at startup and may never arrive on a poor connection.
 * A session reported before it does has no socket behind it and never retries.
 */

const LIBRARY_TIMEOUT_MS = 10000;
const POLL_INTERVAL_MS = 50;
const RETRY_DELAY_MS = 1000;

/**
 * Wait for socket.io, asking for it if nothing has yet.
 *
 * Polling rather than the tag's `load` event: the tag may already be present
 * and may already have fired, in which case no further event is coming.
 *
 * @param {number} [timeout] How long to wait, in milliseconds
 * @returns {Promise<boolean>} Whether `window.io` is available
 */
export const waitForSocketLibrary = (timeout = LIBRARY_TIMEOUT_MS) => {
  if (window.io) {
    return Promise.resolve(true);
  }
  globalInit.socket();
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const poll = setInterval(() => {
      if (window.io) {
        clearInterval(poll);
        resolve(true);
      } else if (Date.now() - startedAt >= timeout) {
        clearInterval(poll);
        // Drop the tag that never loaded, or every later attempt reads it as a
        // fetch already under way and waits out the timeout without asking.
        globalInit.forgetSocket();
        resolve(false);
      }
    }, POLL_INTERVAL_MS);
  });
};

/** Close the socket and forget the session. */
export const closeSocket = () => {
  if (window.socket) {
    window.socket.disconnect();
  }
  window.socket = null;
  window.namespaceString = null;
};

/**
 * Open the socket for a session, waiting for socket.io first.
 *
 * @param {string} namespaceString The session code the sync API issued
 * @param {number} [timeout] How long to wait for socket.io, in milliseconds
 * @returns {Promise<Object|null>} The socket, or null if socket.io never loaded
 */
export const openSocket = async (namespaceString, timeout = LIBRARY_TIMEOUT_MS) => {
  if (window.socket && window.namespaceString === namespaceString) {
    return window.socket;
  }
  const ready = await waitForSocketLibrary(timeout);
  if (!ready) {
    return null;
  }
  // A socket left over from another namespace would keep reconnecting to it.
  closeSocket();
  window.namespaceString = namespaceString;
  window.socket = window.io(`${API_ENDPOINT}/${namespaceString}`);
  return window.socket;
};

/**
 * Follow whether the socket is up, so a reconnect can replay what was missed.
 *
 * socket.io reconnects on its own after a transport failure, but not after the
 * server closes the connection deliberately: that arrives as `io server
 * disconnect` and the client waits to be told. A relay restart looks exactly
 * like that, so it is retried here or the session would sit reporting itself as
 * reconnecting for the rest of the programme.
 *
 * @param {Object} socket The socket to watch
 * @param {Object} handlers `onUp`, `onDown`, and `onReconnect` for a connect
 *   that follows a drop
 * @returns {Function} Detaches the handlers
 */
export const watchSocket = (socket, { onUp, onDown, onReconnect }) => {
  let hasDropped = false;
  let retry = null;

  const handleConnect = () => {
    onUp();
    if (hasDropped) {
      hasDropped = false;
      onReconnect();
    }
  };
  const handleDrop = (reason) => {
    hasDropped = true;
    onDown();
    if (reason === 'io server disconnect') {
      clearTimeout(retry);
      retry = setTimeout(() => socket.connect(), RETRY_DELAY_MS);
    }
  };

  socket.on('connect', handleConnect);
  socket.on('disconnect', handleDrop);
  socket.on('connect_error', handleDrop);

  return () => {
    clearTimeout(retry);
    socket.off('connect', handleConnect);
    socket.off('disconnect', handleDrop);
    socket.off('connect_error', handleDrop);
  };
};
