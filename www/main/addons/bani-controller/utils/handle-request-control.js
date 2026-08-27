import { broadcast, protocol } from '../../../common/sync';

const remote = require('@electron/remote');

const analytics = remote.getGlobal('analytics');

/**
 * What the desktop is showing, as a message a phone can open.
 *
 * Only reached when nothing has been broadcast this session; otherwise
 * `broadcast.reopen` replays what was sent, which carries a Bani or ceremony
 * line's cross-platform id.
 *
 * The mode flags decide which of the three to describe. An id is never cleared
 * when its mode ends, so reading the ids would open a Bani that closed hours
 * ago. No home line is sent: the desktop holds a position in the verse list and
 * the phone matches against verse ids.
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
 * @param {Object} args `isPinCorrect`, `fontSizes`, and `showing` navigator
 *   state as read by `currentlyShowing`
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
