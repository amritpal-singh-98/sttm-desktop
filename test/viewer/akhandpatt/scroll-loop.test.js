/**
 * Guards the one property of the autoscroll loop that no other test can reach:
 * that it cannot die.
 *
 * The loop is a `requestAnimationFrame` chain, so each frame is responsible for
 * booking the next one. Its body calls out to layout measurement, cross-window
 * sync and the just-in-time loaders, any of which can throw -- a revoked Realm
 * proxy, a detached element, a read that races a prune. If such a throw escapes
 * the frame, the booking never happens and the scroll stops for good: React sees
 * nothing (an error boundary cannot catch a callback fault), the deck is still
 * mounted, and the projection simply freezes. During an unattended overnight
 * reading nobody would notice until the sangat did.
 *
 * The property is structural -- "the booking is unconditional" -- so it is
 * checked structurally. Exercising it for real would mean a DOM, a Realm and a
 * fault injected into the middle of a 60 Hz loop, which would test the mocks.
 */
const fs = require('fs');
const path = require('path');

const HOOK = path.join(
  __dirname,
  '..',
  '..',
  '..',
  'www',
  'main',
  'viewer',
  'akhandpatt',
  'useAkhandpattScroll.js',
);

const source = fs.readFileSync(HOOK, 'utf8');

describe('the autoscroll frame loop', () => {
  it('books the next frame from a finally block, so a throw cannot end it', () => {
    expect(source).toMatch(/finally\s*\{\s*rafId = requestAnimationFrame\(step\);\s*\}/);
  });

  it('books the next frame exactly once per frame', () => {
    const bookings = source.match(/rafId = requestAnimationFrame\(step\)/g) || [];
    // One inside the loop, one to start it.
    expect(bookings).toHaveLength(2);
  });

  it('reports a broken frame rather than swallowing it', () => {
    expect(source).toMatch(/catch \(error\) \{[\s\S]*?traceScroll\('stepFailed'/);
  });
});
