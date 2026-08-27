import * as protocol from './protocol';

/**
 * What the desktop tells the phone.
 *
 * Five places used to build their own payload and emit it, and none of them
 * knew what the others had already sent. That is why every one of them sent
 * `verseChange: false`: deciding between opening something and moving inside it
 * needs to know what the phone has open, and no single place knew. This module
 * keeps that one fact, so the call sites only have to say what is showing now.
 *
 * Nothing here throws. The link to the phone is an accessory to the operator's
 * screen, so a socket that has gone away must not interrupt the person driving
 * the projector.
 */

let lastShowing = null;

/**
 * Forget what the phone has open, so the next message re-opens it.
 *
 * Used when a session ends and when a socket reconnects, where the phone may
 * have been showing something else, or nothing, while the link was down.
 */
export const reset = () => {
  lastShowing = null;
};

const emit = (payload) => {
  const { socket } = window;
  if (!socket) {
    return false;
  }
  try {
    socket.emit(protocol.SYNC_EVENT, payload);
    return true;
  } catch (error) {
    // A dead socket must not take the operator's verse navigation down with it.
    return false;
  }
};

const openMessage = ({ type, id, verseId, homeVerseId, baniLength }) => {
  if (type === protocol.BANI) {
    return protocol.openBani({ baniId: id, verseId, baniLength });
  }
  if (type === protocol.CEREMONY) {
    return protocol.openCeremony({ ceremonyId: id, verseId });
  }
  return protocol.openShabad({ shabadId: id, verseId, homeVerseId });
};

const isOpen = (type, id) => !!lastShowing && lastShowing.type === type && lastShowing.id === id;

/**
 * Tell the phone which line is showing.
 *
 * Whether that opens something or moves within it is worked out here, from
 * whether the phone already has this Shabad, Bani or ceremony.
 *
 * `lastShowing` is recorded only once a message is actually away, so a line
 * selected while the socket was down is re-opened rather than sent as a move
 * into something the phone never received.
 *
 * @param {Object} showing What the desktop is displaying
 * @param {string} showing.type One of `SHABAD`, `BANI` or `CEREMONY`
 * @param {number} showing.id The open Shabad, Bani or ceremony
 * @param {number} showing.verseId The line to highlight
 * @param {number} [showing.homeVerseId] The home line, sent when opening
 * @param {string} [showing.baniLength] Which verses a Bani includes
 * @returns {boolean} Whether the message was sent
 */
export const showVerse = (showing) => {
  const { type, id } = showing;
  if (!id) {
    return false;
  }
  const payload = isOpen(type, id)
    ? protocol.moveToVerse({ type, id, verseId: showing.verseId })
    : openMessage(showing);
  const sent = emit(payload);
  if (sent) {
    lastShowing = showing;
  }
  return sent;
};

/**
 * Open what is showing again from scratch, whatever the phone had before.
 *
 * Sent when a phone is granted control, and after a reconnect. With no
 * argument it replays the last line broadcast, which is what a reconnect
 * wants: the phone may have missed everything sent while the link was down.
 *
 * An open costs the phone a refetch and a re-render, so it is not what an
 * ordinary verse move should send. After a reconnect it is the right price:
 * the desktop cannot know what the phone still has, or whether it is even the
 * same device, and an open is correct from any starting point.
 *
 * @param {Object} [showing] As for `showVerse`; defaults to the last sent
 * @returns {boolean} Whether the message was sent
 */
export const reopen = (showing) => {
  const replay = showing || lastShowing;
  if (!replay) {
    return false;
  }
  reset();
  return showVerse(replay);
};

/**
 * Send the desktop's font sizes so the phone's controls match.
 *
 * @param {Object} fontSizes `gurbani`, `translation`, `teeka`, `transliteration`
 * @returns {boolean} Whether the message was sent
 */
export const showSettings = (fontSizes) => emit(protocol.openSettings(fontSizes));

/**
 * Answer a phone that asked for control.
 *
 * @param {Object} args
 * @param {boolean} args.granted Whether the PIN was correct
 * @param {Object} [args.fontSizes] Sent on success so the phone opens in step
 * @returns {boolean} Whether the message was sent
 */
export const answerControlRequest = ({ granted, fontSizes }) =>
  emit(protocol.controlResponse({ granted, fontSizes }));
