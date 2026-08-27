/**
 * The phone, as far as the desktop can tell.
 *
 * The web controller ships on its own schedule and cannot be changed to suit
 * the desktop, so these tests are only worth anything if this behaves the way
 * it really does. Every branch below is transcribed from `sttm-web` v1.19.0
 * with the file and line it came from, and nothing is paraphrased. Where the
 * real code does something odd, so does this.
 *
 * What it models is what an operator would notice: which Shabad or Bani the
 * phone has open, which line it highlights, whether the tappable list of lines
 * is on screen at all, and whether a message costs the reader a reload.
 */

/**
 * @typedef {Object} PhoneView
 * @property {string|null} showing `search`, `shabad` or null
 * @property {number|null} openId The Shabad, Bani or ceremony the phone has
 * @property {number|null} highlightId The line the phone has highlighted
 * @property {boolean} hasLineList Whether the tappable list is on screen
 * @property {number} reloads How many times the phone has refetched
 */

const createPhone = ({ pin }) => {
  // WebController/index.js:21-35
  const state = {
    connected: false,
    pinError: false,
    searchData: null,
    shabadData: null,
    desktopSettings: {},
  };

  // WebController/search.js:25-31, the state of ControllerSearch
  const search = { openShabad: false, shabadId: null, verseId: null, homeId: null };

  // WebController/Pankti.js:17-22
  const pankti = { highlightId: null, visited: [], mounted: false };

  let reloads = 0;
  let fetches = 0;
  let lastFetchedId = null;
  let listBuiltWith = null;

  // WebController/search.js:97-118. A different id means a different URL, which
  // PageLoader fetches again, showing a spinner in place of the list.
  const refetchIfNeeded = (id) => {
    if (id !== lastFetchedId) {
      lastFetchedId = id;
      reloads += 1;
    }
  };

  // WebController/search.js:71-90, componentDidUpdate. `prevProps !== this.props`
  // is an identity comparison and every message is a fresh object, so this runs
  // for every message that reaches it.
  const searchDidUpdate = () => {
    const { searchData } = state;
    if (!searchData.verseChange && searchData.id) {
      search.openShabad = true;
      search.shabadId = searchData.id;
      search.verseId = searchData.highlight;
      search.homeId = searchData.homeId;
    } else {
      search.openShabad = false;
      search.shabadId = null;
      search.verseId = null;
      search.homeId = null;
    }
    if (search.openShabad) {
      refetchIfNeeded(search.shabadId);
      // Pankti.js:71-76, componentDidUpdate on a changed `highlight` prop. The
      // record of which lines have been read is thrown away with it.
      if (pankti.highlightId !== search.verseId) {
        pankti.highlightId = search.verseId;
        pankti.visited = [search.verseId];
      }
      pankti.mounted = true;
    } else {
      pankti.mounted = false;
    }
  };

  // WebController/index.js:55-94, handleCeremony and handleBani.
  //
  // The fetch is unconditional; only the spinner is conditional on the id
  // having changed. The verse list is then rebuilt with whatever `baniLength`
  // came in the message, so that field decides which lines the phone has:
  //
  //   processedData.verses = versesToGurbani(data.verses, baniLength, mangalPosition)
  //
  // and a message carrying no `baniLength` falls back to the parameter default
  // of `extralong`, whatever the desktop is actually showing.
  const openFetchedContent = (id, highlight, baniLength = 'extralong') => {
    state.searchData = null;
    state.shabadData = { id, highlight };
    refetchIfNeeded(id);
    // Unconditional in the real handler, so every one of these is a round trip
    // to the API over whatever wifi the Gurdwara has.
    fetches += 1;
    listBuiltWith = baniLength;
    pankti.mounted = true;
    pankti.highlightId = highlight || 'FIRST_VERSE';
    // Pankti.js:73-75 resets the record of which lines have been read.
    pankti.visited = [pankti.highlightId];
  };

  return {
    /** WebController/index.js:119-123, sent once on connect. */
    requestControl: () => ({ host: 'sttm-web', type: 'request-control', pin }),

    /** WebController/shabad.js:28-37, tapping a line. */
    tapLine: ({ type, shabadId, verseId, lineCount, baniId = null, ceremonyId = null }) => ({
      host: 'sttm-web',
      type,
      pin,
      ceremonyId,
      baniId,
      shabadId,
      verseId,
      lineCount,
    }),

    /** WebController/search.js:48-55. Note it sends no `lineCount`. */
    tapSearchResult: ({ shabadId, verseId, gurmukhi = '' }) => ({
      host: 'sttm-web',
      type: 'shabad',
      pin,
      shabadId,
      verseId,
      gurmukhi,
    }),

    /**
     * Take a message off the relay.
     *
     * WebController/index.js:134-163 and Pankti.js:58-68 both listen, so a
     * message is offered to each in turn exactly as it is in the browser.
     */
    receive: (data) => {
      // Pankti.js:58-68. It listens whenever it is mounted, whatever the
      // parent does with the same message.
      if (pankti.mounted && data.host !== 'sttm-web' && data.verseChange) {
        if (pankti.highlightId !== data.highlight) {
          if (!pankti.visited.includes(data.highlight)) {
            pankti.visited.push(data.highlight);
          }
          // The older discriminator, kept beside `verseChange`. A message
          // carrying `homeId` moves nothing.
          if (!data.homeId) {
            pankti.highlightId = data.highlight;
          }
        }
      }

      // WebController/index.js:136-152
      if (data.type === 'response-control') {
        if (data.success) {
          state.connected = true;
          state.pinError = false;
          state.desktopSettings = data.settings || null;
        } else {
          state.connected = false;
          state.pinError = true;
          // The phone stops showing the controls and returns to its prompt.
          pankti.mounted = false;
        }
        return;
      }

      // WebController/index.js:153-162
      if (!data.verseChange && data.host !== 'sttm-web') {
        if (data.type === 'shabad') {
          state.searchData = data;
          state.shabadData = null;
          searchDidUpdate();
        }
        if (data.type === 'ceremony') {
          openFetchedContent(data.id, data.highlight);
        }
        if (data.type === 'bani') {
          openFetchedContent(data.id, data.highlight, data.baniLength);
        }
        if (data.type === 'settings') {
          state.desktopSettings = data.settings;
        }
      }
    },

    /**
     * What the operator would see on the phone.
     *
     * @returns {PhoneView}
     */
    view: () => ({
      connected: state.connected,
      pinError: state.pinError,
      showing: (state.shabadData && 'shabad') || (state.searchData && 'search') || null,
      openId: (state.shabadData && state.shabadData.id) || search.shabadId,
      highlightId: pankti.highlightId,
      hasLineList: pankti.mounted,
      /** The lines the reader has seen highlighted, which a reopen throws away. */
      visited: [...pankti.visited],
      reloads,
      /** Round trips to the API. One per line means one per line over the wifi. */
      fetches,
      /** Which `baniLength` the phone's list of lines was built with. */
      listBuiltWith,
      fontSizes: state.desktopSettings && state.desktopSettings.fontSizes,
    }),
  };
};

module.exports = { createPhone };
