# Akhand Paatth infinite scroll

Continuous "teleprompter" scrolling for Akhand Paatth view: the Gurbani flows
smoothly past a centre line and runs on into the next Shabad indefinitely,
instead of the reader clicking from slide to slide.

Everything here is reached only from `ShabadDeck` when the `akhandpatt` user
setting is on. Slide (non-Akhand-Paatth) view does not import any of it.

## Modules

| File | Responsibility |
| --- | --- |
| `useAkhandpattScroll.js` | Owns the scroll loop, mouse wheel handling, seeking to a line, just-in-time loading and pruning, and cross-window sync. The helpers below keep this file focused on behaviour rather than arithmetic. |
| `akhandpatt-window.js` | Pure model of the loaded window of Shabads -- append / prepend / drop, with no DOM or React. Unit-tested. |
| `scroll-config.js` | Every tunable constant, each with the reasoning (and usually the measurement) behind its value, plus the speed model. Read this before changing a number. |
| `scroll-sync.js` | Converts a scroll position to a *content* anchor (`{ verseId, fraction }`) and back, so the preview and the projection can agree on a line despite laying it out at very different sizes. |
| `scroll-debug.js` | Opt-in trace buffer for diagnosing scroll problems. Inert unless switched on. |

## Why a content anchor

The operator's preview pane and the sangat's projection show the same Gurbani at
very different sizes, so a pixel offset means nothing between them. The preview
broadcasts *which verse is on its centre line and how far through it*, and the
projection resolves that against its own layout. See `scroll-sync.js`.

The related styling rule -- that everything contributing to a verse's height must
be viewport-relative so the preview stays a true scaled replica -- lives in
`www/src/scss/viewer/verse-slide/_verse-slide.scss`.

## Debugging a scroll problem

From the DevTools console of the viewer window (or the preview `<webview>`):

```js
window.__akhandDebug = true;   // start recording
// ...reproduce the problem...
copy(window.__akhandLog);      // timestamped deck operations
window.__akhandDebug = false;  // stop
```

Line the timestamps up against a sampled `scrollTop` to see which operation moved
the scroll position and by how much.

## Tests

`test/viewer/akhandpatt/` covers the anchor round-trip, the window model and the
speed/timing contracts. They deliberately run under Node rather than jsdom: jsdom
implements no layout, so every geometry assertion would pass without proving the
behaviour. The suites use an explicit fake deck (`deck-fixture.js`) instead.
