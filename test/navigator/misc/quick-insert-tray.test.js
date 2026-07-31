/**
 * @jest-environment jsdom
 */

/**
 * The Quick Insert tray must survive a re-render of the navigator.
 *
 * `Pane` renders `header`, `content` and `footer` as component *types*, so a
 * component built inside `MiscPane`'s render body gets a new type every time and
 * React tears the whole footer down and builds it again rather than updating it.
 *
 * That is not merely wasteful. A browser only raises `click` when the press and
 * the release land on the same element, so a rebuild between the two silently
 * drops the click -- the tray appears to need a second press. A rebuilt button
 * also loses its `:hover` state and restarts its CSS transition, so a hovered
 * button visibly pulses while anything is re-rendering the navigator.
 *
 * The navigator re-renders for reasons that have nothing to do with this tray
 * (the search pane writes to the same store slice, for one), so the tray has to
 * be robust to it rather than relying on the rest of the app staying quiet.
 *
 * These tests render the real `MiscPane`, `Pane`, `PaneFooter` and `MiscFooter`
 * and compare DOM node identity across a parent re-render -- the property that
 * actually matters. `MiscHeader` and `MiscContent` are stubbed: they are not
 * under test, and their own module graphs would make this brittle for no gain.
 */
const React = require('react');
const { createRoot } = require('react-dom/client');

// `act` moved from `react-dom/test-utils` to `react` in 18.3. Support both, so
// the suite neither warns today nor breaks when the pin moves.
// eslint-disable-next-line global-require
const act = React.act || require('react-dom/test-utils').act;

jest.mock('easy-peasy', () => ({
  useStoreState: (selector) =>
    selector({
      app: { overlayScreen: null },
      userSettings: { shortcutTray: true, autoplayToggle: false, defaultPaneId: 1 },
      navigator: {},
    }),
  useStoreActions: () => new Proxy({}, { get: () => () => {} }),
}));

jest.mock(
  '@electron/remote',
  () => ({
    app: { getPath: () => '/tmp' },
    require: () => ({ i18n: { t: (key) => key } }),
    getGlobal: () => ({ trackEvent: () => {} }),
  }),
  { virtual: true },
);

// A leaf utility that reaches the real global store on import; nothing here
// exercises image upload.
jest.mock('../../../www/main/settings/utils/theme-bg-uploader', () => ({
  uploadImage: () => Promise.resolve(),
}));

jest.mock('../../../www/main/navigator/misc/components/MiscHeader', () => ({
  MiscHeader: () => null,
}));
jest.mock('../../../www/main/navigator/misc/components/MiscContent', () => ({
  MiscContent: () => null,
}));

const { MiscPane } = require('../../../www/main/navigator/misc/components/MiscPane');
const Pane = require('../../../www/main/common/sttm-ui/pane/Pane').default;

const trayButtons = (container) => [...container.querySelectorAll('.tray-item-icon')];

/**
 * Render `Component` under a parent this returns a re-render trigger for.
 *
 * The parent builds a fresh element each time, so bumping it genuinely
 * re-renders the child. Passing a ready-made element instead would let React
 * bail out on reference equality and the tests would pass without ever
 * exercising a re-render.
 */
const renderWithRerender = (container, Component) => {
  let bump;
  const Parent = () => {
    const [, setTick] = React.useState(0);
    bump = () => setTick((n) => n + 1);
    return React.createElement(Component);
  };
  const root = createRoot(container);
  act(() => root.render(React.createElement(Parent)));
  return { root, rerender: () => act(() => bump()) };
};

describe('the Quick Insert tray across a navigator re-render', () => {
  let container;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('keeps its buttons when the navigator re-renders', () => {
    const { root, rerender } = renderWithRerender(container, MiscPane);

    const before = trayButtons(container);
    expect(before.length).toBeGreaterThan(0);

    rerender();
    const after = trayButtons(container);

    expect(after.length).toBe(before.length);
    before.forEach((node, i) => {
      // Node identity, not markup equality: a rebuilt button looks the same but
      // has dropped any press, hover or transition that was in flight.
      expect(after[i]).toBe(node);
    });

    act(() => root.unmount());
  });

  it('would lose them if the footer were built inside the render body', () => {
    // The shape this guards against, so the test above cannot pass vacuously:
    // a footer defined inline has a new type every render.
    const Footer = () => React.createElement('button', { className: 'tray-item-icon' }, 'x');
    const Inline = () =>
      React.createElement(Pane, {
        header: null,
        content: null,
        footer: () => React.createElement(Footer),
      });

    const { root, rerender } = renderWithRerender(container, Inline);
    const before = trayButtons(container)[0];
    expect(before).toBeDefined();

    rerender();

    expect(trayButtons(container)[0]).not.toBe(before);
    act(() => root.unmount());
  });
});
