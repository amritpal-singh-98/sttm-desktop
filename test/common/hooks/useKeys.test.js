/**
 * @jest-environment jsdom
 */

/**
 * `shouldIgnoreShortcut` decides whether a global keyboard shortcut is allowed to
 * fire for a given keydown. It is the single highest-blast-radius change the
 * Akhand Paatth work made to shared (non-akhandpatt) code: every shortcut in the
 * app — including the arrow keys that drive line navigation during a live
 * programme — passes through it.
 *
 * jsdom is the right environment here (unlike the scroll-sync suites): the
 * predicate uses only DOM *API* — `closest`, `matches`, `instanceof Element` —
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

  describe('text entry', () => {
    it('suppresses every key while a text input has focus', () => {
      const $ = mount('<input id="search" type="text" />');
      ['Space', 'ArrowDown', 'Enter', 'KeyG'].forEach((code) => {
        expect(shouldIgnoreShortcut(keydown($('#search'), code))).toBe(true);
      });
    });

    it('suppresses every key in a textarea, select and contenteditable', () => {
      const $ = mount(
        '<textarea id="t"></textarea><select id="s"></select><div id="c" contenteditable="true"></div>',
      );
      ['#t', '#s', '#c'].forEach((selector) => {
        expect(shouldIgnoreShortcut(keydown($(selector), 'ArrowDown'))).toBe(true);
      });
    });

    it('honours .disable-kb-shortcuts on an ancestor, not just the target', () => {
      const $ = mount('<div class="disable-kb-shortcuts"><span id="inner"></span></div>');
      expect(shouldIgnoreShortcut(keydown($('#inner'), 'ArrowDown'))).toBe(true);
    });
  });

  describe('the speed slider (range input)', () => {
    it('lets Space through so autoplay can be toggled from the slider', () => {
      const $ = mount('<input id="speed" type="range" />');
      expect(shouldIgnoreShortcut(keydown($('#speed'), 'Space'))).toBe(false);
    });

    it('suppresses the arrow keys, which the range owns natively', () => {
      const $ = mount('<input id="speed" type="range" />');
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].forEach((code) => {
        expect(shouldIgnoreShortcut(keydown($('#speed'), code))).toBe(true);
      });
    });
  });

  describe('a focused button', () => {
    /**
     * REGRESSION GUARD. A button keeps DOM focus after a mouse click, so a
     * blanket "ignore shortcuts while a button is focused" rule silently kills
     * arrow-key line navigation for the rest of the session. Only the keys the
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
