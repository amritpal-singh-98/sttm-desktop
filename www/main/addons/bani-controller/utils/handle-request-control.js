import { broadcast, protocol } from '../../../common/sync';

const remote = require('@electron/remote');

const analytics = remote.getGlobal('analytics');

/**
 * What the desktop is showing, as a message a phone can open.
 *
 * Only reached when nothing has been broadcast this session; otherwise
 * `broadcast.reopen` replays what was sent, which is better because it carries
 * a Bani or ceremony line's cross-platform id.
 *
 * The mode flags decide which of the three to describe. An id is never cleared
 * when its mode ends, so reading the ids would open a Bani that closed hours
 * ago.
 *
 * A Bani or ceremony carries no line. The phone names those by a cross-platform
 * id, and the navigator does not hold one: only the pane that rendered the
 * verses does, and it puts it on the wire itself the moment the operator moves.
 * Left out, the phone opens at the first line, which is where a Bani starts.
 * The same goes for the home line of a Shabad, which the desktop keeps as a
 * position in the verse list while the phone matches against verse ids.
 */
const currentlyShowing = ({
  activeShabadId,
  activeVerseId,
  ceremonyId,
  sundarGutkaBaniId,
  baniLength,
  isSundarGutkaBani,
  isCeremonyBani,
}) => {
  if (isSundarGutkaBani && sundarGutkaBaniId) {
    return { type: protocol.BANI, id: sundarGutkaBaniId, baniLength };
  }
  if (isCeremonyBani && ceremonyId) {
    return { type: protocol.CEREMONY, id: ceremonyId };
  }
  if (activeShabadId) {
    return { type: protocol.SHABAD, id: activeShabadId, verseId: parseInt(activeVerseId, 10) };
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
