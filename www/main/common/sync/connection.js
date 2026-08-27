import { API_ENDPOINT } from '../constants/api-urls';
import globalInit from '../constants/global-init';

/**
 * Getting, and keeping, a live socket to the sync relay.
 *
 * socket.io is not bundled. It is fetched from the sync API at runtime, which
 * means `window.io` is not there when the app starts and may never arrive on a
 * poor connection. The dialog used to inject the tag and carry on regardless,
 * so a session could report a code, show a QR and read as connected with no
 * socket behind it, and never retry. The phone would join the relay, the
 * desktop would not be listening, and taps did nothing.
 *
 * So: wait for the library, and say so plainly when it does not arrive.
 */

/** How long to wait for socket.io before giving up on a session. */
export const LIBRARY_TIMEOUT_MS = 10000;

const POLL_INTERVAL_MS = 50;

/**
 * Resolve once socket.io has loaded, or give up.
 *
 * The app asks for the script at startup, well before anyone opens the sync
 * dialog, so usually it is already here. Asking again is what covers a session
 * started before it arrived, or after a failed fetch; `globalInit.socket` only
 * adds a tag if one is not already on the page.
 *
 * Polling rather than listening for the tag's `load` event: the tag may already
 * be there from an earlier attempt and may already have fired, in which case no
 * further event is coming and a listener would wait for ever.
 *
 * @param {number} [timeout] How long to wait, in milliseconds
 * @returns {Promise<boolean>} Whether `window.io` is available
 */
export const socketLibraryReady = (timeout = LIBRARY_TIMEOUT_MS) => {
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
        // A tag that never loaded would otherwise stand for ever and make
        // `globalInit.socket` treat the fetch as already under way, so every
        // later attempt would wait out the timeout without asking again. A
        // session started offline could then never recover.
        globalInit.forgetSocket();
        resolve(false);
      }
    }, POLL_INTERVAL_MS);
  });
};

/**
 * Close the socket and forget the session.
 */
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
  const ready = await socketLibraryReady(timeout);
  if (!ready) {
    return null;
  }
  // A socket left over from another namespace would go on trying to reconnect
  // to it for the life of the window.
  closeSocket();
  window.namespaceString = namespaceString;
  window.socket = window.io(`${API_ENDPOINT}/${namespaceString}`);
  return window.socket;
};

/**
 * Follow whether the socket is actually up.
 *
 * socket.io reconnects on its own, so a drop is not the end of a session; what
 * matters is that the desktop knows it happened. On the way back the phone may
 * have missed anything sent while the link was down, so `onReconnect` is where
 * the current line gets sent again.
 *
 * @param {Object} socket The socket to watch
 * @param {Object} handlers
 * @param {Function} handlers.onUp Called when the socket connects
 * @param {Function} handlers.onDown Called when it drops or cannot connect
 * @param {Function} handlers.onReconnect Called on a connect that follows a drop
 * @returns {Function} Detaches the handlers
 */
export const watchSocket = (socket, { onUp, onDown, onReconnect }) => {
  let hasDropped = false;

  const connected = () => {
    onUp();
    if (hasDropped) {
      hasDropped = false;
      onReconnect();
    }
  };
  const dropped = () => {
    hasDropped = true;
    onDown();
  };

  socket.on('connect', connected);
  socket.on('disconnect', dropped);
  socket.on('connect_error', dropped);

  return () => {
    socket.off('connect', connected);
    socket.off('disconnect', dropped);
    socket.off('connect_error', dropped);
  };
};
