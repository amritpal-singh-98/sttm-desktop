/**
 * Opt-in, dev-only trace buffer for diagnosing Akhand Paatth infinite scroll.
 *
 * Records nothing unless `window.__akhandDebug` is truthy, so it is completely
 * inert in normal use (a single boolean check per call) and can be toggled at
 * runtime from the console or an automated harness. Entries accumulate in a
 * bounded ring on `window.__akhandLog` — timestamped events (seed, seek, prune,
 * append, …) that can be dumped and correlated with a sampled scrollTop trace to
 * pinpoint exactly when and why the scroll position moves unexpectedly.
 */
/* eslint-disable no-underscore-dangle */
const RING_SIZE = 4000;

export const traceScroll = (event, data = {}) => {
  if (typeof window === 'undefined' || !window.__akhandDebug) {
    return;
  }
  if (!window.__akhandLog) {
    window.__akhandLog = [];
  }
  const log = window.__akhandLog;
  log.push({ t: Math.round(performance.now()), event, ...data });
  if (log.length > RING_SIZE) {
    log.splice(0, log.length - RING_SIZE);
  }
};

export default traceScroll;
