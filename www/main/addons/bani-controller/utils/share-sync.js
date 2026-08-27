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

// Bound the API calls, or the dialog can sit on its loader indefinitely, which
// reads as the app having hung rather than the network having failed.
const REQUEST_TIMEOUT_MS = 8000;

const request = (url) => axios.get(url, { timeout: REQUEST_TIMEOUT_MS });

async function getNewCode(host) {
  try {
    const response = await request(`${SYNC_API_URL}/sync/begin/${host}?ts=${Date.now()}`);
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

/** The code from an earlier session, if the relay still has it. */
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
   * Start a session, reporting a code only once a socket exists behind it.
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

  /**
   * End a session on the relay and drop the socket.
   *
   * The socket goes first and synchronously. Telling the relay is best effort,
   * and awaiting it first would leave `window.namespaceString` pointing at a
   * session being torn down, so reissuing a code would find the old one still
   * joinable and hand it straight back.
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
