/* eslint-disable no-param-reassign */
import { createStore, action } from 'easy-peasy';

import { DEFAULT_LINE_SPACING, DEFAULT_OVERLAY, DEFAULT_VERSE_SPACING } from '../constants';

import createUserSettingsState from './user-settings/create-user-settings-state';
import createNavigatorSettingsState from './navigator-settings/create-navigator-settings';

import { savedSettings, userConfigPath } from './user-settings/get-saved-user-settings';
import { savedOverlaySettings } from './user-settings/get-saved-overlay-settings';

import createOverlaySettingsState from './user-settings/create-overlay-settings-state';

const { sidebar, bottomBar } = require('../../../configs/overlay.json');
const { settings } = require('../../../configs/user-settings.json');
const navigatorSettings = require('../../../configs/navigator-settings.json');

global.platform = require('../../desktop_scripts');

/**
 * NOTE ON ACTIONS: an `action()` must mutate its Immer draft in place and return
 * NOTHING. Returning the draft makes easy-peasy assign it back onto the
 * *previous* committed state and then revoke it (see `simpleProduce` in
 * easy-peasy/dist), leaving a revoked proxy in the state tree. Every subsequent
 * dispatch then throws "Cannot perform 'get' on a proxy that has been revoked",
 * which silently kills the whole UI -- buttons and shortcuts stop responding
 * while non-React handlers (e.g. the viewer's native wheel listener) keep
 * working. Enforced by `test/store/no-draft-return.test.js`.
 */

/**
 * Push a `viewerSettings` change out to both deck instances -- the in-app preview
 * `<webview>` and, via the main process, the external presentation window -- so
 * the operator's pane and the sangat's screen stay laid out identically.
 */
const broadcastViewerSetting = (actionName, payload) => {
  const message = JSON.stringify({ payload, actionName, settingType: 'viewerSettings' });

  if (global.webview) {
    global.webview.send('update-viewer-setting', message);
  }

  if (global.platform) {
    global.platform.ipc.send('update-viewer-setting', message);
  }
};

const GlobalState = createStore({
  app: {
    overlayScreen: DEFAULT_OVERLAY,
    isListeners: false,
    userToken: '',
    setOverlayScreen: action((state, payload) => {
      state.overlayScreen = payload;
    }),
    setListeners: action((state, listenersState) => {
      state.isListeners = listenersState;
    }),
    setUserToken: action((state, payload) => {
      state.userToken = payload;
    }),
  },
  baniController: {
    adminPin: null,
    code: null,
    isConnected: false,
    setAdminPin: action((state, adminPin) => {
      state.adminPin = adminPin;
    }),
    setCode: action((state, code) => {
      state.code = code;
    }),
    setConnection: action((state, connectionState) => {
      state.isConnected = connectionState;
    }),
  },
  navigator: createNavigatorSettingsState(navigatorSettings),
  viewerSettings: {
    containerPadding: {
      left: 48,
      top: 20,
      right: 0,
      bottom: 0,
    },
    // Akhand Paatth spacing, in reference-design pixels (see `_verse-slide.scss`).
    // `verseSpacing` is the air around a verse and so sets the gap between verses;
    // `lineSpacing` is the gap between the lines within one. Both sit beside
    // `containerPadding` because they are the same kind of setting -- a viewer
    // layout preference the reader adjusts live from the deck -- and so they
    // inherit the Settings page's reset button.
    verseSpacing: DEFAULT_VERSE_SPACING,
    lineSpacing: DEFAULT_LINE_SPACING,
    quickTools: false,
    paddingTools: false,
    setPadding: action((state, payload) => {
      broadcastViewerSetting('setPadding', payload);
      state.containerPadding[payload.type] = payload.value;
    }),
    setVerseSpacing: action((state, payload) => {
      broadcastViewerSetting('setVerseSpacing', payload);
      state.verseSpacing = payload;
    }),
    setLineSpacing: action((state, payload) => {
      broadcastViewerSetting('setLineSpacing', payload);
      state.lineSpacing = payload;
    }),
  },
  userSettings: createUserSettingsState(settings, savedSettings, userConfigPath),
  baniOverlay: createOverlaySettingsState(
    { ...sidebar.settings, ...bottomBar.settings },
    savedOverlaySettings,
    userConfigPath,
  ),
});

global.platform.ipc.on('update-global-setting', (_event, setting) => {
  const { settingType, actionName, payload } = JSON.parse(setting);
  GlobalState.getActions()[settingType][actionName](payload);
});

global.platform.ipc.on('get-overlay-prefs', () => {
  const overlayState = GlobalState.getState().baniOverlay;
  global.platform.ipc.send('save-overlay-settings', JSON.stringify(overlayState));
});

global.platform.ipc.on('userToken', (event, data) => {
  const currentToken = GlobalState.getState().app.userToken;
  if (data !== currentToken) {
    GlobalState.getActions().app.setUserToken(data);
  }
});

/**
 * Replay the whole layout slice to a deck that has just become ready.
 *
 * Changes are pushed one at a time as they happen, so a deck created *after* an
 * adjustment never saw it and renders at the built-in defaults -- the operator's
 * pane and the sangat's screen laid out differently, which is exactly what
 * `broadcastViewerSetting` exists to prevent. Decks are created on demand (the
 * preview when the navigator mounts, the presentation window when the operator
 * opens it), so replaying on arrival is what closes that window.
 *
 * Only layout is replayed. `quickToolsOpen` and `paddingToolsOpen` are the
 * operator's own panel state, meaningful solely to the deck drawing those
 * controls, and pushing them would open panels on the sangat's screen.
 *
 * Padding is per-edge, so it replays through the same `{ type, value }` payload
 * `PaddingTools` sends.
 */
export const syncViewerSettings = () => {
  const { containerPadding, verseSpacing, lineSpacing } = GlobalState.getState().viewerSettings;

  Object.entries(containerPadding).forEach(([type, value]) => {
    broadcastViewerSetting('setPadding', { type, value });
  });
  broadcastViewerSetting('setVerseSpacing', verseSpacing);
  broadcastViewerSetting('setLineSpacing', lineSpacing);
};

export default GlobalState;
