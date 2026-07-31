/**
 * @jest-environment jsdom
 */

/**
 * `shouldIgnoreShortcut` decides whether a global keyboard shortcut is allowed to
 * fire for a given keydown. It is the broadest shared keyboard path used by
 * Akhand Paatth: every shortcut in the app -- including the arrow keys that drive
 * line navigation during a live programme -- passes through it.
 *
 * The suite is in two halves. The first calls the predicate directly, which is
 * where the policy lives and where it is cheapest to state exhaustively. The
 * second binds the real hook and dispatches real key events, because the policy
 * is only half the contract: a key that the predicate correctly withholds is
 * still lost if the browser default was already cancelled by the time the
 * predicate ran.
 *
 * jsdom is the right environment here (unlike the scroll-geometry suites): the
 * predicate uses only DOM *API* -- `closest`, `matches`, `instanceof Element` --
 * and no layout, all of which jsdom implements faithfully.
 */
const React = require('react');
const { createRoot } = require('react-dom/client');
const PropTypes = require('prop-types');
const { shouldIgnoreShortcut, useKeys } = require('../../../www/main/common/hooks/useKeys');

// `act` moved from `react-dom/test-utils` to `react` in 18.3. Support both, so
// the suite neither warns today nor breaks when the pin moves.
// eslint-disable-next-line global-require
const act = React.act || require('react-dom/test-utils').act;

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
     * REGRESSION GUARD. `useKeys` cancels the browser default for Space, so
     * letting the shortcut layer see it at all meant the character never
     * reached the query -- multi-word search was impossible. `InputBox` used to
     * paper over this by re-typing the space itself, but only for two of the
     * search types, so the other modes simply swallowed it.
     */
    it('keeps the space bar, so a query can contain more than one word', () => {
      expect(shouldIgnoreShortcut(keydown(searchBox(), 'Space'))).toBe(true);
    });

    it('applies to every kind of text entry, not just the search box', () => {
      const $ = mount(
        '<input id="plain" /><input id="t" type="text" /><input id="p" type="password" />',
      );
      ['#plain', '#t', '#p'].forEach((selector) => {
        expect(shouldIgnoreShortcut(keydown($(selector), 'Space'))).toBe(true);
        expect(shouldIgnoreShortcut(keydown($(selector), 'ArrowDown'))).toBe(false);
      });
    });
  });

  describe('a slider (range input)', () => {
    /**
     * REGRESSION GUARD. `useKeys` cancels Space and the vertical arrows for
     * every keydown it does not ignore, so a single unrelated `useKeys('Space')`
     * elsewhere in the document took the arrows off every slider in the app --
     * the six in Settings as well as the Akhand Paatth speed slider.
     */
    const slider = () => mount('<input id="speed" type="range" />')('#speed');

    it('keeps the keys that step it', () => {
      [
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Home',
        'End',
        'PageUp',
        'PageDown',
      ].forEach((code) => {
        expect(shouldIgnoreShortcut(keydown(slider(), code))).toBe(true);
      });
    });

    /**
     * Space does nothing to a range input, so it stays with the shortcut layer.
     * That is what lets the reading be paused straight after nudging the speed,
     * while the slider still holds focus.
     */
    it('lets Space through so autoplay can be toggled from the slider', () => {
      expect(shouldIgnoreShortcut(keydown(slider(), 'Space'))).toBe(false);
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

describe('useKeys', () => {
  /**
   * Binding the real hook and pressing a real key, rather than asking the
   * predicate what it thinks.
   *
   * The two are not the same contract. `useKeys` cancels the browser default
   * for Space and the vertical arrows so that a shortcut bound to them is not
   * fighting the page scroll. Whether a character survives therefore depends on
   * the *order* of two statements inside the hook -- the withholding check has
   * to come first -- and no assertion about the predicate can see that order.
   * Reversing those two statements is a plausible tidy-up that leaves the
   * predicate answering perfectly correctly while multi-word search is broken.
   */
  const Probe = ({ code }) => {
    useKeys(code, 'single', () => {});
    return null;
  };

  Probe.propTypes = { code: PropTypes.string.isRequired };

  let container;
  let root;

  const bind = (code) => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root.render(React.createElement(Probe, { code })));
  };

  /** @returns {boolean} whether the character still reaches the control. */
  const press = (target, code) => {
    const event = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true });
    act(() => {
      target.dispatchEvent(event);
    });
    return !event.defaultPrevented;
  };

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document.body.innerHTML = '';
  });

  it('leaves the space bar alone inside the search box', () => {
    bind('Space');
    document.body.insertAdjacentHTML('afterbegin', '<input id="q" type="search" />');
    expect(press(document.querySelector('#q'), 'Space')).toBe(true);
  });

  it('leaves the arrow keys alone on a slider', () => {
    bind('ArrowDown');
    document.body.insertAdjacentHTML('afterbegin', '<input id="speed" type="range" />');
    expect(press(document.querySelector('#speed'), 'ArrowDown')).toBe(true);
  });

  /**
   * The other half of the same contract: where no control owns the key, the
   * default really is cancelled. Without this, the guard could be widened to
   * everything and the two tests above would still pass while every shortcut in
   * the app fought the page scroll.
   */
  it('cancels the page scroll where no control owns the key', () => {
    bind('Space');
    document.body.insertAdjacentHTML('afterbegin', '<div id="deck"></div>');
    expect(press(document.querySelector('#deck'), 'Space')).toBe(false);
  });

  it('only cancels the keys that scroll the page', () => {
    bind('Enter');
    document.body.insertAdjacentHTML('afterbegin', '<div id="deck"></div>');
    expect(press(document.querySelector('#deck'), 'Enter')).toBe(true);
  });
});
