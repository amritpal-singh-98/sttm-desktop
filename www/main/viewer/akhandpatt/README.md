# Akhand Paatth infinite scroll

Continuous "teleprompter" scrolling for Akhand Paatth view: the Gurbani flows
smoothly past a centre line and runs on into the next Shabad indefinitely,
instead of the reader clicking from slide to slide.

Reached from `ShabadDeck`, which drives `useAkhandpattScroll` only when the
`akhandpatt` user setting is on but computes `layout-revision` on every render,
and from `AutoPlayIcon`, which reads `scroll-config.js` so that its slider and
the scroll loop cannot disagree about the speed bounds. `module-boundary.test.js`
holds that list to exactly those three.

This folder is logic only. The controls the operator sees are components in
`viewer/Slide/` -- `AutoPlayIcon` (play/pause, speed) and `SpacingTools` -- and
the layout lives in `src/scss/viewer/verse-slide/_verse-slide.scss` (the verse
boxes and both spacing axes), `src/scss/viewer/shabad-deck/_shabad-deck.scss`
(the scrolling container) and `src/scss/_akhandpatt.scss` (the loading state).

## Vocabulary

The words below are used throughout this folder and are load-bearing -- several
of the design decisions only make sense once the distinctions are clear.

| Term          | Meaning                                                                                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gurbani       | The scripture itself; the text being displayed.                                                                                                                                 |
| Shabad        | One composition. The unit the database indexes and this feature loads and drops. Lengths vary enormously, from two verses to several hundred.                                   |
| Verse         | One line of a Shabad, and the unit everything here measures: a `verseId` identifies it, `data-verseid` marks its element, and the scroll anchor is expressed against it.        |
| SGGS          | Sri Guru Granth Sahib, the scripture read continuously during an Akhand Paatth. Its Shabads run `1..5540` and are the only ones this feature scrolls on into.                   |
| Bani          | A named, finite selection -- Japji Sahib, Rehras Sahib, a ceremony. Also loaded into the deck, but it _ends_: there is no "next", so infinite scrolling is off for these.       |
| Akhand Paatth | An unbroken cover-to-cover reading of SGGS, taking around 48 hours in relay. The reason this feature exists.                                                                    |
| Sangat        | The congregation, watching the projection.                                                                                                                                      |
| Larivaar      | Gurmukhi written without spaces between words, as in the original manuscripts. A display option, and one that changes verse heights -- hence its place in `layout-revision.js`. |

## Modules

| File                     | Responsibility                                                                                                                                                                                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useAkhandpattScroll.js` | Owns the scroll loop, mouse wheel handling, seeking to a line, just-in-time loading and pruning, and cross-window sync. The helpers below keep this file focused on behaviour rather than arithmetic.                                                           |
| `shabad-window.js`       | Pure model of the loaded window of Shabads -- append / prepend / drop, with no DOM or React. Unit-tested.                                                                                                                                                       |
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

The related styling rule -- that everything contributing to a verse's height must
be viewport-relative so the preview stays a true scaled replica -- lives in
`www/src/scss/viewer/verse-slide/_verse-slide.scss`.

## The three settle loops

Layout does not finish when React commits. Fonts arrive late, a resize animates
over many frames, and a newly mounted Shabad inflates as its Gurmukhi loads --
all of which move the Gurbani out from under the reader unless something holds
it. `useAkhandpattScroll` runs three short correction loops for this. They look
alike and are not interchangeable:

| Loop                                            | Triggered by                                         | Corrects                                                 | Stops when                                                                                             |
| ----------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `startSeekSettle`                               | Opening or seeking to a line                         | Pins that verse to its target position on screen         | A fixed window, plus a one-shot `document.fonts.ready` re-pin for a cold font load that finishes later |
| `startAnchorSettle`                             | A Shabad prepended above the reader                  | Adds the measured growth above the anchor to `scrollTop` | The height holds steady for a run of frames, after a minimum floor and under a cap                     |
| The viewport repair, inside the main frame loop | The container resizing, or `layoutRevision` changing | Re-resolves the held content anchor to a scroll position | `scrollHeight` holds steady, or the backstop expires                                                   |

`document.fonts.ready` is the honest signal for the first, because that is where
a cold font load actually bites. It would add nothing to the other two: a prepend
mid-reading and a resize both happen long after the fonts have loaded, so the
promise is already resolved and the loops still have to watch the layout itself.

## Who moves the deck

Every change to the scroll position goes through `setScrollTop`, or through
`writeScrollPosition` beneath it. That is a rule rather than a convention: the
position is held as a float and written as a whole pixel plus a transform (see
"Smoothness on the projection" below), so a caller that assigned
`container.scrollTop` itself would leave the float behind and lose the fraction
on every frame after.

Six movers ask for a position -- the three correction loops above, plus the
autoscroll, the wheel and a seek. They are held apart by what each one checks
before it writes, not by the order they run in: `requestAnimationFrame`
guarantees no ordering between separately registered callbacks.

| Mover | Runs | Stands down for |
| --- | --- | --- |
| the scroll step | every frame while playing | a pause, a wheel gesture, a seek |
| the wheel glide | every frame while easing to where the wheel asked | nothing: it *is* the gesture, and cancels the seek settle as it starts |
| a seek | once, when a verse is chosen | nothing: it cancels the anchor settle first |
| the seek settle | a short run of frames after a seek | nothing: it *is* the seek that the others stand down for |
| the viewport repair | every frame while the layout is unsettled | a wheel gesture, a seek |
| the anchor settle | a short run of frames after a Shabad is prepended | nothing, deliberately |

Those columns leave two pairs able to write in the same frame, and neither is a
problem, for different reasons.

**The scroll step and the viewport repair**, while a reflow settles under a
playing reading. They disagree by a single frame of scroll, three or four
pixels, and only until the repair window closes.

**A seek and a wheel glide**, if a verse is chosen within a few hundred
milliseconds of a notch. Nothing on the seek path clears the wheel's target, so
the glide keeps easing towards where the wheel asked while the seek settle pulls
towards the chosen line. The seek wins by construction -- `SEEK_SETTLE_MS`
outlasts `WHEEL_RESUME_DELAY_MS`, and the settle re-measures from live geometry
every frame while the glide only eases -- and measured across seventeen
overlapping gestures on the live app, the largest backward step was one pixel
and the line always came to rest on the centre. Cancelling the glide on seek
would be tidier on paper and buys nothing observable.

The sixth mover is not covered by the column at all, and does not need to be:
the anchor settle moves the deck *by* how far the content above it grew rather
than *to* a position of its own, so it composes with whatever else is running --
and it shifts the wheel glide's target by the same amount, leaving a gesture in
flight on course.

### Why the scroll step and the anchor settle are still two loops

The hazard in concurrent writers is that the second overwrites the first and the
frame's advance is lost. That did happen, and the ordering was not the cause: the
settle loops used to rebuild their base from `container.scrollTop`, which is
truncated to a whole pixel, so each of them silently discarded the fraction the
step had just accumulated. Across sixty frames of a 636-pixel advance it cost 35
pixels. Reading the float instead costs nothing, and once it does, running the
two loops in the opposite order changes the result by 0.3 pixels.

Both numbers are pinned in `scroll-motion.test.js`, which drives the same frames
in both orders and asserts they agree. A future mover that reintroduces an
absolute base fails it whichever order it runs in, which is the property that
merging the loops would have bought -- without moving the hot path.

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
display renders 3, 4, 3, 3, 4 -- plainly visible at reading speed. A 2x laptop
screen has a 0.5px quantum and does not show it, so the fault is invisible on
the machine most operators develop and rehearse on. The whole pixels go to
`scrollTop`, where every measurement in the hook still finds them, and the
remainder is carried as a `translateY` on the content wrapper, which paints at
sub-pixel precision. A transform is purely visual, so `scrollHeight`,
`offsetTop` and the anchor geometry are untouched.

## When the reading position is forgotten

`reading-position.js` answers "where had this reading got to?" without knowing why
it is being asked, so the hook alone can tell a remount -- which should resume --
from a new intention, which must not. It is dropped when the reader opens a
different Shabad, when they select a verse the deck has already pruned away, and
when they leave Akhand Paatth view. Every bug in this area has been a missing one
of those three rather than a fault in the module, so all three are asserted in
`test/viewer/akhandpatt/reading-position.test.js`.

## Casting

`user-settings.json` notes that this view is unavailable while casting, and
upstream tried to enforce that by writing
`slide-layout.display-options.akhandpaatt` when a cast session starts. Nothing
has read that path since the store was introduced, so the enforcement has never
once run: the note is a caveat to the operator, not a promise that the app will
change the setting for them.

Reviving it is not a rename. `akhandpatt` is persisted, so enforcing it means a
cast session mutates a saved preference and has to hand it back afterwards -- and
`cast-session-stopped` does not fire when the app quits, so quitting mid-cast
would strand the operator's reading mode off across restarts. A dormant path that
silently disables a persisted setting is worse than no path at all, so there is
deliberately none; `test/viewer/akhandpatt/casting-leaves-the-setting-alone.test.js`
holds that line.

Doing it properly means suppressing the *view* without touching the *setting*, the
way `akhandpattView` in `ShabadDeck` already handles misc slides. That belongs in
a change that can actually exercise a Chromecast.

## What the frame loop costs

The scroll step and the frame loop that holds the anchor are separate callbacks,
so the browser sees write -> read -> write -> read and recalculates style twice
per frame rather than once. Merging them, with every read taken before any write,
would roughly halve that.

It was measured before it was left alone. Over a five-minute continuous reading,
all of this feature's JavaScript accounted for 0.4% of wall time (81ms of 20s)
and the main thread was idle 87% of it, while the GPU sat at 89% -- three
full-screen composites per frame, one of them a DisplayLink capture over USB.
`Layout` fired 0.00 times per frame, because the sub-pixel transform moves a
compositor layer rather than dirtying layout, and the JS heap stayed flat at
40MB with the layer count constant. The bottleneck is not on the thread the
restructuring would save time on.

The same measurements are why `verse-elements.js` still calls `querySelectorAll`
each frame instead of caching the node list. A microbenchmark will say a cached
array is far faster; that benchmark runs under jsdom, whose selector engine is
not a proxy for Blink's, and the real profile puts the whole frame loop inside a
rounding error. A cache would have to be invalidated on every mount, prune,
reflow and setting change -- the precise failure mode the window model exists to
avoid -- to buy back nothing measurable.

## Where the view modes live

`akhandpatt` and `isMiscSlide` are two independent booleans that between them
select one of three mutually exclusive things to draw. A single mode value
would make that explicit and make the impossible combination unrepresentable,
and every route into the viewer would stop having to remember to clear the
flags by hand.

That change does not belong to this feature. The flags are upstream, read by
components this feature does not otherwise touch, and cleared by hand at sixteen
call sites across the navigator, the addons and the shared slide hook --
converting them would rewrite a large amount of code this feature only reads,
for no change in behaviour. What it owes instead is that those sites stay
correct, which `test/navigator/viewer-entry-points.test.js` asserts by walking
the source rather than by listing the sites known today.

## Why the hook is one file

`useAkhandpattScroll.js` is large, and deliberately so. Everything that can be
reasoned about on its own has already been lifted out into the modules above:
the window model, the database reads, the anchor arithmetic, the DOM contract,
the reflow token, the tunables. Each of those is separately testable, and is
separately tested.

What is left is a single state machine over shared mutable refs -- is a gesture
in progress, is a seek settling, is a load in flight, is this window following
another -- where almost every effect has to consult almost all of them. Splitting
it along the obvious seams (autoscroll, wheel, seek, just-in-time loading,
cross-window sync) would not remove that coupling; it would move it into a bag of
refs threaded through five hook signatures, and make the sequencing between them
harder to see rather than easier. The size is a property of the problem, and the
comments carry the reasoning that the file structure otherwise would.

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
speed/timing contracts. They deliberately run under Node rather than jsdom: jsdom
implements no layout, so every geometry assertion would pass without proving the
behaviour. The suites use an explicit fake deck (`deck-fixture.js`) instead.

Two suites sit outside that folder, because what they guard is not scroll
arithmetic:

- `test/navigator/viewer-entry-points.test.js` -- every route into the viewer
  leaves the mode flags in a state the deck will actually draw. This one reads
  source, because the rule it asserts is about *all* callers, including ones not
  written yet; it cannot be expressed by exercising the callers that exist.
- `test/launchpad/verse-stepping-keys.test.js` -- the arrow keys step verses in
  the slide view and do nothing during a continuous reading. This one renders the
  real `Launchpad` under jsdom and dispatches real key events, because a source
  scan for the guard would keep passing if the guard were computed and never
  consulted.
