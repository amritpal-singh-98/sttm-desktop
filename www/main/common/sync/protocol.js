/**
 * The Bani Controller wire format.
 *
 * Everything travels on one socket.io event, `data`, with a `type` field. The
 * relay delivers each message to everyone in the namespace including the
 * sender, so both ends filter on `host`.
 *
 * The website ships separately and cannot be changed to suit the desktop, so
 * these builders record what it reads today, taken from `sttm-web` v1.19.0.
 */

export const DESKTOP_HOST = 'sttm-desktop';

/** Messages the desktop raises over local HTTP or IPC, which carry no PIN. */
export const LOCAL_HOST = 'local-ipc';

export const SYNC_EVENT = 'data';

export const SHABAD = 'shabad';
export const BANI = 'bani';
export const CEREMONY = 'ceremony';
export const SETTINGS = 'settings';
export const TEXT = 'text';
export const REQUEST_CONTROL = 'request-control';
export const RESPONSE_CONTROL = 'response-control';

// `shabadid` is read by web releases before v1.9 and duplicates `id`.

/**
 * The operator moved to another line of what the phone already has open.
 *
 * `verseChange: true` moves the phone's highlight instead of replacing what it
 * is showing (`WebController/index.js:153`, `Pankti.js:60`). `homeId` must be
 * absent: an older discriminator still tested alongside it (`Pankti.js:65`)
 * vetoes the move when that field is present. For a Bani or ceremony,
 * `verseId` is the cross-platform id the phone indexes lines by.
 */
export const moveToVerse = ({ type, id, verseId }) => ({
  host: DESKTOP_HOST,
  type,
  id,
  shabadid: id,
  highlight: verseId,
  verseChange: true,
});

/** A different Shabad is open, so the phone replaces what it is showing. */
export const openShabad = ({ shabadId, verseId, homeVerseId }) => ({
  host: DESKTOP_HOST,
  type: SHABAD,
  id: shabadId,
  shabadid: shabadId,
  highlight: verseId,
  homeId: homeVerseId,
  verseChange: false,
});

/**
 * A different Sundar Gutka Bani is open.
 *
 * `baniLength` decides which verses the phone fetches; without it the phone
 * defaults to `extralong` and the two ends disagree about which lines exist.
 */
export const openBani = ({ baniId, verseId, baniLength }) => ({
  host: DESKTOP_HOST,
  type: BANI,
  id: baniId,
  shabadid: baniId,
  highlight: verseId,
  baniLength,
  verseChange: false,
});

/** A different ceremony is open. */
export const openCeremony = ({ ceremonyId, verseId }) => ({
  host: DESKTOP_HOST,
  type: CEREMONY,
  id: ceremonyId,
  shabadid: ceremonyId,
  highlight: verseId,
  verseChange: false,
});

/** The desktop's font sizes, so the phone's controls can follow. */
export const settingsChanged = (fontSizes) => ({
  host: DESKTOP_HOST,
  type: SETTINGS,
  settings: { fontSizes },
});

/**
 * The answer to a phone asking for control.
 *
 * This reaches every device on the namespace, so it must never carry the PIN.
 */
export const controlResponse = ({ granted, fontSizes }) => ({
  host: DESKTOP_HOST,
  type: RESPONSE_CONTROL,
  success: granted,
  settings: { fontSizes },
});

/** Whether to act on a message, rather than ignore this desktop's own echo. */
export const isFromElsewhere = (payload) => !!payload && payload.host !== DESKTOP_HOST;

/** Whether this desktop raised the message itself, over local HTTP or IPC. */
export const isLocal = (payload) => !!payload && payload.host === LOCAL_HOST;
