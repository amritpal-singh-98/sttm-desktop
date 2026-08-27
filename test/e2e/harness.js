/**
 * Wiring for the end to end tests.
 *
 * Starts the stand-in relay in its own process, then drives the desktop's real
 * sync modules against it over a real socket. Nothing about the desktop side is
 * mocked: `broadcast`, `protocol` and `connection` are the files that ship, and
 * `window.socket` is a genuine socket.io client fetched from the relay exactly
 * as the app fetches it in production.
 *
 * The modules under test are the Babel output in `www/js`, because they use ESM
 * and the app itself runs the compiled copy. Run `npm run build-js` first; the
 * suite says so plainly if the output is missing or stale.
 */

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const http = require('http');

const ROOT = path.join(__dirname, '..', '..');
const COMPILED = path.join(ROOT, 'www', 'js');
const BUNDLE = path.join(ROOT, 'node_modules', 'socket.io', 'client-dist', 'socket.io.js');

const get = (url) =>
  new Promise((resolve, reject) => {
    http
      .get(url, (res) => {
        let body = '';
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => resolve(body ? JSON.parse(body) : null));
      })
      .on('error', reject);
  });

/**
 * Start the relay and wait for it to say where it is.
 *
 * @returns {Promise<Object>} The relay's address and its test hooks
 */
const startRelayProcess = async () => {
  const child = spawn(process.execPath, [path.join(__dirname, 'relay-process.js')], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const url = await new Promise((resolve, reject) => {
    let out = '';
    const timer = setTimeout(() => reject(new Error('the relay did not start')), 15000);
    child.stdout.on('data', (chunk) => {
      out += chunk;
      const line = out.split('\n')[0];
      if (line && line.startsWith('{')) {
        clearTimeout(timer);
        resolve(JSON.parse(line).url);
      }
    });
    child.stderr.on('data', (chunk) => {
      clearTimeout(timer);
      reject(new Error(`the relay failed to start: ${chunk}`));
    });
  });

  return {
    url,
    delivered: () => get(`${url}/__test__/delivered`),
    liveCodes: () => get(`${url}/__test__/live-codes`),
    setLatency: (ms) => get(`${url}/__test__/latency/${ms}`),
    stallRest: (on) => get(`${url}/__test__/stall-rest/${on}`),
    dropEveryone: () => get(`${url}/__test__/drop-everyone`),
    reset: () => get(`${url}/__test__/reset`),
    stop: () =>
      new Promise((resolve) => {
        child.on('exit', resolve);
        child.kill();
      }),
  };
};

/**
 * Load the desktop's compiled sync modules, pointed at the relay under test.
 *
 * `API_ENDPOINT` is baked in at build time from the app version, so it is
 * replaced here rather than reached through configuration. That is the one
 * substitution these tests make, and it is the address only.
 *
 * @param {string} relayUrl Where the relay is listening
 * @returns {Object} The real `broadcast`, `protocol` and `connection` modules
 */
const loadDesktopSync = (relayUrl) => {
  if (!fs.existsSync(path.join(COMPILED, 'common', 'sync', 'broadcast.js'))) {
    throw new Error('www/js is missing. Run `npm run build-js` before the end to end tests.');
  }

  // eslint-disable-next-line global-require, import/no-dynamic-require
  const apiUrls = require(path.join(COMPILED, 'common', 'constants', 'api-urls.js'));
  Object.defineProperty(apiUrls, 'API_ENDPOINT', { value: relayUrl, configurable: true });
  Object.defineProperty(apiUrls, 'SOCKET_SCRIPT_SOURCE', {
    value: `${relayUrl}/socket.io/socket.io.js`,
    configurable: true,
  });

  /* eslint-disable global-require, import/no-dynamic-require */
  return {
    broadcast: require(path.join(COMPILED, 'common', 'sync', 'broadcast.js')),
    protocol: require(path.join(COMPILED, 'common', 'sync', 'protocol.js')),
    connection: require(path.join(COMPILED, 'common', 'sync', 'connection.js')),
  };
  /* eslint-enable global-require, import/no-dynamic-require */
};

/**
 * Put socket.io on `window`, the way the injected script tag does.
 *
 * The desktop's own loader fetches this from the relay, which jsdom will not
 * execute, so the same bundle is required directly. It is the identical file
 * the relay would have served.
 */
const provideSocketLibrary = () => {
  // eslint-disable-next-line global-require, import/no-dynamic-require
  window.io = require(BUNDLE).io;
};

/**
 * Open a socket the way a phone does, and wait until it is really connected.
 *
 * @param {string} relayUrl Where the relay is listening
 * @param {string} code The session to join
 * @returns {Promise<Object>} A connected socket
 */
const connectAs = (relayUrl, code) =>
  new Promise((resolve, reject) => {
    // eslint-disable-next-line global-require, import/no-dynamic-require
    const { io } = require(BUNDLE);
    const socket = io(`${relayUrl}/${code}`, { transports: ['websocket'] });
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', reject);
  });

/** Let the relay carry whatever is in flight. */
const settle = (ms = 120) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

module.exports = {
  startRelayProcess,
  loadDesktopSync,
  provideSocketLibrary,
  connectAs,
  settle,
  BUNDLE,
};
