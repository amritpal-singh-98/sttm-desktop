/**
 * @jest-environment jsdom
 */

/**
 * Messages arriving faster than React re-renders.
 *
 * They used to sit in a single state slot behind an effect keyed on it, so two
 * delivered in the same task collapsed into one and the first was never acted
 * on. A queue fixes that, but only if it drains in a way that survives a
 * message the handler cannot use: an error out of an effect unmounts the tree,
 * which would take the operator's screen with it.
 *
 * This exercises the drain, not the component: rendering the real one needs
 * `@electron/remote`, a live socket and the whole navigator store, none of
 * which say anything about the queue.
 */

const React = require('react');
const { createRoot } = require('react-dom/client');

// React 18.3 exposes `act` from `react`; support earlier versions through
// `react-dom/test-utils`.
// eslint-disable-next-line global-require
const act = React.act || require('react-dom/test-utils').act;

let handled;
let push;
let failOn;

/** The drain exactly as `BaniController` runs it. */
const Queue = () => {
  const [inbox, setInbox] = React.useState([]);
  push = (message) => setInbox((waiting) => [...waiting, message]);

  React.useEffect(() => {
    if (!inbox.length) {
      return;
    }
    setInbox([]);
    inbox.forEach((message) => {
      try {
        if (message === failOn) {
          throw new Error('a message the handler cannot use');
        }
        handled.push(message);
      } catch (error) {
        // Counted, not rethrown.
      }
    });
  }, [inbox]);

  return null;
};

const mount = () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(React.createElement(Queue));
  });
};

beforeEach(() => {
  handled = [];
  failOn = null;
  document.body.innerHTML = '';
});

describe('messages delivered in one task', () => {
  it('are all acted on, not just the last', () => {
    mount();
    act(() => {
      push(1);
      push(2);
      push(3);
    });
    expect(handled).toEqual([1, 2, 3]);
  });

  it('keep their order across several bursts', () => {
    mount();
    act(() => {
      push(1);
      push(2);
    });
    act(() => {
      push(3);
    });
    act(() => {
      push(4);
      push(5);
    });
    expect(handled).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('a message the handler cannot use', () => {
  it('does not stop the ones behind it', () => {
    mount();
    failOn = 2;
    act(() => {
      push(1);
      push(2);
      push(3);
    });
    expect(handled).toEqual([1, 3]);
  });

  it('leaves the queue empty, so it is not tried again beside the next one', () => {
    mount();
    failOn = 1;
    act(() => {
      push(1);
    });
    act(() => {
      push(2);
    });
    expect(handled).toEqual([2]);
  });

  it('leaves the controller working afterwards', () => {
    mount();
    failOn = 1;
    act(() => {
      push(1);
    });
    failOn = null;
    act(() => {
      push(2);
      push(3);
    });
    expect(handled).toEqual([2, 3]);
  });
});
