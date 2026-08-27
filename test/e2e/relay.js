/**
 * A stand-in for the sync relay, for tests.
 *
 * The real relay is closed source, so what it does was established from the two
 * clients that talk to it. Both filter incoming messages on a `host` field:
 *
 *   sttm-desktop  `if (socketData.host !== 'sttm-desktop')`
 *   sttm-web      `data['host'] !== 'sttm-web'`      (WebController/index.js)
 *
 * Neither guard would be needed if the relay only forwarded to other clients,
 * so it delivers to everyone in the namespace including the sender. This
 * reproduces that. `broadcastToSenderToo` exists to run a suite against the
 * other assumption, so a test that depends on the echo says so by failing.
 *
 * The REST surface is the three calls the desktop makes: begin, join and end.
 * Codes look like the real ones, `[A-Z]{3}-[A-Z]{3}`, because the desktop puts
 * them in a URL and shows them to the operator.
 */

const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const path = require('path');

const CODE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

const randomCode = () => {
  const letter = () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  const group = () => `${letter()}${letter()}${letter()}`;
  return `${group()}-${group()}`;
};

/**
 * Start a relay on an ephemeral port.
 *
 * @param {Object} [options]
 * @param {boolean} [options.broadcastToSenderToo] Deliver to the sender as well
 * @returns {Promise<Object>} Handles for driving and inspecting the relay
 */
const startRelay = async ({ broadcastToSenderToo = true } = {}) => {
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: '*' } });

  const liveCodes = new Set();
  const delivered = [];
  let latency = 0;
  let restStalled = false;

  app.get('/sync/begin/:host', (req, res) => {
    if (restStalled) {
      return undefined;
    }
    const namespaceString = randomCode();
    liveCodes.add(namespaceString);
    return res.json({ data: { namespaceString } });
  });

  app.get('/sync/join/:code', (req, res) => {
    if (restStalled) {
      return undefined;
    }
    if (!liveCodes.has(req.params.code)) {
      return res.status(404).json({ error: 'no such session' });
    }
    return res.json({ data: { namespaceString: req.params.code } });
  });

  app.get('/sync/end/:code', (req, res) => {
    if (restStalled) {
      return undefined;
    }
    liveCodes.delete(req.params.code);
    return res.json({ data: {} });
  });

  // The desktop fetches the client library from the relay rather than bundling
  // it, so serve it the same way.
  app.get('/socket.io/socket.io.js', (req, res) =>
    res.sendFile(path.join(require.resolve('socket.io'), '../../client-dist/socket.io.js')),
  );

  const controlRoutes = express.Router();
  app.use('/__test__', (req, res, next) => controlRoutes(req, res, next));

  // Any namespace, so a client can join a code the relay issued.
  io.of(/.*/).on('connection', (socket) => {
    socket.on('data', (payload) => {
      delivered.push({ namespace: socket.nsp.name, payload });
      const send = () => {
        if (broadcastToSenderToo) {
          socket.nsp.emit('data', payload);
        } else {
          socket.broadcast.emit('data', payload);
        }
      };
      if (latency) {
        setTimeout(send, latency);
      } else {
        send();
      }
    });
  });

  await new Promise((resolve) => {
    server.listen(0, resolve);
  });
  const { port } = server.address();

  return {
    url: `http://localhost:${port}`,
    /** Every `data` message the relay handled, in order. */
    delivered,
    /** Codes the relay still considers live. */
    liveCodes,
    /** Delay delivery, to open the window a race needs. */
    setLatency: (ms) => {
      latency = ms;
    },
    /** Make the REST calls hang, so a client has to time out. */
    stallRest: (stalled) => {
      restStalled = stalled;
    },
    /** Drop every connected client, as a relay restart would. */
    dropEveryone: () => {
      // eslint-disable-next-line no-underscore-dangle
      io._nsps.forEach((nsp) => nsp.sockets.forEach((client) => client.disconnect(true)));
    },
    /** Attach the test hooks, which live under `/__test__`. */
    mountControl: (router) => {
      controlRoutes.use(router);
    },
    close: () =>
      new Promise((resolve) => {
        io.close();
        server.close(resolve);
      }),
  };
};

module.exports = { startRelay, randomCode };
