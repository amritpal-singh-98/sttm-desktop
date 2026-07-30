/**
 * @jest-environment jsdom
 */

/**
 * `shouldIgnoreShortcut` decides whether a global keyboard shortcut is allowed to
 * fire for a given keydown. It is the broadest shared keyboard path used by
 * Akhand Paatth: every shortcut in the app -- including the arrow keys that drive
 * line navigation during a live programme -- passes through it.
 *
 * jsdom is the right environment here (unlike the scroll-sync suites): the
 * predicate uses only DOM *API* -- `closest`, `matches`, `instanceof Element` --
 * and no layout, all of which jsdom implements faithfully.
 */
const { shouldIgnoreShortcut } = require('../../../www/main/common/hooks/useKeys');

const keydown = (target, code) => ({ target, code });

const mount = (html) => {
  document.body.innerHTML = html;
  return (selector) => document.querySelector(selector);
};

describe('shouldIgnoreShortcut', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('allows shortcuts on ordinary elements', () => {
    const $ = mount('<div id="deck"></div>');
    expect(shouldIgnoreShortcut(keydown($('#deck'), 'ArrowDown'))).toBe(false);
    expect(shouldIgnoreShortcut(keydown($('#deck'), 'Space'))).toBe(false);
    expect(shouldIgnoreShortcut(keydown($('#deck'), 'Enter'))).toBe(false);
  });

  it('tolerates a non-Element target (document/window)', () => {
    expect(shouldIgnoreShortcut(keydown(document, 'ArrowDown'))).toBe(false);
    expect(shouldIgnoreShortcut(keydown(null, 'ArrowDown'))).toBe(false);
  });

  describe('controls that own the keyboard while focused', () => {
    it('suppresses every key in a textarea, select and contenteditable', () => {
      const $ = mount(
        '<textarea id="t"></textarea><select id="s"></select><div id="c" contenteditable="true"></div>',
      );
      ['#t', '#s', '#c'].forEach((selector) => {
        expect(shouldIgnoreShortcut(keydown($(selector), 'ArrowDown'))).toBe(true);
      });
    });

    it('honours .disable-kb-shortcuts on an ancestor as well as the target', () => {
      const $ = mount('<div class="disable-kb-shortcuts"><span id="inner"></span></div>');
      expect(shouldIgnoreShortcut(keydown($('#inner'), 'ArrowDown'))).toBe(true);
    });
  });

  describe('the search box', () => {
    /**
     * REGRESSION GUARD, and the reason this suite is phrased as a requirement
     * rather than as a description of the code.
     *
     * A blanket "ignore shortcuts while an input has focus" rule reads as
     * obviously safe and silently removed most of the app's keyboard: Enter no
     * longer opened the first result, the arrows no longer walked the results,
     * and every Ctrl combination died -- all while the operator was typing,
     * which is most of the time.
     *
     * A handler that must not act during text entry is responsible for saying
     * so itself, by checking whether the search box holds focus. `Launchpad`'s
     * `handleSpacebar` is the worked example.
     */
    const searchBox = () => mount('<input id="q" type="search" class="input-box" />')('#q');

    it('lets the shortcuts through while the operator is typing a query', () => {
      ['Enter', 'NumpadEnter', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].forEach(
        (code) => {
          expect(shouldIgnoreShortcut(keydown(searchBox(), code))).toBe(false);
        },
      );
    });

    it('lets the Ctrl combinations through', () => {
      ['KeyG', 'KeyC', 'Digit1', 'Digit6', 'Slash'].forEach((code) => {
        expect(shouldIgnoreShortcut(keydown(searchBox(), code))).toBe(false);
      });
    });

    /**
     * Space must reach the shortcut layer so `useKeys` still calls
     * `preventDefault` on it. `InputBox` inserts the character itself; if the
     * browser were left to insert one too, one keypress would type two spaces.
     */
    it('lets Space through, keeping InputBox the only inserter', () => {
      expect(shouldIgnoreShortcut(keydown(searchBox(), 'Space'))).toBe(false);
    });
  });

  describe('the speed slider (range input)', () => {
    it('lets Space through so autoplay can be toggled from the slider', () => {
      const $ = mount('<input id="speed" type="range" />');
      expect(shouldIgnoreShortcut(keydown($('#speed'), 'Space'))).toBe(false);
    });
  });

  describe('a focused button', () => {
    /**
     * REGRESSION GUARD. A button keeps DOM focus after a mouse click, so a
     * blanket "ignore shortcuts while a button is focused" rule silently kills
     * arrow-key line navigation until focus moves elsewhere. Only the keys the
     * button acts on natively may be suppressed.
     */
    it('still allows arrow-key navigation', () => {
      const $ = mount('<button id="b">go</button>');
      ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].forEach((code) => {
        expect(shouldIgnoreShortcut(keydown($('#b'), code))).toBe(false);
      });
    });

    it('suppresses only the keys the button activates on', () => {
      const $ = mount('<button id="b">go</button>');
      ['Space', 'Enter', 'NumpadEnter'].forEach((code) => {
        expect(shouldIgnoreShortcut(keydown($('#b'), code))).toBe(true);
      });
    });

    it('applies to a target nested inside the button', () => {
      const $ = mount('<button><span id="label">go</span></button>');
      expect(shouldIgnoreShortcut(keydown($('#label'), 'Space'))).toBe(true);
      expect(shouldIgnoreShortcut(keydown($('#label'), 'ArrowDown'))).toBe(false);
    });
  });
});
