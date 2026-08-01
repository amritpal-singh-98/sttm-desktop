# Akhand Paatth infinite scroll

Continuous "teleprompter" scrolling for Akhand Paatth view: the Gurbani flows
smoothly past a centre line and runs on into the next Shabad indefinitely,
instead of the reader clicking from slide to slide.

Reached from `ShabadDeck`, which drives `useAkhandpattScroll` only when the
`akhandpatt` user setting is on but computes `layout-revision` on every render,
and from `AutoPlayIcon`, which reads `scroll-config.js` so that its slider and
the scroll loop cannot disagree about the speed bounds. `module-boundary.test.js`
holds the boundary to exactly those three imports.

This folder is logic only. The controls the operator sees are components in
`viewer/Slide/`: `AutoPlayIcon` (play/pause, speed) and `SpacingTools`. The
layout lives in `src/scss/viewer/verse-slide/_verse-slide.scss` (the verse
boxes and both spacing axes) and `src/scss/viewer/shabad-deck/_shabad-deck.scss`
(the scrolling container and the loading state).

## Vocabulary

| Term          | Meaning                                                                                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gurbani       | The scripture itself; the text being displayed.                                                                                                                                 |
| Shabad        | One composition. The unit the database indexes and this feature loads and drops. Lengths vary enormously, from two verses to several hundred.                                   |
| Verse         | One line of a Shabad, and the unit everything here measures: a `verseId` identifies it, `data-verseid` marks its element, and the scroll anchor is expressed against it.        |
| SGGS          | Sri Guru Granth Sahib, the scripture read continuously during an Akhand Paatth. Its Shabads run `1..5540`. Reading stays inside whichever scripture it began in, so it stops at 5540 rather than running on into Dasam Bani.                   |
| Bani          | A named, finite selection: Japji Sahib, Rehras Sahib, a ceremony. Also loaded into the deck, but it _ends_: there is no "next", so infinite scrolling is off for these.         |
| Akhand Paatth | An unbroken cover-to-cover reading of SGGS, taking around 48 hours in relay. The reason this feature exists.                                                                    |
| Sangat        | The congregation, watching the projection.                                                                                                                                      |
| Larivaar      | Gurmukhi written without spaces between words, as in the original manuscripts. A display option, and one that changes verse heights, hence its place in `layout-revision.js`.   |

## Modules

| File                     | Responsibility                                                                                                                                                                                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useAkhandpattScroll.js` | Owns the scroll loop, mouse wheel handling, seeking to a line, just-in-time loading and pruning, and cross-window sync. The helpers below keep this file focused on behaviour rather than arithmetic.                                                           |
| `shabad-window.js`       | Pure model of the loaded window of Shabads (append / prepend / drop), with no DOM or React. Unit-tested.                                                                                                                                                        |
| `shabad-feed.js`         | The only place that reads Shabads from the database. Turns Realm rows into plain objects and bridges the gaps in the ShabadID sequence, so "the next Shabad" means the next one that exists.                                                                    |
| `scroll-config.js`       | Every tunable constant, each with the reasoning (and usually the measurement) behind its value, plus the speed model. Read this before changing a number.                                                                                                       |
| `scroll-anchor.js`       | Converts a scroll position to a _content_ anchor (`{ verseId, fraction }`) and back, so the preview and the projection can agree on a line despite laying it out at very different sizes.                                                                       |
| `scroll-motion.js`       | The arithmetic of moving smoothly: how hard to correct towards the window being mirrored, and how to express a position that is not a whole number of pixels. Both were bugs visible only on a projector; both reduce to functions that can be pinned by tests. |
| `verse-elements.js`      | The only place that knows a verse is found in the DOM by `data-verseid`. `Slide.jsx` stamps the attribute; everything that measures verses reads it through here.                                                                                               |
| `layout-revision.js`     | Names the settings that change a verse's height, and builds the token that tells the deck a reflow happened so it can put the reader's line back.                                                                                                               |
| `reading-position.js`    | Remembers where the reader had got to, outside React, so a render fault that unmounts the deck resumes the reading instead of restarting it.                                                                                                                    |
| `scroll-debug.js`        | Opt-in trace buffer for diagnosing scroll problems. Inert unless switched on.                                                                                                                                                                                   |

## Why a content anchor

The operator's preview pane and the sangat's projection show the same Gurbani at
very different sizes, so a pixel offset means nothing between them. The preview
broadcasts _which verse is on its centre line and how far through it_, and the
projection resolves that against its own layout. See `scroll-anchor.js`.

The related styling rule, that everything contributing to a verse's height must
be viewport-relative so the preview stays a true scaled replica, lives in
`www/src/scss/viewer/verse-slide/_verse-slide.scss`.

## The three settle loops

Layout does not finish when React commits. Fonts arrive late, a resize animates
over many frames, and a newly mounted Shabad inflates as its Gurmukhi loads. All
of these move the Gurbani out from under the reader unless something holds it.
`useAkhandpattScroll` runs three short correction loops for this. They look alike
and are not interchangeable:

| Loop                                            | Triggered by                                         | Corrects                                                 | Stops when                                                                                             |
| ----------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `startSeekSettle`                               | Opening or seeking to a line                         | Pins that verse to its target position on screen         | A fixed window, plus a one-shot `document.fonts.ready` re-pin for a cold font load that finishes later |
| `startAnchorSettle`                             | A Shabad prepended above the reader                  | Adds the measured growth above the anchor to `scrollTop` | The height holds steady for a run of frames, after a minimum floor and under a cap                     |
| The viewport repair, inside the main frame loop | The container resizing, or `layoutRevision` changing | Re-resolves the held content anchor to a scroll position | `scrollHeight` holds steady, or the backstop expires                                                   |

## Who moves the deck

Every change to the scroll position goes through `setScrollTop`, or
`writeScrollPosition` beneath it; a caller that assigned `container.scrollTop`
directly would lose the sub-pixel fraction (see "Smoothness on the projection"
below). Six movers ask for a position, held apart by what each one checks before
it writes, not by the order they run in, since `requestAnimationFrame` gives no
ordering between separately registered callbacks.

| Mover | Runs | Stands down for |
| --- | --- | --- |
| the scroll step | every frame while playing | a pause, a wheel gesture, a seek |
| the wheel glide | every frame while easing to where the wheel asked | nothing: it *is* the gesture, and cancels the seek settle as it starts |
| a seek | once, when a verse is chosen | nothing: it cancels the anchor settle first |
| the seek settle | a short run of frames after a seek | nothing: it *is* the seek that the others stand down for |
| the viewport repair | every frame while the layout is unsettled | a wheel gesture, a seek |
| the anchor settle | a short run of frames after a Shabad is prepended | nothing |

## Smoothness on the projection

Two things make the projection harder to scroll smoothly than the operator's own
preview. Both were found by eye on real hardware before they were understood in
code, and `scroll-motion.js` holds the arithmetic for each.

**The projection is a follower.** The preview broadcasts an anchor every frame
while the projection also integrates its own velocity, so one scroll position has
two writers. The anchor is re-resolved through different typography each frame,
so it disagrees with the local integration by around a pixel either way at
random; applied in full, that reads as a stutter. The projection therefore moves
a fraction of the way towards it (`SYNC_CORRECTION_GAIN`), snapping only when the
disagreement is too large to be noise (`SYNC_SNAP_RATIO`) or when its own loop is
not running.

**`scrollTop` can only address a whole physical pixel.** At 3.33px/frame a 1x
display renders 3, 4, 3, 3, 4, plainly visible at reading speed. A 2x laptop
screen has a 0.5px quantum and does not show it, so the fault is invisible on
the machine most operators develop and rehearse on. The whole pixels go to
`scrollTop`, where every measurement in the hook still finds them, and the
remainder is carried as a `translateY` on the content wrapper, which paints at
sub-pixel precision. A transform is purely visual, so `scrollHeight`,
`offsetTop` and the anchor geometry are untouched.

## When the reading position is forgotten

`reading-position.js` answers "where had this reading got to?" without knowing
why it is being asked, so the hook can tell a remount (which should resume) from
a new intention (which must not). It is dropped in three cases: the reader opens
a different Shabad, they select a verse the deck has already pruned away, or they
leave Akhand Paatth view. All three are asserted in
`test/viewer/akhandpatt/reading-position.test.js`.

## The frame loop

The scroll step and the anchor loop are separate `requestAnimationFrame`
callbacks, so style is recalculated twice per frame; merging them would halve
that. Profiling did not flag the frame loop, so the loops stay separate and
`verse-elements.js` re-runs `querySelectorAll` each frame instead of caching a
node list that every mount, prune, reflow and setting change would invalidate.

## Debugging a scroll problem

From the DevTools console of the viewer window (or the preview `<webview>`):

```js
window.__akhandDebug = true; // start recording
// ...reproduce the problem...
copy(window.__akhandLog); // timestamped deck operations
window.__akhandDebug = false; // stop
```

Line the timestamps up against a sampled `scrollTop` to see which operation moved
the scroll position and by how much.

## Tests

`test/viewer/akhandpatt/` covers the anchor round-trip, the window model and the
speed/timing contracts. They run under Node rather than jsdom: jsdom
implements no layout, so every geometry assertion would pass without proving the
behaviour. The suites use an explicit fake deck (`deck-fixture.js`) instead.

Two suites sit outside that folder, because what they guard is not scroll
arithmetic:

- `test/navigator/viewer-entry-points.test.js`: every route into the viewer
  leaves the mode flags in a state the deck will actually draw. It reads source
  and matches every caller that switches on a content source, so a newly added
  route that forgets the flag fails the test.
- `test/launchpad/reading-keys.test.js`: the arrow keys step verses in the slide
  view and do nothing during a continuous reading; Space asks for the home verse
  in the slide view, plays and pauses a reading, and puts a Quick Insert away
  without moving the reading. It renders the real `Launchpad` under jsdom and
  dispatches real key events.
