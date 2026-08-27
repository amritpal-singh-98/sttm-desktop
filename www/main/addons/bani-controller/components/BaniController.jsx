import { useStoreState, useStoreActions } from 'easy-peasy';
import React, { useState, useEffect, useRef } from 'react';
import PropTypes from 'prop-types';

import isOnline from 'is-online';
import { ipcRenderer } from 'electron';

import BaniControllerItem from './BaniControllerItem';
import { Overlay } from '../../../common/sttm-ui';

import { getBaniControllerItems, generateQrCode, shareSync } from '../utils';

import { useNewShabad } from '../../../navigator/search/hooks/use-new-shabad';

import QrCode from './QrCode';

import ConnectionSwitch from './ConnectionSwitch';
import ZoomController from './ZoomController';
import handleSocketData from '../handle-socket-data';
import updateMultipane from '../../../navigator/search/utils/update-multipane';
import { broadcast, connection, protocol } from '../../../common/sync';

const remote = require('@electron/remote');

const analytics = remote.getGlobal('analytics');
const { tryConnection, onEnd } = shareSync;

const { i18n } = remote.require('./app');

const newAdminPin = () => Math.floor(1000 + Math.random() * 8999);

const BaniController = ({ onScreenClose, className }) => {
  const title = 'Mobile device sync';
  const canvasRef = useRef(null);

  const changeActiveShabad = useNewShabad();
  const updatePane = updateMultipane();

  // Local State
  const [codeLabel, setCodeLabel] = useState('');
  const [isFetchingCode, setFetchingCode] = useState(false);
  const [isAdminPinVisible, setAdminPinVisibility] = useState(true);
  const [inbox, setInbox] = useState([]);

  // A queue rather than one slot: React batches, so two messages delivered in
  // the same task would collapse and the first would never be acted on.
  const queue = (message) => setInbox((waiting) => [...waiting, message]);
  const [isLinkUp, setLinkUp] = useState(false);
  const [hasLinked, setHasLinked] = useState(false);

  // Store State
  const { isListeners, overlayScreen } = useStoreState((state) => state.app);
  const { setOverlayScreen, setListeners } = useStoreActions((actions) => actions.app);

  const { adminPin, code, isConnected } = useStoreState((state) => state.baniController);
  const { setAdminPin, setCode, setConnection } = useStoreActions(
    (actions) => actions.baniController,
  );

  const {
    activeShabadId,
    activeVerseId,
    homeVerse,
    ceremonyId,
    sundarGutkaBaniId,
    isSundarGutkaBani,
    isCeremonyBani,
    isMiscSlide,
    miscSlideText,
    isMiscSlideGurmukhi,
  } = useStoreState((state) => state.navigator);

  const {
    setIsSundarGutkaBani,
    setSundarGutkaBaniId,
    setIsCeremonyBani,
    setCeremonyId,
    setIsMiscSlide,
    setMiscSlideText,
    setIsMiscSlideGurmukhi,
    setSavedCrossPlatformId,
  } = useStoreActions((state) => state.navigator);

  const {
    gurbaniFontSize,
    content1FontSize,
    content2FontSize,
    content3FontSize,
    baniLength,
  } = useStoreState((state) => state.userSettings);

  const fontSizes = {
    gurbani: parseInt(gurbaniFontSize, 10),
    translation: parseInt(content1FontSize, 10),
    teeka: parseInt(content2FontSize, 10),
    transliteration: parseInt(content3FontSize, 10),
  };

  const showSyncError = (errorMessage) => {
    setCodeLabel(errorMessage);
    if (code !== null) {
      setCode(null);
    }
    if (adminPin !== null) {
      setAdminPin(null);
    }
  };

  const remoteSyncInit = async () => {
    setFetchingCode(true);

    const onlineValue = await isOnline();
    if (onlineValue) {
      const newCode = await tryConnection();

      if (newCode) {
        setCodeLabel('');
        setCode(newCode);
        // Only when the code is new. Reusing a live session and minting a PIN
        // for it would silently invalidate the PIN a connected phone is using,
        // and nobody is watching the desktop to see the new one.
        if (newCode !== code) {
          setAdminPin(newAdminPin());
        }

        generateQrCode(canvasRef.current, newCode);

        setConnection(true);
        setListeners(true);
        analytics.trackEvent({
          category: 'sync',
          action: 'syncStarted',
        });
      } else {
        showSyncError(i18n.t('TOOLBAR.SYNC_CONTROLLER.CODE_ERR'));
        analytics.trackEvent({
          category: 'sync',
          action: i18n.t('TOOLBAR.SYNC_CONTROLLER.CODE_ERR'),
          label: 'error',
        });
      }
    } else {
      showSyncError(i18n.t('TOOLBAR.SYNC_CONTROLLER.INTERNET_ERR'));
    }

    setFetchingCode(false);
  };

  const endSession = () => {
    // TODO: Needs to remove this DOM interaction
    document.body.classList.remove('controller-on');
    setListeners(false);
    setConnection(false);
    setLinkUp(false);
    setHasLinked(false);
    broadcast.reset();
    onEnd(code);
    setCode(null);
    setAdminPin(null);
  };

  const syncToggle = async (forceConnect = false) => {
    if (isConnected && !forceConnect) {
      endSession();
      analytics.trackEvent({
        category: 'sync',
        action: 'syncStopped',
      });
    } else {
      await remoteSyncInit();
    }
  };

  /**
   * Issue a new code and PIN, cutting off anything using the old ones.
   *
   * The relay has no way for the desktop to hang up on one device, so the
   * session itself is replaced. Connected phones are told first: a refused
   * control response is the one message that returns them to the PIN prompt,
   * and without it they would sit on a dead session looking connected.
   */
  const regenerateCode = async () => {
    broadcast.answerControlRequest({ granted: false });
    endSession();
    await remoteSyncInit();
    analytics.trackEvent({
      category: 'sync',
      action: 'codeRegenerated',
    });
  };

  const toggleLockScreen = () => {
    if (overlayScreen !== 'lock-screen') {
      setOverlayScreen('lock-screen');
    }
    analytics.trackEvent({
      category: 'sync',
      action: 'lockScreen',
      label: 'lockScreen button clicked',
    });
  };

  useEffect(() => {
    syncToggle(true);
  }, []);

  useEffect(() => {
    if (!isListeners || !adminPin || !window.socket) {
      return undefined;
    }
    const socket = window.socket;
    const handleMessage = (data) => queue(data);
    socket.on(protocol.SYNC_EVENT, handleMessage);

    // socket.io reconnects on its own, so a drop is not the end of a session.
    // What matters is that the phone missed everything sent while it was down,
    // so the current line goes out again on the way back.
    const unwatch = connection.watchSocket(socket, {
      onUp: () => {
        setLinkUp(true);
        setHasLinked(true);
      },
      onDown: () => setLinkUp(false),
      onReconnect: () => broadcast.reopen(),
    });

    setLinkUp(!!socket.connected);
    if (socket.connected) {
      setHasLinked(true);
    }

    return () => {
      socket.off(protocol.SYNC_EVENT, handleMessage);
      unwatch();
    };
  }, [isListeners, adminPin, code]);
  useEffect(() => {
    const handleIpcMessage = (event, data) =>
      queue({ host: protocol.LOCAL_HOST, type: data.type, ...data });
    ipcRenderer.on('bani-controller-data', handleIpcMessage);

    return () => {
      ipcRenderer.removeListener('bani-controller-data', handleIpcMessage);
    };
  }, []);

  useEffect(() => {
    if (!inbox.length) {
      return;
    }
    // Cleared first: a handler that throws would otherwise leave the queue as
    // it was, and the same message would be tried again beside the next one.
    setInbox([]);
    inbox.forEach((message) => {
      try {
        handleSocketData({
          socketData: message,
          adminPin,
          navigator: {
            activeShabadId,
            activeVerseId,
            ceremonyId,
            sundarGutkaBaniId,
            isSundarGutkaBani,
            isCeremonyBani,
            isMiscSlide,
            miscSlideText,
            isMiscSlideGurmukhi,
          },
          actions: {
            setIsCeremonyBani,
            setIsSundarGutkaBani,
            setSundarGutkaBaniId,
            setCeremonyId,
            setIsMiscSlide,
            setMiscSlideText,
            setIsMiscSlideGurmukhi,
            setSavedCrossPlatformId,
          },
          settings: { fontSizes, baniLength },
          changeActiveShabad,
          updatePane,
        });
      } catch (error) {
        // One unusable message must not take the rest of them, or the
        // operator's screen, down with it: an error out of an effect unmounts
        // the tree. Anything reaching here came off the relay, so it is not
        // necessarily well formed.
        analytics.trackEvent({
          category: 'controller',
          action: 'error',
          label: 'unhandled message',
          value: message && message.type,
        });
      }
    });
  }, [inbox]);

  const baniControllerItems = getBaniControllerItems({
    code,
    adminPin,
    isAdminPinVisible,
    setAdminPinVisibility,
    toggleLockScreen,
  });

  // Only once the link has been up at least once. A brand new session is not
  // reconnecting, and saying so under a freshly issued code reads as a fault.
  const isReconnecting = isConnected && hasLinked && !isLinkUp;

  return (
    <Overlay onScreenClose={onScreenClose} className={className}>
      <div className="addon-wrapper sync-wrapper overlay-ui ui-sync-button">
        <ZoomController />
        <div className="sync overlay-ui ui-sync-button">
          <header className="sync-header" data-key="MOBILE_DEVICE_SYNC">
            {title}
          </header>
          <div className={`sync-content-wrapper ${isFetchingCode ? 'loading' : ''}`}>
            <div className="sync-content">
              {isFetchingCode ? (
                <div className="sttm-loader" />
              ) : (
                <>
                  <div className="sync-code-label">
                    {codeLabel || i18n.t('TOOLBAR.SYNC_CONTROLLER.UNIQUE_CODE_LABEL')}
                  </div>

                  <div className="sync-code-num">
                    {code || '...'}
                    {code && (
                      <button
                        className="button sync-new-code-btn"
                        title={i18n.t('TOOLBAR.SYNC_CONTROLLER.NEW_CODE_TITLE')}
                        onClick={regenerateCode}
                      >
                        <i className="fa fa-refresh" />
                        {i18n.t('TOOLBAR.SYNC_CONTROLLER.NEW_CODE')}
                      </button>
                    )}
                  </div>

                  {isReconnecting && (
                    <div className="sync-link-status">
                      {i18n.t('TOOLBAR.SYNC_CONTROLLER.RECONNECTING')}
                    </div>
                  )}

                  {baniControllerItems.map((item) => (
                    <BaniControllerItem key={item.title} {...item} />
                  ))}

                  <ConnectionSwitch isConnected={isConnected} syncToggle={syncToggle} />
                </>
              )}
            </div>

            <QrCode canvasRef={canvasRef} />
          </div>
        </div>
      </div>
    </Overlay>
  );
};

BaniController.propTypes = {
  onScreenClose: PropTypes.func,
  className: PropTypes.string,
};

export default BaniController;
