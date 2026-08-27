import { broadcast, protocol } from '../../../common/sync';

export const udpateHistory = (
  currentShabadId,
  newTraversedVerse,
  { verseHistory, setPaneAttributes, paneAttributes },
) => {
  const existingShabadIndex = verseHistory.findIndex(
    (historyShabad) => historyShabad.shabadId === currentShabadId,
  );
  const currentHistoryObj = verseHistory[existingShabadIndex];
  if (currentHistoryObj) {
    currentHistoryObj.continueFrom = newTraversedVerse;
    if (!currentHistoryObj.versesRead.includes(newTraversedVerse)) {
      currentHistoryObj.versesRead = [...currentHistoryObj.versesRead, newTraversedVerse];
      setPaneAttributes({
        ...paneAttributes,
        activeVerse: newTraversedVerse,
        versesRead: currentHistoryObj.versesRead,
      });
    }
  }
};

export const changeVerse = (
  newTraversedVerse,
  verseIndex,
  clickedShabad,
  {
    activeVerseId,
    setActiveVerseId,
    setActiveVerse,
    setActiveShabadId,
    activeShabadId,
    setPreviousIndex,
    baniType,
    sundarGutkaBaniId,
    setSundarGutkaBaniId,
    ceremonyId,
    setCeremonyId,
    isSundarGutkaBani,
    setIsSundarGutkaBani,
    isCeremonyBani,
    setIsCeremonyBani,
  },
) => {
  switch (baniType) {
    case 'bani':
      if (clickedShabad !== sundarGutkaBaniId) {
        setSundarGutkaBaniId(clickedShabad);
        setPreviousIndex(null);
      }
      if (!isSundarGutkaBani) {
        setIsSundarGutkaBani(true);
      }
      if (isCeremonyBani) {
        setIsCeremonyBani(false);
      }
      break;
    case 'ceremony':
      if (clickedShabad !== ceremonyId) {
        setCeremonyId(clickedShabad);
        setPreviousIndex(null);
      }

      if (isSundarGutkaBani) {
        setIsSundarGutkaBani(false);
      }
      if (!isCeremonyBani) {
        setIsCeremonyBani(true);
      }
      break;
    case 'shabad':
      if (clickedShabad !== activeShabadId) {
        setActiveShabadId(clickedShabad);
        setPreviousIndex(null);
      }
      if (isSundarGutkaBani) {
        setIsSundarGutkaBani(false);
      }
      if (isCeremonyBani) {
        setIsCeremonyBani(false);
      }
      break;
    default:
      break;
  }
  setActiveVerse({ [verseIndex]: newTraversedVerse });
  if (activeVerseId !== newTraversedVerse) {
    setActiveVerseId(newTraversedVerse);
  }
};

const MESSAGE_TYPE = {
  bani: protocol.BANI,
  ceremony: protocol.CEREMONY,
  shabad: protocol.SHABAD,
};

/**
 * Tell the phone which line this pane is showing.
 *
 * The type comes from the pane's own `baniType`, not from the navigator's mode
 * flags. Those flags are set by an action queued moments earlier in the same
 * pass, so on a switch between a Shabad, a Bani and a ceremony they still
 * describe the old content while the pane already holds the new id. The two
 * together name something that exists but is not what anyone is looking at.
 *
 * The line comes from the caller's position in the list, not a search by verse
 * id: Gurbani repeats verses, so a search finds the first line carrying one.
 */
export const sendToBaniController = (
  verses,
  { verseId, verseIndex },
  baniLength,
  { baniType, paneAttributes },
) => {
  const type = MESSAGE_TYPE[baniType];
  const id = paneAttributes.activeShabad;
  if (!type || !id) {
    return;
  }

  if (type === protocol.SHABAD) {
    // `homeVerse` is a position in the list and the phone matches home against
    // verse ids, so send the verse. An unresolved one is left out, and the
    // phone falls back to the highlighted line.
    const homeVerse = (verses || [])[paneAttributes.homeVerse];
    broadcast.showVerse({
      type,
      id,
      verseId,
      homeVerseId: homeVerse && homeVerse.verseId,
    });
    return;
  }

  // A Bani or ceremony line is named across platforms by its cross-platform id.
  // An index means nothing outside the list it was read from, so a mismatch
  // leaves the line out rather than naming whichever line sits there.
  const verse = (verses || [])[verseIndex];
  broadcast.showVerse({
    type,
    id,
    verseId: verse && verse.verseId === verseId ? verse.crossPlatformId : undefined,
    baniLength,
  });
};

const skipIkOnkar = (shabadVerses, index) => {
  if (shabadVerses[index]) {
    // eslint-disable-next-line no-unsafe-optional-chaining
    const { verse: gurmukhi } = shabadVerses[index]?.verse;
    const { verseId } = shabadVerses[index];
    if (verseId !== 1 && /^(<>)/gm.test(gurmukhi)) {
      return index + 1;
    }
    return index;
  }
  return 0;
};

const skipMangla = (shabadVerses, index) => {
  const gurmukhi = shabadVerses[index]?.verse;
  if (/(mhlw [\w])|(mÚ [\w])/.test(gurmukhi) || (index === 0 && /sloku/.test(gurmukhi))) {
    return skipIkOnkar(shabadVerses, index + 1);
  }
  return skipIkOnkar(shabadVerses, index);
};

export const intelligentNextVerse = (
  filteredItems,
  {
    activeVerseId,
    previousVerseIndex,
    setPreviousIndex,
    atHome,
    setHome,
    homeVerse,
    intelligentSpacebar,
  },
) => {
  const handleIntelligentSpacebar = (nextIndex, currentVerseIndex) => {
    let nextVerseIndex = nextIndex;

    if (atHome) {
      if (previousVerseIndex !== null) {
        nextVerseIndex = previousVerseIndex + 1;
        if (nextVerseIndex >= filteredItems.length) {
          nextVerseIndex = 0;
        }
      } else {
        nextVerseIndex = 0;
      }
      nextVerseIndex = skipMangla(filteredItems, nextVerseIndex);
      if (nextVerseIndex === homeVerse) {
        nextVerseIndex++;
      }
      setPreviousIndex(nextVerseIndex);
      setHome(false);
    } else {
      nextVerseIndex = skipMangla(filteredItems, currentVerseIndex + 1);

      if (nextVerseIndex >= filteredItems.length) {
        nextVerseIndex = 0;
      }
      const currentVerseObj = filteredItems[currentVerseIndex];
      const nextVerseObj = filteredItems[nextVerseIndex];

      if (currentVerseObj.lineNo !== nextVerseObj.lineNo) {
        nextVerseIndex = homeVerse;
        setHome(true);
      } else {
        setPreviousIndex(nextVerseIndex);
      }
    }
    return nextVerseIndex;
  };

  if (homeVerse) {
    const currentVerseIndex = filteredItems.findIndex(({ verseId }) => verseId === activeVerseId);
    let nextVerseIndex = homeVerse;

    if (intelligentSpacebar) {
      nextVerseIndex = handleIntelligentSpacebar(nextVerseIndex, currentVerseIndex);
    }

    const nextVerseId = filteredItems[nextVerseIndex].verseId;
    return { verseId: nextVerseId, verseIndex: nextVerseIndex };
  }
  return null;
};
