/**
 * The Bani Controller wire protocol.
 *
 * The desktop and the phone talk over a socket.io namespace that the sync API
 * hands out as a six letter code. Everything travels on one event, `data`, and
 * a `type` field says what the message is. Both ends ignore messages carrying
 * their own `host`, because the relay echoes a message back to its sender as
 * well as forwarding it.
 *
 * The website ships on its own schedule, so the desktop cannot change what the
 * phone understands. These builders are the record of what the phone reads
 * today, in one place, so that changing the protocol is a deliberate edit here
 * rather than a stray change at one of the call sites. Field names and types
 * below were read from `sttm-web` at v1.19.0.
 */

export const DESKTOP_HOST = 'sttm-desktop';
export const WEB_HOST = 'sttm-web';

/**
 * Messages the desktop raises for itself, over IPC rather than the relay.
 *
 * `app.js` forwards its local HTTP endpoint and its own IPC channel onto the
 * same handler the phone's messages reach. They carry no PIN, because they did
 * not come over the relay and nothing about them is remote.
 */
export const LOCAL_HOST = 'local-ipc';

/** Every message, both directions, travels on this one socket.io event. */
export const SYNC_EVENT = 'data';

export const SHABAD = 'shabad';
export const BANI = 'bani';
export const CEREMONY = 'ceremony';
export const SETTINGS = 'settings';
export const TEXT = 'text';
export const REQUEST_CONTROL = 'request-control';
export const RESPONSE_CONTROL = 'response-control';

/**
 * `verseChange` tells the phone whether a message replaces what it is showing
 * or moves within it, and the phone does the opposite thing for each value:
 *
 *   false - replace. It drops the open Shabad and treats the message as a new
 *           selection: `setState({ searchData: data, shabadData: null })` in
 *           `WebController/index.js`.
 *   true  - move. It moves its highlight to `highlight` and scrolls to it, in
 *           `WebController/Pankti.js`.
 *
 * Sending `false` for a verse move therefore unmounts the list of lines the
 * reader is tapping, which is why the controller appears to stop working as
 * soon as the operator touches the desktop.
 *
 * `homeId` has to be absent from a move. Before `verseChange` existed the phone
 * told the two cases apart by whether `homeId` was present, and that older test
 * is still there next to the newer one:
 *
 *     !data.homeId && this.setState({ highlightId: data.highlight, ... })
 *
 * Both have to pass for the highlight to move, so a move carries no `homeId`.
 * An open still carries it: that is how the phone knows which line is home.
 */
const move = (type, id, verseId) => ({
  host: DESKTOP_HOST,
  type,
  id,
  shabadid: id, // @deprecated, read by web releases before v1.9
  highlight: verseId,
  verseChange: true,
});

/**
 * The operator moved to another line of what the phone already has open.
 *
 * @param {Object} args
 * @param {string} args.type One of `SHABAD`, `BANI` or `CEREMONY`
 * @param {number} args.id The open Shabad, Bani or ceremony
 * @param {number} args.verseId The line to highlight. For a Bani or a ceremony
 *   this is the cross-platform id, which is what the phone indexes them by.
 * @returns {Object} The payload to emit
 */
export const moveToVerse = ({ type, id, verseId }) => move(type, id, verseId);

/**
 * A different Shabad is open. The phone replaces what it is showing.
 *
 * @param {Object} args
 * @param {number} args.shabadId The Shabad now open
 * @param {number} args.verseId The line to highlight
 * @param {number} args.homeVerseId The line the phone marks as home
 * @returns {Object} The payload to emit
 */
export const openShabad = ({ shabadId, verseId, homeVerseId }) => ({
  host: DESKTOP_HOST,
  type: SHABAD,
  id: shabadId,
  shabadid: shabadId, // @deprecated, read by web releases before v1.9
  highlight: verseId,
  homeId: homeVerseId,
  verseChange: false,
});

/**
 * A different Sundar Gutka Bani is open.
 *
 * `baniLength` matters because the phone fetches the Bani itself and has to
 * select the same verses the desktop did; without it the phone defaults to
 * `extralong` and the two ends disagree about which lines exist.
 *
 * @param {Object} args
 * @param {number} args.baniId The Bani now open
 * @param {number} args.verseId Cross-platform id of the line to highlight
 * @param {string} args.baniLength `short`, `medium`, `long` or `extralong`
 * @returns {Object} The payload to emit
 */
export const openBani = ({ baniId, verseId, baniLength }) => ({
  host: DESKTOP_HOST,
  type: BANI,
  id: baniId,
  shabadid: baniId, // @deprecated, read by web releases before v1.9
  highlight: verseId,
  baniLength,
  verseChange: false,
});

/**
 * A different ceremony is open.
 *
 * @param {Object} args
 * @param {number} args.ceremonyId The ceremony now open
 * @param {number} args.verseId Cross-platform id of the line to highlight
 * @returns {Object} The payload to emit
 */
export const openCeremony = ({ ceremonyId, verseId }) => ({
  host: DESKTOP_HOST,
  type: CEREMONY,
  id: ceremonyId,
  shabadid: ceremonyId, // @deprecated, read by web releases before v1.9
  highlight: verseId,
  verseChange: false,
});

/**
 * The font sizes changed on the desktop, so the phone's sliders can follow.
 *
 * @param {Object} fontSizes `gurbani`, `translation`, `teeka`, `transliteration`
 * @returns {Object} The payload to emit
 */
export const openSettings = (fontSizes) => ({
  host: DESKTOP_HOST,
  type: SETTINGS,
  settings: { fontSizes },
});

/**
 * The answer to a phone asking for control.
 *
 * `success` is the only field the phone tests, and it decides between showing
 * the controls and returning to the PIN prompt. It carries no more than that:
 * this reply reaches every device on the namespace, so putting the PIN in it
 * would hand the PIN to whoever guessed the code.
 *
 * @param {Object} args
 * @param {boolean} args.granted Whether the PIN was correct
 * @param {Object} [args.fontSizes] Sent on success so the phone opens in step
 * @returns {Object} The payload to emit
 */
export const controlResponse = ({ granted, fontSizes }) => ({
  host: DESKTOP_HOST,
  type: RESPONSE_CONTROL,
  success: granted,
  settings: { fontSizes },
});

/**
 * Whether a message came from somewhere other than this desktop.
 *
 * The relay echoes a message back to its sender, so without this a desktop
 * would act on its own broadcasts.
 *
 * @param {Object} payload A received message
 * @returns {boolean} True when another device sent it
 */
export const isRemote = (payload) => !!payload && payload.host !== DESKTOP_HOST;

/**
 * Whether a message came from this machine rather than over the relay.
 *
 * These carry no PIN and must not be held to one: answering them with a refusal
 * would tell every phone on the namespace that its own PIN had failed.
 *
 * @param {Object} payload A received message
 * @returns {boolean} True when the desktop raised it locally
 */
export const isLocal = (payload) => !!payload && payload.host === LOCAL_HOST;
