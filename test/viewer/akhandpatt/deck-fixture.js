/**
 * A stand-in for a rendered Akhand Paatth deck.
 *
 * `scroll-anchor` reads layout -- `offsetTop`, `offsetHeight`, `getBoundingClientRect`
 * -- which jsdom does not implement (it reports zero for all of them), so a jsdom
 * document would make these tests vacuously pass. This fake models the geometry
 * explicitly instead, which is both truthful and lets a test state the layout it
 * is exercising: two windows rendering the same Gurbani at wildly different sizes
 * is the whole point of the anchor, and here that is one parameter.
 *
 * The relationships mirror a real scroll container exactly:
 *   - a verse at content offset `c` has viewport top `containerTop - scrollTop + c`
 *   - `offsetTop` is measured from the nearest positioned ancestor, so it is
 *     `c - offsetOrigin` for some constant origin -- the very skew
 *     `offsetToContentDelta` exists to cancel
 */

const CONTAINER_VIEWPORT_TOP = 64;

/**
 * @param {object} options
 * @param {number[]} options.verseIds Verse ids, in document order
 * @param {number|number[]} options.verseHeight Uniform height, or one per verse
 * @param {number} options.clientHeight Visible height of the deck
 * @param {number} [options.scrollTop]
 * @param {number} [options.offsetOrigin] Skew between offset space and content space
 * @param {number} [options.padTop] Centring padding above the first verse
 * @returns {object} An object satisfying the subset of the DOM `scroll-anchor` uses
 */
const createDeck = ({
  verseIds,
  verseHeight,
  clientHeight,
  scrollTop = 0,
  offsetOrigin = 0,
  padTop = 0,
}) => {
  const heights = Array.isArray(verseHeight) ? verseHeight : verseIds.map(() => verseHeight);

  const deck = {
    scrollTop,
    clientHeight,
    getBoundingClientRect: () => ({ top: CONTAINER_VIEWPORT_TOP }),
  };

  let contentOffset = padTop;
  const verses = verseIds.map((id, index) => {
    const top = contentOffset;
    contentOffset += heights[index];
    return {
      dataset: { verseid: String(id) },
      offsetTop: top - offsetOrigin,
      offsetHeight: heights[index],
      contentTop: top,
      getBoundingClientRect: () => ({ top: CONTAINER_VIEWPORT_TOP - deck.scrollTop + top }),
    };
  });

  deck.scrollHeight = contentOffset + padTop;
  deck.querySelectorAll = () => verses;
  deck.querySelector = (selector) => {
    const id = selector.match(/"(.*)"/)[1];
    return verses.find((verse) => verse.dataset.verseid === id) || null;
  };
  return deck;
};

/** The content offset currently on the deck's centre line. */
const centreOffset = (deck) => deck.scrollTop + deck.clientHeight / 2;

module.exports = { createDeck, centreOffset, CONTAINER_VIEWPORT_TOP };
