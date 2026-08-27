import axios from 'axios';

import Noty from 'noty';

import { API_ENDPOINT as SYNC_API_URL } from '../../../common/constants';
import { connection } from '../../../common/sync';

const remote = require('@electron/remote');

const { store, i18n } = remote.require('./app');
const analytics = remote.getGlobal('analytics');

const warn = (message) =>
  new Noty({
    type: 'error',
    text: message,
    timeout: 3000,
    modal: true,
  }).show();

/**
 * How long to wait on the sync API before giving up.
 *
 * Without one the dialog can sit on its loader indefinitely, which reads to the
 * operator as the app having hung rather than the network having failed.
 */
const REQUEST_TIMEOUT_MS = 8000;

const request = (url) => axios.get(url, { timeout: REQUEST_TIMEOUT_MS });

/**
 * Ask the sync API for a session code.
 *
 * @param {string} host This installation's user id
 * @returns {Promise<string|null>} The code, or null if the API refused
 */
async function getNewCode(host) {
  try {
    const currentTimestamp = new Date().getTime();

    const response = await request(`${SYNC_API_URL}/sync/begin/${host}?ts=${currentTimestamp}`);
    const {
      data: {
        data: { namespaceString },
      },
    } = response;

    return namespaceString;
  } catch (error) {
    analytics.trackEvent({
      category: 'sync',
      action: 'error',
      value: error,
    });
    warn(i18n.t('TOOLBAR.SYNC_CONTROLLER.CODE_ERR'));
    return null;
  }
}

/**
 * Whether the code from an earlier session is still live on the relay.
 *
 * @returns {Promise<string|null>} The code if it still works, else null
 */
async function existingCode() {
  if (!window.namespaceString) {
    return null;
  }
  try {
    await request(`${SYNC_API_URL}/sync/join/${window.namespaceString}`);
    return window.namespaceString;
  } catch (error) {
    return null;
  }
}

const shareSync = {
  /**
   * Start a session, and only report a code once the socket behind it is real.
   *
   * This used to return the code as soon as the API issued one, whether or not
   * socket.io had finished loading. When it had not, the dialog showed a code
   * and a QR for a session nothing was listening to: the phone would join, the
   * desktop would never hear it, and nothing retried. That is the intermittent
   * "the controller just does not work" that depends on how quick the network
   * was on the morning.
   *
   * @returns {Promise<string|null>} The session code, or null if none is live
   */
  async tryConnection() {
    const code = (await existingCode()) || (await getNewCode(store.get('userId')));
    if (!code) {
      return null;
    }

    const socket = await connection.openSocket(code);
    if (!socket) {
      warn(i18n.t('TOOLBAR.SYNC_CONTROLLER.SOCKET_ERR'));
      analytics.trackEvent({
        category: 'sync',
        action: 'error',
        label: 'socket library unavailable',
      });
      return null;
    }

    return code;
  },

  addEvent(event, data) {
    if (window.socket) {
      window.socket.emit(event, data);
    }
  },

  addListener(event, cb) {
    if (window.socket) {
      window.socket.on(event, cb);
    }
  },

  /**
   * End a session on the relay and drop the socket.
   *
   * The socket goes first and synchronously. Telling the relay is best effort,
   * and awaiting it would leave `window.socket` and `window.namespaceString`
   * pointing at a session being torn down: starting a new session in that
   * window would find the old code still joinable and hand it straight back,
   * and the late `closeSocket` would then drop the socket the new session had
   * just adopted. Reissuing a code does exactly that, so the order matters.
   *
   * @param {string} namespaceString The session to end
   */
  async onEnd(namespaceString) {
    connection.closeSocket();
    try {
      await request(`${SYNC_API_URL}/sync/end/${namespaceString}`);
    } catch (error) {
      // The session is being abandoned either way; the relay expires it.
    }
  },
};

export default shareSync;
