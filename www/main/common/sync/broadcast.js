import * as protocol from './protocol';

/**
 * What the desktop tells the phone.
 *
 * Five places used to build their own payload, and none knew what the others
 * had sent, so none could tell opening something from moving inside it. That
 * one fact lives here.
 *
 * Nothing throws: a socket that has gone away must not interrupt the operator.
 */

let lastBroadcast = null;

/** Forget what the phone has, so the next message opens it again. */
export const reset = () => {
  lastBroadcast = null;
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
    return false;
  }
};

const buildOpen = ({ type, id, verseId, homeVerseId, baniLength }) => {
  if (type === protocol.BANI) {
    return protocol.openBani({ baniId: id, verseId, baniLength });
  }
  if (type === protocol.CEREMONY) {
    return protocol.openCeremony({ ceremonyId: id, verseId });
  }
  return protocol.openShabad({ shabadId: id, verseId, homeVerseId });
};

// `baniLength` is part of identity because it decides which verses the phone
// fetches, and a move carries only the highlight, so nothing would correct it.
const isOpenOnPhone = (type, id, baniLength) =>
  !!lastBroadcast &&
  lastBroadcast.type === type &&
  lastBroadcast.id === id &&
  (type !== protocol.BANI || lastBroadcast.baniLength === baniLength);

/**
 * Tell the phone which line is showing, opening or moving as appropriate.
 *
 * @param {Object} showing `type`, `id`, `verseId`, and when opening
 *   `homeVerseId` or `baniLength`
 * @returns {boolean} Whether the message was sent
 */
export const showVerse = (showing) => {
  const { type, id, verseId, baniLength } = showing;
  if (!id) {
    return false;
  }
  const moving = isOpenOnPhone(type, id, baniLength);
  // A move is nothing but a highlight, so one without a line would tell the
  // phone to clear its own. An open without one starts at the first line.
  if (moving && !verseId) {
    return false;
  }
  const sent = emit(moving ? protocol.moveToVerse({ type, id, verseId }) : buildOpen(showing));
  if (sent) {
    // Only on success, so a line picked while the socket was down is opened
    // rather than sent as a move into something the phone never received.
    lastBroadcast = showing;
  }
  return sent;
};

/**
 * Open what is showing from scratch, whatever the phone had before.
 *
 * Sent on a grant and after a reconnect. What was last broadcast is preferred
 * because it is the only record carrying a Bani or ceremony line's
 * cross-platform id; `fallback` covers a session that has sent nothing yet.
 *
 * @param {Object} [fallback] As for `showVerse`
 * @returns {boolean} Whether the message was sent
 */
export const reopen = (fallback) => {
  const replay = lastBroadcast || fallback;
  if (!replay) {
    return false;
  }
  reset();
  return showVerse(replay);
};

export const showSettings = (fontSizes) => emit(protocol.settingsChanged(fontSizes));

export const answerControlRequest = ({ granted, fontSizes }) =>
  emit(protocol.controlResponse({ granted, fontSizes }));
