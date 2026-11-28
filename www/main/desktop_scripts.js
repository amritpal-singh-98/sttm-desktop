const { ipcRenderer } = require('electron');
const electron = require('electron');
const extract = require('extract-zip');
const fs = require('fs');
const isOnline = require('is-online');
const path = require('path');
const request = require('request');
const remote = require('@electron/remote');
const moment = require('moment');
const Noty = require('noty');
const tingle = require('../assets/js/vendor/tingle');

const { isUnsupportedWindow } = remote.require('./app');
const { i18n } = require('./common/i18n');
const { downloadFile } = require('./common/download-file');

const ipc = electron.ipcRenderer;
const userDataPath = remote.app.getPath('userData');
const database = {
  realm: {
    dbCompressedName: 'sttmdesktop-evergreen-v2.zip',
    dbName: 'sttmdesktop-evergreen-v2.realm',
    dbSchema: 'realm-schema-evergreen.json',
    md5: 'sttmdesktop-evergreen-v2.md5',
  },
};

const aiTranslationsDB = {
  dbCompressedName: 'ai-translations.zip',
  dbName: 'ai-translations.db',
  md5: 'ai-translations.md5',
};

const dbPlatform = 'realm';
const dbSchemaPath = (schemaPath) =>
  !database[dbPlatform].dbSchema || path.resolve(schemaPath, database[dbPlatform].dbSchema);

const dbPath = path.resolve(userDataPath, database[dbPlatform].dbName);
const dbSchema = dbSchemaPath(userDataPath);
const newDBFolder = path.resolve(userDataPath, 'new-db');
const newDBPath = path.resolve(newDBFolder, database[dbPlatform].dbName);
const newDBSchema = dbSchemaPath(newDBFolder);

const { store } = remote.require('./app');

// schemaVersion from a realm schema file, or null if it can't be read. Read with fs
// rather than require, which would return a cached copy.
const getSchemaVersion = (schemaPath) => {
  try {
    return JSON.parse(fs.readFileSync(schemaPath, 'utf8')).schemaVersion;
  } catch (err) {
    return null;
  }
};

const DB_URL = 'https://banidb.blob.core.windows.net/database';
// A download that receives nothing for this long is abandoned
const DOWNLOAD_IDLE_TIMEOUT = 30 * 1000;
// How long to wait before trying again when there is no database
const DOWNLOAD_RETRY_DELAY = 30 * 1000;

const POLLING_INTERVAL = 120 * 60000; // poll for new notifications every 2hrs.

function windowAction(e) {
  const win = remote.getCurrentWindow();
  const el = e.currentTarget;
  switch (el.dataset.windowAction) {
    case 'minimize':
      win.minimize();
      break;
    case 'max-restore':
      if (win.isMaximized()) {
        win.unmaximize();
        document.body.classList.remove('maximized');
      } else {
        win.maximize();
        document.body.classList.add('maximized');
      }
      break;
    case 'close':
      win.close();
      break;
    default:
      break;
  }
}

function addBadgeToNotification(msg) {
  if (msg && msg.length > 0) {
    document.getElementById('notifications-icon').classList.add('badge');
  }
}

function checkForNotifcations() {
  let timeStamp = store.get('userPrefs.notification-timestamp');
  if (timeStamp) {
    global.core.menu.getNotifications(timeStamp, global.core.menu.showNotificationsModal);
  } else {
    const currentTime = moment().format('YYYY-MM-DD HH:mm:ss');
    store.set('userPrefs.notification-timestamp', currentTime);
  }

  setInterval(() => {
    timeStamp = store.get('userPrefs.notification-timestamp');
    global.core.menu.getNotifications(timeStamp, addBadgeToNotification);
  }, POLLING_INTERVAL);
}

module.exports = {
  ipc,
  store,

  getRealmDBLastModified() {
    try {
      if (fs.existsSync(dbPath)) {
        const stats = fs.statSync(dbPath);
        const lastModified = new Date(stats.mtime);
        const formattedDate = moment(lastModified).format('LL');
        return formattedDate;
      }
      return null;
    } catch (error) {
      return null;
    }
  },

  init() {
    // A database with a new schema version is only put in place at launch, before
    // anything has the realm file open
    this.installPendingDB();

    // Initialize DB right away if it exists
    if (
      fs.existsSync(dbPath) &&
      fs.statSync(dbPath).size > 0 &&
      (dbPlatform !== 'realm' || fs.existsSync(dbSchema))
    ) {
      this.initDB();
      // Check if there's a newer version
      this.downloadLatestDB();
    } else {
      // Download the DB
      this.downloadLatestDB(true);
    }
    this.downloadAiTranslationsDB();

    checkForNotifcations();

    if (isUnsupportedWindow) {
      const modal = new tingle.Modal({
        stickyFooter: false,
        closeMethods: ['overlay', 'button', 'escape'],
      });

      modal.setContent(`<h1 class="model-title">${i18n.t('UNSUPPORT_OS')}</h1>`);
      modal.open();
    }
  },

  // Puts a database that was downloaded with a new schema version (see downloadLatestDB)
  // in place. Runs at launch, while nothing has the current realm file open.
  installPendingDB() {
    const pendingDBHash = store.get('pendingDBHash');
    if (!pendingDBHash) return;

    try {
      if (fs.existsSync(newDBPath) && (dbPlatform !== 'realm' || fs.existsSync(newDBSchema))) {
        fs.renameSync(newDBPath, dbPath);
        if (dbPlatform === 'realm') {
          fs.renameSync(newDBSchema, dbSchema);
        }
        store.set('curDBHash', pendingDBHash);
      }
    } catch (err) {
      /* eslint-disable-next-line no-console */
      console.log(`Could not install downloaded database: ${err}`);
    }
    // If the files were missing or could not be moved, the download is tried again
    store.delete('pendingDBHash');
  },

  downloadLatestDB(force = false) {
    // Without a usable database (force) the search can't work, so the search bar shows
    // the download and waits for it. An update downloads in the background and leaves
    // the search working on the database it has.
    localStorage.setItem('isDbDownloaded', !force);
    const win = remote.getCurrentWindow();
    const showProgress = (percent) => {
      if (typeof percent !== 'number') return;
      win.setProgressBar(percent >= 1 ? -1 : percent);
      if (force) {
        ipcRenderer.emit('database-progress', JSON.stringify({ percent }));
      }
    };
    // Without a database the app is no use, so the search bar says why and it keeps
    // trying. An update that was found but didn't download is mentioned once, and
    // tried again at the next launch.
    const failed = (err, updateFound = false) => {
      /* eslint-disable-next-line no-console */
      console.log(`Could not download database: ${err}`);
      win.setProgressBar(-1);
      if (force) {
        ipcRenderer.emit('database-progress', JSON.stringify({ percent: 0, failed: true }));
        setTimeout(() => module.exports.downloadLatestDB(true), DOWNLOAD_RETRY_DELAY);
      } else if (updateFound) {
        store.set('dbUpdateWaiting', true);
        new Noty({ type: 'info', text: i18n.t('DATABASE.UPDATE_FAILED'), timeout: 10000 }).show();
      }
    };

    isOnline().then((online) => {
      if (!online) {
        failed(new Error('offline'));
        return;
      }
      request(
        { url: `${DB_URL}/${database[dbPlatform].md5}`, timeout: DOWNLOAD_IDLE_TIMEOUT },
        (error, response, newestDBHash) => {
          if (error || response.statusCode !== 200) {
            failed(error || new Error(`md5 answered ${response.statusCode}`));
            return;
          }
          if (!force && store.get('curDBHash') === newestDBHash) {
            store.delete('dbUpdateWaiting');
            return;
          }

          const dbCompressed = path.resolve(userDataPath, database[dbPlatform].dbCompressedName);
          downloadFile(`${DB_URL}/${database[dbPlatform].dbCompressedName}`, dbCompressed, {
            idleTimeout: DOWNLOAD_IDLE_TIMEOUT,
            onProgress: (state) => showProgress(state.percent),
          })
            .then(() => extract(dbCompressed, { dir: newDBFolder }))
            .then(() => {
              fs.rmSync(dbCompressed, { force: true });
              store.delete('dbUpdateWaiting');
              module.exports.installDownloadedDB(newestDBHash);
              showProgress(1);
            })
            .catch((err) => {
              fs.rm(dbCompressed, { force: true }, () => {});
              failed(err, true);
            });
        },
      );
    });
  },

  // Puts the database that downloadLatestDB extracted into new-db in place
  installDownloadedDB(newestDBHash) {
    fs.chmodSync(newDBPath, '755');

    // The open database keeps using the schema it was opened with, so a new schema
    // version only works after a restart. Keep the new files in new-db and put them
    // in place on the next launch.
    const curSchemaVersion = getSchemaVersion(dbSchema);
    if (
      fs.existsSync(dbPath) &&
      curSchemaVersion !== null &&
      curSchemaVersion !== getSchemaVersion(newDBSchema)
    ) {
      store.set('pendingDBHash', newestDBHash);
      ipcRenderer.send('database-update-pending');
      return;
    }

    // Replace current DB file with new version
    fs.renameSync(newDBPath, dbPath);
    if (dbPlatform === 'realm') {
      fs.renameSync(newDBSchema, dbSchema);
    }
    // Save the hash for comparison next time
    store.set('curDBHash', newestDBHash);
    store.delete('pendingDBHash');
    localStorage.setItem('isDbDownloaded', true);
    module.exports.initDB();
    // Delete old DBs
    // TODO: Update to check if directory and use fs.rmdir
    // TODO: Add sttmdesktop.realm.management
    const oldDBs = ['data.db', 'sttmdesktop.realm', 'sttmdesktop.realm.lock'];
    oldDBs.forEach((oldDB) => {
      const oldDBPath = path.resolve(userDataPath, oldDB);
      fs.access(oldDBPath, (err) => {
        if (!err) {
          fs.unlink(oldDBPath, (err1) => {
            if (err1) {
              // eslint-disable-next-line no-console
              console.log(`Could not delete old database ${oldDB}: ${err1}`);
            }
          });
        }
      });
    });
  },

  // Downloads the AI translations database (PSS) into userData when it is missing or
  // its md5 on the server has changed. Each version is saved under its own name
  // (ai-translations-<md5>.db) because sqlite keeps the current file open in every
  // window that shows a translation, and Windows can't replace an open file.
  downloadAiTranslationsDB() {
    const curFile = store.get('aiTranslationsFile');
    const curFileExists = !!curFile && fs.existsSync(path.resolve(userDataPath, curFile));

    // Remove versions left behind by earlier updates
    fs.readdir(userDataPath, (readErr, files) => {
      if (readErr) return;
      files
        .filter((file) => /^ai-translations-.+\.db$/.test(file) && file !== curFile)
        .forEach((file) => fs.unlink(path.resolve(userDataPath, file), () => {}));
    });

    isOnline().then((online) => {
      if (!online) return;
      request(
        `https://banidb.blob.core.windows.net/database/${aiTranslationsDB.md5}`,
        (error, response, newestHash) => {
          if (error || response.statusCode !== 200) return;
          if (curFileExists && store.get('aiTranslationsHash') === newestHash) return;

          const hashMatch = newestHash.match(/[a-f0-9]{32}/i);
          const newFile = `ai-translations-${hashMatch ? hashMatch[0] : Date.now()}.db`;
          const dbCompressed = path.resolve(userDataPath, aiTranslationsDB.dbCompressedName);
          const extractFolder = path.resolve(userDataPath, 'new-ai-translations');
          let downloaded = false;

          request(
            `https://banidb.blob.core.windows.net/database/${aiTranslationsDB.dbCompressedName}`,
          )
            .on('response', (zipResponse) => {
              downloaded = zipResponse.statusCode === 200;
            })
            .on('error', (err) => {
              /* eslint-disable-next-line no-console */
              console.log(`Could not download AI translations: ${err}`);
            })
            .pipe(fs.createWriteStream(dbCompressed))
            .on('finish', () => {
              if (!downloaded) {
                fs.rm(dbCompressed, { force: true }, () => {});
                return;
              }
              extract(dbCompressed, { dir: extractFolder })
                .then(() => {
                  fs.renameSync(
                    path.resolve(extractFolder, aiTranslationsDB.dbName),
                    path.resolve(userDataPath, newFile),
                  );
                  store.set('aiTranslationsFile', newFile);
                  // Save the hash for comparison next time
                  store.set('aiTranslationsHash', newestHash);
                  // Windows reopen the new file on their next lookup; the old one is
                  // removed on the next launch, once nothing has it open
                  ipcRenderer.send('ai-translations-updated');
                })
                .catch((err) => {
                  /* eslint-disable-next-line no-console */
                  console.log(`Could not install AI translations: ${err}`);
                })
                .finally(() => {
                  fs.rm(dbCompressed, { force: true }, () => {});
                  fs.rm(extractFolder, { recursive: true, force: true }, () => {});
                });
            });
        },
      );
    });
  },

  initDB() {
    // dbSchema = dbSchemaPath(userDataPath);
    // newDBSchema = dbSchemaPath(newDBFolder);
  },

  updateSettings() {
    if (global.webview) global.webview.send('update-settings');
    if (global.platform) global.platform.ipc.send('update-settings');
  },

  updateNotificationsTimestamp(time) {
    store.setUserPref('notification-timestamp', time);
  },
};

const $titleButtons = document.querySelectorAll('#titlebar .controls a');
Array.from($titleButtons).forEach((el) => {
  el.addEventListener('click', (e) => windowAction(e));
});

const $minimize = document.querySelectorAll('.navigator-header .toggle-minimize');
const $minimizeIcons = document.querySelectorAll('.navigator-header .toggle-minimize i');

if ($minimize) {
  Array.prototype.forEach.call($minimize, (minimize) => {
    minimize.addEventListener('click', () => {
      Array.prototype.forEach.call($minimizeIcons, (element) => {
        element.classList.toggle('disabled');
      });
      document.getElementById('navigator').classList.toggle('minimized');
      if (global.webview) global.webview.send('navigator-toggled');
    });
  });
}
