import { broadcast, protocol } from '../../../common/sync';

const remote = require('@electron/remote');

const analytics = remote.getGlobal('analytics');

/**
 * What the desktop is showing, as a message a phone can open.
 *
 * Only reached when nothing has been broadcast yet this session; otherwise
 * `broadcast.reopen` replays what was actually sent, which is better because it
 * carries a Bani or ceremony line's cross-platform id.
 *
 * The mode flags decide which of the three to describe, not the ids. An id is
 * never cleared when its mode ends, so `sundarGutkaBaniId` still holds the last
 * Bani opened hours later, and reading it first would tell every phone that
 * connects for the rest of the session to open a Bani that closed long ago.
 *
 * No home line is sent. What the desktop holds is a position in the verse list,
 * not a verse, and the phone compares it against verse ids; sending the
 * position makes its home button throw. Left out, the phone uses the
 * highlighted line, which is what the operator is on.
 */
const currentlyShowing = ({
  activeShabadId,
  activeVerseId,
  ceremonyId,
  sundarGutkaBaniId,
  baniLength,
  isSundarGutkaBani,
  isCeremonyBani,
  savedCrossPlatformId,
}) => {
  if (isSundarGutkaBani && sundarGutkaBaniId) {
    return {
      type: protocol.BANI,
      id: sundarGutkaBaniId,
      verseId: savedCrossPlatformId,
      baniLength,
    };
  }
  if (isCeremonyBani && ceremonyId) {
    return {
      type: protocol.CEREMONY,
      id: ceremonyId,
      verseId: savedCrossPlatformId,
    };
  }
  if (activeShabadId) {
    return {
      type: protocol.SHABAD,
      id: activeShabadId,
      verseId: parseInt(activeVerseId, 10),
    };
  }
  return null;
};

/**
 * Answer a phone asking for control.
 *
 * Takes one object rather than a row of positional arguments. It used to take
 * nine, and the call site passed the PIN itself where the function expected the
 * result of checking it. Every PIN is a non-zero number, so every attempt was
 * treated as correct, and the reply carried the PIN back out to whoever asked.
 *
 * @param {Object} args
 * @param {boolean} args.isPinCorrect Whether the PIN the phone sent matched
 * @param {Object} args.fontSizes Sent on success so the phone opens in step
 * @param {Object} args.showing Navigator state, as read by `currentlyShowing`
 */
const handleRequestControl = ({ isPinCorrect, fontSizes, showing }) => {
  document.body.classList.toggle('controller-on', isPinCorrect);
  broadcast.answerControlRequest({ granted: isPinCorrect, fontSizes });

  if (isPinCorrect) {
    broadcast.reopen(currentlyShowing(showing));
  }

  analytics.trackEvent({
    category: 'controller',
    action: 'connection',
    label: 'controller_connection_attempt',
    value: isPinCorrect ? 'Connection Succesfull' : 'Connection Failed',
  });
};

export default handleRequestControl;
