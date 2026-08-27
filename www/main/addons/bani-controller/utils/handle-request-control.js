import { broadcast, protocol } from '../../../common/sync';

const remote = require('@electron/remote');

const analytics = remote.getGlobal('analytics');

/**
 * What the desktop is showing, as a message the phone can open.
 *
 * A phone that has just been granted control has nothing, so it needs an open
 * rather than a move. Where the desktop has already broadcast a line this
 * session, that is the better answer and the caller passes it through; this is
 * for the ordinary case where the operator opened a Shabad before anyone
 * connected, so nothing has been sent yet.
 *
 * For a Bani or a ceremony the phone indexes lines by cross-platform id, and
 * the desktop only knows one if the phone told it. Where it does not, the
 * highlight is left out and the phone opens at the first line, which is closer
 * to right than sending an id of the wrong kind.
 */
const currentlyShowing = ({
  activeShabadId,
  activeVerseId,
  homeVerse,
  ceremonyId,
  sundarGutkaBaniId,
  baniLength,
  savedCrossPlatformId,
}) => {
  if (sundarGutkaBaniId) {
    return {
      type: protocol.BANI,
      id: sundarGutkaBaniId,
      verseId: savedCrossPlatformId,
      baniLength,
    };
  }
  if (ceremonyId) {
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
      homeVerseId: parseInt(homeVerse, 10),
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
