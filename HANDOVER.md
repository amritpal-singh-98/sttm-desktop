# Handover

Notes for picking this work up on another machine. This branch carries no code of its own —
it is `combined/beta` plus this file.

## Where things are

All branches and tags are on the fork, `amritpal-singh-98/sttm-desktop`. Upstream is
`KhalisFoundation/sttm-desktop` at `7af235dc`, the merge base for everything below.

| Branch | What it is |
| --- | --- |
| `dev` | Akhand Paatth continuous scroll. Open as PR [#2199] against upstream `dev`. |
| `fix/bani-controller` | Bani Controller fixes. No PR opened. |
| `combined/beta` | Both of the above, merged. Only used to build pilot betas. |
| `beta/akhandpatt-pilot` | Packaging overlay used for beta.0 to beta.2. See `packaging/BETA-PILOT.md`. |
| `rescue/*`, `squash/beta1` | Unsquashed snapshots taken before each history rewrite. Archaeology only. |

Released builds are on the fork's releases page: beta.0, beta.2 and beta.7. **beta.7 is the
current one** — it is `combined/beta` at `f63081ac`. beta.2 is the Akhand Paatth-only build that
has been running at the Gurdwara; beta.7 adds the controller work on top and has not been
installed there yet.

The two feature branches do not overlap. `dev` gates existing effects in `ShabadText.jsx` behind
`!akhandpatt`; `fix/bani-controller` changes verse lookup in `verse-selection.js` and
`scroll-to-verse.js`, neither of which `dev` touches. They merge cleanly.

## Building and testing

`packaging/BETA-PILOT.md` covers the build, including the two Windows failures worth knowing
about (missing C++ toolchain, and node-gyp against Python 3.12).

Node 18 is required; newer versions fail on the native modules.

```sh
npm ci
npm test          # jest + eslint + htmlhint
npm run build:local
```

`test/e2e/web-contract.test.js` skips itself unless a clone of `sttm-web` is present at
`$TEMP/sttm-web`. It is the only test that needs anything outside this repo, and it is the one
that will catch the website changing under us — worth cloning before any further controller work.

## What the desktop cannot fix on its own

The phone controller is the web app at sttm.co, so half the protocol lives in a repo with a much
longer release cycle. These are the places where the desktop is working around the website rather
than fixing it. All are handled; they are recorded so the workarounds are not mistaken for
accidents later.

- **Search results carry no line number.** `onShabadClick` in `sttm-web`'s `search.js` emits a
  `shabad` message without `lineCount`. Upstream desktop gated its highlight update on that field,
  so tapping a search result moved nothing. The desktop now derives the position from the verses it
  has loaded and ignores the field entirely.
- **`verseChange` and `homeId` both veto a highlight move.** `Pankti.js` moves its highlight only
  when `verseChange` is true, and separately refuses if `homeId` is present. The desktop has to
  satisfy both, which is why a move message deliberately omits `homeId`.
- **A disconnected phone is never told.** Minting a new code drops the phone back to the PIN
  prompt because its socket closes, not because anything informs it. There is no message for this
  in the protocol.

`test/e2e/web-contract.test.js` asserts each of these against the web app's own source, so if the
website is ever fixed the test fails and the workaround can be removed.

## Decisions worth remembering

- **A verse id does not identify a line.** Gurbani repeats verses, so `verseId` is not unique
  within a pane's list — Rehras Sahib (Taksal) carries verse 471 at both index 98 and index 161,
  and 24 of Anand Karaj's verses appear twice across its 123 lines. Anything that locates a line by
  searching for its verse id finds the first copy. Callers that know the index must pass it; this
  is why `scrollToVerse` takes one. Ordinary Shabads are unaffected — none of the 13,240 repeat.
- **Last write wins between phone and desktop.** A line tapped on a phone that is offline is
  applied when it reconnects, even if the desktop has moved on. Timestamping was considered and
  rejected as more machinery than the situation warrants.
- **Reconnecting re-opens rather than moves.** More traffic, but it is the only way to be sure the
  phone's list matches what the desktop is showing.

## Left undone

- `fix/bani-controller` has no PR. It was held back deliberately; only #2199 was authorised.
- A continuous reading ends at a block boundary for three of the smaller sources. Known limit,
  not a bug — `www/main/viewer/akhandpatt/README.md` explains why closing it is not a one-liner.
- Comment density in the controller files is higher than the rest of `www/main`. Reduced once
  already; still above the prevailing level.

[#2199]: https://github.com/KhalisFoundation/sttm-desktop/pull/2199
