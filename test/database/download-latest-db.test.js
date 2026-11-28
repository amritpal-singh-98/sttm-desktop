/**
 * @jest-environment jsdom
 */

/**
 * What the app does when the Gurbani database download fails.
 *
 * Without a database the search can't work, so the search bar shows the
 * download, says when it fails, and the app keeps trying until it has one. With
 * a database, an update downloads in the background: it must never take the
 * search away. If it fails, the operator hears about it once, and it waits for
 * the next launch rather than downloading 67 MB over and over on a poor
 * connection.
 */
const mockWin = { setProgressBar: jest.fn() };
const mockStore = { get: jest.fn(), set: jest.fn(), delete: jest.fn() };

jest.mock('electron', () => ({ ipcRenderer: { emit: jest.fn(), send: jest.fn() } }));
jest.mock('@electron/remote', () => ({
  // eslint-disable-next-line global-require
  app: { getPath: () => require('os').tmpdir() },
  getCurrentWindow: () => mockWin,
  require: () => ({ isUnsupportedWindow: false, store: mockStore, i18n: { t: (key) => key } }),
}));
jest.mock('../../www/assets/js/vendor/tingle', () => ({}));
jest.mock('is-online', () => jest.fn());
jest.mock('request', () => jest.fn());
jest.mock('extract-zip', () => jest.fn());
jest.mock('noty', () => jest.fn(() => ({ show: () => {} })));
jest.mock('../../www/main/common/download-file', () => ({ downloadFile: jest.fn() }));

const { ipcRenderer } = require('electron');
const isOnline = require('is-online');
const Noty = require('noty');
const extract = require('extract-zip');
const request = require('request');
const { downloadFile } = require('../../www/main/common/download-file');
const platform = require('../../www/main/desktop_scripts');

const RETRY_DELAY = 30 * 1000;
const searchBarUpdates = () =>
  ipcRenderer.emit.mock.calls.filter(([channel]) => channel === 'database-progress');

const settle = async () => {
  for (let i = 0; i < 20; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await Promise.resolve();
  }
};

const stalledDownload = () =>
  downloadFile.mockImplementation((url, dest, { onProgress }) => {
    onProgress({ percent: 0.93 });
    return Promise.reject(new Error('ESOCKETTIMEDOUT'));
  });

beforeEach(() => {
  jest.useFakeTimers();
  isOnline.mockResolvedValue(true);
  request.mockImplementation((options, callback) =>
    callback(null, { statusCode: 200 }, 'new-hash'),
  );
  mockStore.get.mockImplementation((key) => (key === 'curDBHash' ? 'old-hash' : undefined));
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => jest.useRealTimers());

describe('downloading the database when there is none', () => {
  it('shows the download in the search bar, then that it failed', async () => {
    stalledDownload();
    platform.downloadLatestDB(true);
    await settle();
    expect(searchBarUpdates().map(([, data]) => JSON.parse(data))).toEqual([
      { percent: 0.93 },
      { percent: 0, failed: true },
    ]);
    expect(Noty).not.toHaveBeenCalled();
  });

  it('tries again after a stalled download', async () => {
    stalledDownload();
    platform.downloadLatestDB(true);
    await settle();
    expect(downloadFile).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(RETRY_DELAY);
    await settle();
    expect(downloadFile).toHaveBeenCalledTimes(2);
  });

  it('tries again when it starts offline, such as behind a Wi-Fi login page', async () => {
    isOnline.mockResolvedValueOnce(false);
    stalledDownload();
    platform.downloadLatestDB(true);
    await settle();
    expect(downloadFile).not.toHaveBeenCalled();

    jest.advanceTimersByTime(RETRY_DELAY);
    await settle();
    expect(downloadFile).toHaveBeenCalledTimes(1);
  });

  it('tries again when the version check fails', async () => {
    request.mockImplementationOnce((options, callback) => callback(new Error('ETIMEDOUT')));
    stalledDownload();
    platform.downloadLatestDB(true);
    await settle();
    expect(downloadFile).not.toHaveBeenCalled();

    jest.advanceTimersByTime(RETRY_DELAY);
    await settle();
    expect(downloadFile).toHaveBeenCalledTimes(1);
  });
});

describe('updating a database the app already has', () => {
  it('leaves the search bar alone', async () => {
    stalledDownload();
    platform.downloadLatestDB();
    await settle();
    expect(downloadFile).toHaveBeenCalledTimes(1);
    expect(searchBarUpdates()).toEqual([]);
  });

  it('tells the operator once when an update fails to download', async () => {
    stalledDownload();
    platform.downloadLatestDB();
    await settle();
    expect(Noty).toHaveBeenCalledTimes(1);
    expect(Noty.mock.calls[0][0].text).toBe('DATABASE.UPDATE_FAILED');
    expect(mockStore.set).toHaveBeenCalledWith('dbUpdateWaiting', true);
  });

  it('says nothing when it could not check for an update', async () => {
    request.mockImplementationOnce((options, callback) => callback(new Error('ETIMEDOUT')));
    platform.downloadLatestDB();
    await settle();
    expect(Noty).not.toHaveBeenCalled();
    expect(mockStore.set).not.toHaveBeenCalledWith('dbUpdateWaiting', true);
  });

  it('stops saying an update is waiting once one downloads', async () => {
    downloadFile.mockResolvedValue();
    extract.mockResolvedValue();
    const install = jest.spyOn(platform, 'installDownloadedDB').mockImplementation(() => {});
    platform.downloadLatestDB();
    await settle();
    expect(install).toHaveBeenCalledWith('new-hash');
    expect(mockStore.delete).toHaveBeenCalledWith('dbUpdateWaiting');
    expect(Noty).not.toHaveBeenCalled();
    install.mockRestore();
  });

  it('waits for the next launch after a failure', async () => {
    stalledDownload();
    platform.downloadLatestDB();
    await settle();
    jest.advanceTimersByTime(10 * RETRY_DELAY);
    await settle();
    expect(downloadFile).toHaveBeenCalledTimes(1);
  });

  it('downloads nothing when it is already up to date', async () => {
    mockStore.get.mockImplementation((key) => (key === 'curDBHash' ? 'new-hash' : undefined));
    platform.downloadLatestDB();
    await settle();
    expect(downloadFile).not.toHaveBeenCalled();
    expect(mockStore.delete).toHaveBeenCalledWith('dbUpdateWaiting');
  });
});
