import { useStoreActions, useStoreState } from 'easy-peasy';
import updateMultipane from '../utils/update-multipane';
import { broadcast, protocol } from '../../../common/sync';

const remote = require('@electron/remote');

const { i18n } = remote.require('./app');

export const useNewShabad = () => {
  const {
    versesRead,
    activeShabadId,
    initialVerseId,
    activeVerseId,
    isSundarGutkaBani,
    isCeremonyBani,
    isMiscSlide,
    singleDisplayActiveTab,
    searchVerse,
  } = useStoreState((state) => state.navigator);

  const { currentWorkspace } = useStoreState((state) => state.userSettings);

  const {
    setActiveShabadId,
    setInitialVerseId,
    setVersesRead,
    setActiveVerseId,
    setIsMiscSlide,
    setIsSundarGutkaBani,
    setIsCeremonyBani,
    setSingleDisplayActiveTab,
    setSearchVerse,
  } = useStoreActions((actions) => actions.navigator);

  const updatePane = updateMultipane();

  return (newSelectedShabad, newSelectedVerse, newSearchVerse, multiPaneId = false) => {
    updatePane('shabad', newSelectedShabad, newSelectedVerse, multiPaneId);

    if (singleDisplayActiveTab !== 'shabad') {
      setSingleDisplayActiveTab('shabad');
    }

    if (!versesRead.includes(newSelectedVerse)) {
      setVersesRead([newSelectedVerse]);
    }
    if (isMiscSlide) {
      setIsMiscSlide(false);
    }
    if (isSundarGutkaBani) {
      setIsSundarGutkaBani(false);
    }
    if (isCeremonyBani) {
      setIsCeremonyBani(false);
    }

    if (activeShabadId !== newSelectedShabad) {
      if (currentWorkspace !== i18n.t('WORKSPACES.MULTI_PANE')) {
        setActiveShabadId(newSelectedShabad);
      }

      // initialVerseId is the verse which is stored in history
      // It is the verse we searched for.
      if (initialVerseId !== newSelectedVerse) {
        setInitialVerseId(newSelectedVerse);
      }

      if (searchVerse !== newSearchVerse) {
        setSearchVerse(newSearchVerse);
      }
    }

    // Outside that branch: opening a second result from the Shabad already open
    // still moves the projector, and used to leave the phone on the old line
    // because only a change of Shabad was announced.
    if (currentWorkspace !== i18n.t('WORKSPACES.MULTI_PANE')) {
      broadcast.showVerse({
        type: protocol.SHABAD,
        id: newSelectedShabad,
        verseId: newSelectedVerse,
        homeVerseId: newSelectedVerse,
      });
    }

    if (newSelectedVerse && activeVerseId !== newSelectedVerse) {
      setActiveVerseId(newSelectedVerse);
    }
  };
};
