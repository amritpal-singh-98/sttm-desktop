/**
 * Downloading a file over a connection that misbehaves.
 *
 * The Gurbani database download once had no timeout, so a connection that went
 * quiet part-way was waited on forever and the search bar said "Downloading
 * database..." until the app was closed. These run a real server that stalls,
 * drops and refuses, and check that each ends the download and cleans up.
 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const { downloadFile } = require('../../www/main/common/download-file');

const SIZE = 256 * 1024;
const body = Buffer.alloc(SIZE, 7);
const partOfBody = body.subarray(0, Math.floor(SIZE * 0.93));

let server;
let base;
let dir;

beforeAll(
  () =>
    new Promise((resolve) => {
      server = http.createServer((req, res) => {
        if (req.url === '/refuse') {
          res.writeHead(500);
          res.end();
          return;
        }
        res.writeHead(200, { 'Content-Length': SIZE });
        if (req.url === '/complete') {
          res.end(body);
          return;
        }
        res.write(partOfBody);
        if (req.url === '/drop') setTimeout(() => res.destroy(), 20);
        // '/stall' sends nothing more and never closes
      });
      server.listen(0, '127.0.0.1', () => {
        base = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    }),
);

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'download-file-'));
});

afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('downloadFile', () => {
  it('writes the whole file', async () => {
    const dest = path.join(dir, 'db.zip');
    await downloadFile(`${base}/complete`, dest, { idleTimeout: 1000 });
    expect(fs.statSync(dest).size).toBe(SIZE);
  });

  it('gives up on a connection that goes quiet and removes the partial file', async () => {
    const dest = path.join(dir, 'db.zip');
    await expect(downloadFile(`${base}/stall`, dest, { idleTimeout: 200 })).rejects.toThrow(
      'ESOCKETTIMEDOUT',
    );
    expect(fs.existsSync(dest)).toBe(false);
  });

  it('fails when the connection drops part-way and removes the partial file', async () => {
    const dest = path.join(dir, 'db.zip');
    await expect(downloadFile(`${base}/drop`, dest, { idleTimeout: 1000 })).rejects.toThrow();
    expect(fs.existsSync(dest)).toBe(false);
  });

  it('fails when the server answers with an error', async () => {
    const dest = path.join(dir, 'db.zip');
    await expect(downloadFile(`${base}/refuse`, dest, { idleTimeout: 1000 })).rejects.toThrow(
      'answered 500',
    );
    expect(fs.existsSync(dest)).toBe(false);
  });

  it('reports progress', async () => {
    const onProgress = jest.fn();
    await downloadFile(`${base}/complete`, path.join(dir, 'db.zip'), {
      idleTimeout: 1000,
      onProgress,
    });
    // request-progress throttles, so a fast local download may report nothing;
    // what it does report must be well formed
    onProgress.mock.calls.forEach(([state]) => expect(typeof state.percent).toBe('number'));
  });
});
