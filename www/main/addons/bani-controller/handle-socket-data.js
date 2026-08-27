import { handleRequestControl } from './utils';
import { changeFontSize } from '../../quick-tools-utils';
import { protocol } from '../../common/sync';

const remote = require('@electron/remote');

const analytics = remote.getGlobal('analytics');

/**
 * Act on a message from a phone.
 *
 * Takes one object rather than a row of positional arguments. It used to take
 * twenty-five, and one of them was passed in the wrong place: the PIN itself
 * went where the result of checking the PIN was expected. Grouping them by what
 * they are makes a name have to match, so the same slip cannot happen quietly.
 *
 * Anything this desktop sent is ignored. The relay echoes a message back to
 * whoever sent it, so without that check the desktop would act on its own
 * broadcasts.
 *
 * A message whose PIN does not match is answered rather than obeyed, which
 * returns the phone to its prompt. That reply reaches every device on the
 * namespace, so a PIN mistyped on a second phone sends the first one back to
 * its prompt too. That is a property of a relay with no addressing and cannot
 * be fixed from this end.
 *
 * @param {Object} args
 * @param {Object} args.socketData The message received
 * @param {number} args.adminPin The PIN this session issued
 * @param {Object} args.navigator Navigator state, read
 * @param {Object} args.actions Navigator actions, written
 * @param {Object} args.settings `fontSizes` and `baniLength`
 * @param {Function} args.changeActiveShabad Opens a Shabad at a verse
 * @param {Function} args.updatePane Points a pane at what is now open
 */
const handleSocketData = ({
  socketData,
  adminPin,
  navigator,
  actions,
  settings,
  changeActiveShabad,
  updatePane,
}) => {
  if (!socketData || !protocol.isRemote(socketData)) {
    return;
  }

  const {
    activeShabadId,
    activeVerseId,
    ceremonyId,
    sundarGutkaBaniId,
    isSundarGutkaBani,
    isCeremonyBani,
    isMiscSlide,
    miscSlideText,
    isMiscSlideGurmukhi,
    savedCrossPlatformId,
  } = navigator;

  const {
    setIsCeremonyBani,
    setIsSundarGutkaBani,
    setSundarGutkaBaniId,
    setCeremonyId,
    setIsMiscSlide,
    setMiscSlideText,
    setIsMiscSlideGurmukhi,
    setSavedCrossPlatformId,
  } = actions;

  const { fontSizes, baniLength } = settings;

  // Messages the desktop raised for itself did not come over the relay and
  // carry no PIN. Holding them to one would answer each with a refusal, and a
  // refusal reaches every device on the namespace, so a phone that was working
  // perfectly would be thrown back to its PIN prompt.
  const isPinCorrect = protocol.isLocal(socketData) || parseInt(socketData.pin, 10) === adminPin;

  const respondToControlRequest = () =>
    handleRequestControl({
      isPinCorrect,
      fontSizes,
      showing: {
        activeShabadId,
        activeVerseId,
        ceremonyId,
        sundarGutkaBaniId,
        baniLength,
        isSundarGutkaBani,
        isCeremonyBani,
        savedCrossPlatformId,
      },
    });

  const listenerActions = {
    [protocol.SHABAD]: (payload) => {
      const shabadId = parseInt(payload.shabadId, 10);
      const verseId = parseInt(payload.verseId, 10);

      changeActiveShabad(shabadId, verseId);
      analytics.trackEvent({
        category: 'controller',
        action: 'shabad',
        label: 'shabadId',
        value: shabadId,
      });
    },
    [protocol.TEXT]: (payload) => {
      if (!isMiscSlide) {
        setIsMiscSlide(true);
      }
      if (miscSlideText !== payload.text) {
        setMiscSlideText(payload.text);
      }
      if (isMiscSlideGurmukhi !== payload.isGurmukhi) {
        setIsMiscSlideGurmukhi(payload.isGurmukhi);
      }
      analytics.trackEvent({
        category: 'controller',
        action: 'send text',
        label: 'text',
        value: payload.text,
      });
    },
    [protocol.BANI]: (payload) => {
      const baniId = parseInt(payload.baniId, 10);
      const verseId = parseInt(payload.verseId, 10);
      // The viewer renders nothing but the misc slide while this is set, so
      // leaving it would silently swallow the request. The `shabad` handler is
      // covered by `changeActiveShabad`.
      if (isMiscSlide) {
        setIsMiscSlide(false);
      }
      if (isCeremonyBani) {
        setIsCeremonyBani(false);
      }

      if (!isSundarGutkaBani) {
        setIsSundarGutkaBani(true);
      }

      if (sundarGutkaBaniId !== baniId) {
        setSundarGutkaBaniId(baniId);
      }

      // A Bani or ceremony line is identified by its cross-platform id, which
      // is what `ShabadText` watches. It is cleared once applied, so this is
      // the phone's outstanding request rather than the last thing it ever
      // said: without that, re-picking a line the operator had moved away from
      // would write the same value and nothing would notice the change.
      if (verseId) {
        setSavedCrossPlatformId(verseId);
      }
      updatePane(protocol.BANI, baniId);
      analytics.trackEvent({
        category: 'controller',
        action: 'bani',
        label: 'baniId',
        value: baniId,
      });
    },
    [protocol.CEREMONY]: (payload) => {
      const ceremonyPayload = parseInt(payload.ceremonyId, 10);
      const verseId = parseInt(payload.verseId, 10);
      // See the `bani` handler above.
      if (isMiscSlide) {
        setIsMiscSlide(false);
      }
      if (!isCeremonyBani) {
        setIsCeremonyBani(true);
      }

      if (isSundarGutkaBani) {
        setIsSundarGutkaBani(false);
      }

      if (ceremonyId !== ceremonyPayload) {
        setCeremonyId(ceremonyPayload);
      }

      // See the `bani` handler above.
      if (verseId) {
        setSavedCrossPlatformId(verseId);
      }
      updatePane(protocol.CEREMONY, ceremonyPayload);
      analytics.trackEvent({
        category: 'controller',
        action: 'ceremony',
        label: 'ceremonyId',
        value: ceremonyPayload,
      });
    },
    [protocol.REQUEST_CONTROL]: respondToControlRequest,
    [protocol.SETTINGS]: (payload) => {
      const change = payload.settings;
      if (change && change.action === 'changeFontSize') {
        changeFontSize(change.target, change.value === 'plus');
        analytics.trackEvent({
          category: 'controller',
          action: 'settings',
          label: change.action,
          value: change.value,
        });
      }
    },
  };

  const act = isPinCorrect ? listenerActions[socketData.type] : respondToControlRequest;
  if (act) {
    act(socketData);
  }
};

export default handleSocketData;
