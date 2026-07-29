/**
 * Beta pilot diagnostics.
 *
 * Records enough about a live session to reproduce and diagnose a fault reported from a
 * Gurdwara, where nobody can be asked to open DevTools and where the symptom (a jump, a
 * stall, two screens drifting apart) is gone by the time anyone thinks to look.
 *
 * This module exists only on the `beta/akhandpatt-pilot` branch. It is deliberately
 * written to touch no application code: everything is driven from the main process
 * through public Electron events and `executeJavaScript`, so the feature source shipped
 * to pilot machines stays byte-identical to the source under review in the pull request.
 * A pilot that tests different code from the one being merged is not a pilot.
 *
 * What lands in the log, all interleaved chronologically in `main.log` alongside the
 * updater output that is already written there:
 *
 *   - a session banner: app and Electron versions, OS, and the display topology,
 *     which changes are then tracked as monitors come and go;
 *   - renderer warnings and errors, renderer crashes, and hangs;
 *   - uncaught exceptions and unhandled rejections in the main process;
 *   - the Akhand Paatth scroll trace already produced by `scroll-debug.js`;
 *   - the settings that govern scrolling, logged whenever they change, so a trace can
 *     be read in the context of what the operator had configured at the time.
 *
 * Cost. The scroll trace records discrete deck decisions (seed, append, prepend, prune,
 * anchor compensation), not frames, so a busy minute produces tens of entries rather
 * than thousands. Those accumulate in the renderer's existing bounded ring buffer and
 * are drained in one batch every few seconds, so the render thread never performs I/O
 * and never crosses the process boundary per event. The main process writes
 * synchronously, which costs nothing at this volume and means a line survives a crash
 * that happens immediately after it -- precisely the case this log exists for.
 * `MAX_LOG_BYTES` bounds the result whatever happens.
 */
const electron = require('electron');
const log = require('electron-log');

/** How often the renderer's trace buffer is emptied. Batches I/O without losing detail. */
const DRAIN_INTERVAL_MS = 5000;

/**
 * Size at which `main.log` rotates to `main.old.log`, so disk use is bounded at twice
 * this. Generous next to the few kilobytes an hour this actually produces; the point is
 * that a runaway fault cannot fill a Gurdwara machine's disk.
 */
const MAX_LOG_BYTES = 8 * 1024 * 1024;

/** Electron's `console-message` levels: 0 verbose, 1 info, 2 warning, 3 error. */
const CONSOLE_LEVEL_WARNING = 2;
const CONSOLE_LEVEL_ERROR = 3;

/**
 * Stream errors that must never be logged, because logging is what raises them.
 *
 * `electron-log` mirrors every entry to stdout. When stdout is a pipe whose reader has
 * gone -- a terminal closed behind a launched app -- that write fails asynchronously with
 * `EPIPE`, which arrives as an uncaught exception, which `catchErrors` logs, which writes
 * to stdout again. The recursion saturates a core and rotates the log file every few
 * seconds until the app stops responding. Silencing the console transport in `start`
 * removes the usual source; this guard covers anything else that writes to a dead stream.
 */
const UNLOGGABLE_ERROR_CODES = ['EPIPE', 'EIO', 'ERR_STREAM_DESTROYED'];

/**
 * Longest renderer console message recorded verbatim.
 *
 * A renderer can print something unbounded -- a serialised store, a stack of stacks -- and
 * a diagnostics log that faithfully reproduces it is worse than useless: the fault it was
 * meant to capture scrolls out of the rotation. The head of a message is enough to
 * identify it.
 */
const MAX_MESSAGE_CHARS = 2000;

/**
 * Evaluated in each viewer renderer on every drain.
 *
 * Arming `__akhandDebug` here rather than in application code is what keeps the feature
 * source untouched; doing it on every pass also re-arms a renderer that has reloaded.
 * The buffer is drained destructively because on a pilot machine the log file is the
 * only consumer.
 */
const TRACE_PROBE = `(() => {
  window.__akhandDebug = true;
  const buffer = window.__akhandLog;
  return buffer && buffer.length ? buffer.splice(0, buffer.length) : [];
})()`;

/**
 * Evaluated in the controller renderer, which holds the settings the operator actually
 * edits; the two decks are mirrors fed over IPC and have no store of their own. Probing
 * the source keeps one settings timeline rather than two redundant ones that could
 * disagree mid-propagation.
 */
const SETTINGS_PROBE = `(() => {
  const store = window._GlobalState && window._GlobalState.default;
  if (!store) return null;
  const state = store.getState() || {};
  const user = state.userSettings || {};
  const viewer = state.viewerSettings || {};
  return {
    akhandpatt: user.akhandpatt,
    autoplay: user.autoplayToggle,
    speed: user.akhandpattScrollSpeed,
    gurbaniFontSize: user.gurbaniFontSize,
    akhandpattGurbaniFontSize: user.akhandpattGurbaniFontSize,
    verseSpacing: viewer.verseSpacing,
    lineSpacing: viewer.lineSpacing,
    larivaar: user.larivaar,
    translations: [user.content1Visibility, user.content2Visibility, user.content3Visibility],
  };
})()`;

/** Last settings signature seen, so only changes are logged. */
let lastSettings = null;

let drainTimer = null;

/**
 * Which surface a renderer is, in the operator's terms rather than Electron's. The
 * preview deck is a `<webview>` guest inside the controller window; the projection is a
 * window of its own showing the same document. Telling them apart is the first thing
 * anyone needs when reading a scroll trace, because they scroll in lock-step and a
 * fault usually shows in only one.
 */
function describe(contents) {
  if (contents.getType() === 'webview') {
    return 'preview';
  }
  const url = contents.getURL();
  if (url.includes('viewer.html')) {
    return 'projection';
  }
  if (url.includes('index.html')) {
    return 'controller';
  }
  return contents.getType();
}

function isViewer(contents) {
  return !contents.isDestroyed() && contents.getURL().includes('viewer.html');
}

function isController(contents) {
  return (
    !contents.isDestroyed() &&
    contents.getType() !== 'webview' &&
    contents.getURL().includes('index.html')
  );
}

function truncate(message) {
  const text = String(message);
  return text.length > MAX_MESSAGE_CHARS ? `${text.slice(0, MAX_MESSAGE_CHARS)}...` : text;
}

function logDisplays(screen) {
  const displays = screen.getAllDisplays();
  const summary = displays
    .map((d) => `${d.size.width}x${d.size.height}@${d.scaleFactor}x`)
    .join(', ');
  log.info(`[session] displays (${displays.length}): ${summary}`);
}

function drainTrace(contents) {
  const label = describe(contents);
  contents
    .executeJavaScript(TRACE_PROBE, true)
    .then((entries) => {
      (entries || []).forEach(({ t, event, ...detail }) => {
        log.info(`[scroll:${label}] +${t}ms ${event} ${JSON.stringify(detail)}`);
      });
    })
    .catch((err) => {
      // A renderer that is navigating, reloading or already gone rejects here. That is
      // routine rather than a fault, so it is kept below the file transport's level.
      log.debug(`[scroll:${label}] probe skipped: ${err.message}`);
    });
}

function drainSettings(contents) {
  contents
    .executeJavaScript(SETTINGS_PROBE, true)
    .then((settings) => {
      if (!settings) {
        return;
      }
      const signature = JSON.stringify(settings);
      if (lastSettings !== signature) {
        lastSettings = signature;
        log.info(`[settings] ${signature}`);
      }
    })
    .catch((err) => {
      log.debug(`[settings] probe skipped: ${err.message}`);
    });
}

function sweep(all) {
  all.forEach((contents) => {
    if (isViewer(contents)) {
      drainTrace(contents);
    } else if (isController(contents)) {
      drainSettings(contents);
    }
  });
}

function watch(contents) {
  contents.on('console-message', (event, level, message, line, sourceId) => {
    if (level < CONSOLE_LEVEL_WARNING) {
      return;
    }
    const write = level >= CONSOLE_LEVEL_ERROR ? log.error : log.warn;
    write(`[renderer:${describe(contents)}] ${truncate(message)} (${sourceId}:${line})`);
  });

  contents.on('render-process-gone', (event, details) => {
    log.error(
      `[renderer:${describe(contents)}] process gone: ${details.reason}` +
        ` (exitCode ${details.exitCode})`,
    );
  });

  contents.on('unresponsive', () => {
    log.warn(`[renderer:${describe(contents)}] unresponsive`);
  });

  contents.on('responsive', () => {
    log.info(`[renderer:${describe(contents)}] responsive again`);
  });
}

/**
 * Call once, after the app is ready. Safe to call twice.
 */
function start() {
  if (drainTimer) {
    return;
  }

  const { app, screen, webContents } = electron;

  // Two `electron-log` transports have to be off before anything else is installed,
  // because this module records renderer console output and both of them turn that
  // recording into a cycle:
  //
  //   - `ipc`, which in a development build broadcasts every main-process entry to every
  //     renderer, where it is printed. Recording that print emits another entry, which is
  //     broadcast again. Each pass adds a prefix, so the line doubles in length every few
  //     seconds until the app stops responding. Packaged builds disable this transport
  //     themselves, which is why only development runs ever saw it.
  //   - `console`, whose writes to a dead stdout raise the `EPIPE` guarded above, and
  //     which no one reads on a pilot machine anyway.
  //
  // The log file is the only consumer this module has, and it is untouched by either.
  log.transports.ipc.level = false;
  log.transports.console.level = false;
  log.transports.file.maxSize = MAX_LOG_BYTES;
  log.catchErrors({
    showDialog: false,
    onError: (error) => (UNLOGGABLE_ERROR_CODES.includes(error && error.code) ? false : undefined),
  });

  log.info(
    `[session] ${app.getName()} ${app.getVersion()} | electron ${process.versions.electron}` +
      ` | ${process.platform} ${process.arch}`,
  );
  logDisplays(screen);

  ['display-added', 'display-removed', 'display-metrics-changed'].forEach((event) => {
    screen.on(event, () => {
      log.info(`[session] ${event}`);
      logDisplays(screen);
    });
  });

  webContents.getAllWebContents().forEach(watch);
  app.on('web-contents-created', (event, contents) => watch(contents));

  drainTimer = setInterval(() => {
    sweep(webContents.getAllWebContents());
  }, DRAIN_INTERVAL_MS);

  app.on('will-quit', () => {
    clearInterval(drainTimer);
    drainTimer = null;
    log.info('[session] quitting');
  });
}

module.exports = { start };
