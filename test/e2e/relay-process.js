/**
 * Run the stand-in relay as its own process.
 *
 * It has to be a separate process rather than a module the tests import: the
 * server needs Node's `ws`, and jest's browser-like environment resolves that
 * to something else. Out here it also matches production more closely, where
 * the relay is a remote machine the desktop knows only over a socket.
 *
 * Prints one line of JSON with the URL, then serves until killed. Test hooks
 * are exposed over HTTP under `/__test__/` so a suite can introduce latency,
 * stall the REST calls, or read back what the relay actually carried.
 */

const express = require('express');
const { startRelay } = require('./relay');

const run = async () => {
  const broadcastToSenderToo = process.argv.includes('--no-echo') === false;
  const relay = await startRelay({ broadcastToSenderToo });

  // Hooks live on the same server so a test needs only one address.
  const control = express();
  control.get('/delivered', (req, res) => res.json(relay.delivered));
  control.get('/live-codes', (req, res) => res.json([...relay.liveCodes]));
  control.get('/latency/:ms', (req, res) => {
    relay.setLatency(parseInt(req.params.ms, 10));
    res.json({ ok: true });
  });
  control.get('/stall-rest/:on', (req, res) => {
    relay.stallRest(req.params.on === 'true');
    res.json({ ok: true });
  });
  control.get('/drop-everyone', (req, res) => {
    relay.dropEveryone();
    res.json({ ok: true });
  });
  control.get('/reset', (req, res) => {
    relay.delivered.length = 0;
    relay.setLatency(0);
    relay.stallRest(false);
    res.json({ ok: true });
  });

  relay.mountControl(control);

  process.stdout.write(`${JSON.stringify({ url: relay.url })}\n`);

  process.on('SIGTERM', () => relay.close().then(() => process.exit(0)));
};

run();
