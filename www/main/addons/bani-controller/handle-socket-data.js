import { handleRequestControl } from './utils';
import { changeFontSize } from '../../quick-tools-utils';
import { protocol } from '../../common/sync';

const remote = require('@electron/remote');

const analytics = remote.getGlobal('analytics');

/**
 * Act on a message from a phone, or one the desktop raised locally.
 *
 * A message whose PIN does not match is answered rather than obeyed, which
 * returns the phone to its prompt. That reply reaches every device on the
 * namespace, so a PIN mistyped on a second phone sends the first one back to
 * its prompt too: a property of a relay with no addressing, not fixable here.
 *
 * @param {Object} args `socketData`, `adminPin`, `navigator` state, `actions`,
 *   `settings`, `changeActiveShabad` and `updatePane`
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
  if (!socketData || !protocol.isFromElsewhere(socketData)) {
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

  // Local messages carry no PIN. Holding them to one would answer each with a
  // refusal, and a refusal reaches every device on the namespace.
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

  const messageHandlers = {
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

      // A one-shot request, cleared once applied, so the phone can pick the
      // same line again after the operator has moved away from it. It names its
      // content, because every pane watches it and only one of them owns it.
      if (verseId) {
        setSavedCrossPlatformId({ baniType: 'bani', shabadId: baniId, crossPlatformId: verseId });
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
      const nextCeremonyId = parseInt(payload.ceremonyId, 10);
      const verseId = parseInt(payload.verseId, 10);
      if (isMiscSlide) {
        setIsMiscSlide(false);
      }
      if (!isCeremonyBani) {
        setIsCeremonyBani(true);
      }

      if (isSundarGutkaBani) {
        setIsSundarGutkaBani(false);
      }

      if (ceremonyId !== nextCeremonyId) {
        setCeremonyId(nextCeremonyId);
      }

      if (verseId) {
        setSavedCrossPlatformId({
          baniType: 'ceremony',
          shabadId: nextCeremonyId,
          crossPlatformId: verseId,
        });
      }
      updatePane(protocol.CEREMONY, nextCeremonyId);
      analytics.trackEvent({
        category: 'controller',
        action: 'ceremony',
        label: 'ceremonyId',
        value: nextCeremonyId,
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

  const handler = isPinCorrect ? messageHandlers[socketData.type] : respondToControlRequest;
  if (handler) {
    handler(socketData);
  }
};

export default handleSocketData;
