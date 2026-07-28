/**
 * The user settings that change how *tall* a rendered verse is.
 *
 * Akhand Paatth holds the reader's place by content anchor: the scroll position
 * is remembered as "this verse, this far into it" rather than as a pixel offset,
 * so it survives the deck growing and shrinking underneath it (see
 * `useAkhandpattScroll`). That repair is driven by an explicit revision token
 * rather than by watching `scrollHeight`, because `scrollHeight` also moves on
 * every just-in-time load and prune -- and those carry their own scroll
 * compensation the repair must not fight.
 *
 * So the deck has to say when a *layout* change happened, which means naming the
 * settings that cause one. They are gathered here, rather than inline at the
 * call site, because they are scattered across the Slide subtree -- the font
 * sizes are read by `bakePanktee` and `SlideTranslation`, the visibility flags
 * by `Slide` -- and a list assembled by eye from those files would quietly rot.
 *
 * The test in `test/viewer/akhandpatt/layout-revision.test.js` checks this list
 * against what the Slide subtree actually reads, so adding a height-affecting
 * setting without adding it here fails the build.
 */
export const LAYOUT_AFFECTING_SETTINGS = [
  // Type size: scales the Gurbani and each of the three content lines.
  'gurbaniFontSize',
  'content1FontSize',
  'content2FontSize',
  'content3FontSize',
  // Whether each content line renders at all.
  'content1Visibility',
  'content2Visibility',
  'content3Visibility',
  // Which content each line shows -- different sources have different lengths and
  // so wrap to a different number of rows.
  'content1',
  'content2',
  'content3',
  'translationEnglishSource',
  'teekaSource',
  // Joining words removes the wrap opportunities between them, which changes how
  // many rows a long verse occupies.
  'larivaar',
  // Adds a whole extra Gurbani line to every verse.
  'displayNextLine',
];

/**
 * Build an opaque token that changes whenever the deck's layout does.
 *
 * Consumers compare it for equality only; the encoding is deliberately not part
 * of the contract.
 *
 * @param {object} userSettings The `userSettings` store slice
 * @param {number} lineSpacing The Akhand Paatth line-spacing setting
 * @returns {string} A token that differs iff a layout-affecting setting differs
 */
export const buildLayoutRevision = (userSettings, lineSpacing) =>
  [lineSpacing, ...LAYOUT_AFFECTING_SETTINGS.map((key) => userSettings[key])].join('|');
