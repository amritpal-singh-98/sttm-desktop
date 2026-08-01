# Beta pilot builds

This branch (`beta/akhandpatt-pilot`) exists only to package the infinite-scroll Akhand Paatth
work as a standalone beta app for real-world testing at a Gurdwara. It carries **no feature code**
-- it is a thin packaging overlay on top of the feature branch, so that the pull request stays
free of build and distribution concerns.

Keep it that way. If a fix is needed, make it on the feature branch and rebase this branch on top.

## What this branch changes, and why

Everything below is in `package.json`, apart from one added file.

| Change | Reason |
| --- | --- |
| `productName` -> `SikhiToTheMax Beta` | Electron derives `userData` from `productName`, so the beta automatically gets its own `%APPDATA%\SikhiToTheMax Beta` -- separate preferences, Gurbani database, auth token and single-instance lock. Also gives it a separate install directory and Start Menu entry. |
| `version` -> a `9.3.2-beta.N` prerelease | Mirrors the `master`/beta track that `packaging/release` produces. It also makes `electron-updater` accept prereleases: `allowPrerelease` defaults to true when the running app's own version has a prerelease component, so no code change is needed for the beta to see `beta.1`, `beta.2`, and so on. |
| `build.win.icon` -> `assets/STTM-beta.ico`, `build.mac.icon` -> `assets/STTM-beta.icns` | Same as the official beta track. Makes the two apps distinguishable in the taskbar. |
| `build.appId` -> `org.khalisfoundation.sttm.beta` | **The one deliberate divergence from `packaging/release`.** NSIS derives its uninstall registry key from `UUID.v5(appId)`, so sharing the upstream `appId` would make this installer treat an existing stable SikhiToTheMax install as the same product and uninstall it. The point of the pilot is that the operator can fall back to the stable app, so the two must coexist. Confirmed after installing: the beta registers under `324199ed-7dd4-58ac-848a-b7db64ec13f4`, where the stable app would use `d1816815-e720-53cb-a6b9-090f127c4be2`. |
| `build.publish` -> GitHub provider on the fork | Upstream publishes to `s3://sttm-releases`. Left alone, a pilot build would poll the *maintainers'* beta channel and could replace itself with an unrelated build mid-programme. Pointing it at the fork also means fixes can be shipped to the pilot machine during testing. |
| `build.publish.channel` -> `beta` | `electron-updater` derives the channel from the tag's prerelease identifier and so asks for `beta.yml` first, falling back to `latest.yml` only after a 404. Setting this makes electron-builder emit `beta.yml`, so the first request succeeds instead of relying on the fallback. |

The fork is public, so `electron-updater` reads it anonymously -- no token is baked into the app.

One file is added: `beta-diagnostics.js`, described below.

## Diagnostics

A pilot only pays for itself if a fault reported from a Gurdwara can actually be diagnosed. The
beta therefore records its session to `%APPDATA%\SikhiToTheMax Beta\logs\main.log`, interleaved
with the updater output already written there.

`beta-diagnostics.js` is driven entirely from the main process, through public Electron events and
`executeJavaScript`. **It touches no application code**, so the feature source shipped to pilot
machines is byte-identical to the source under review in the pull request -- a pilot that tests
different code from the one being merged is not a pilot. It also means this branch never conflicts
with the feature branch on a rebase.

Recorded:

| Prefix | Contents |
| --- | --- |
| `[session]` | App and Electron versions, OS, and the display topology -- re-logged whenever a monitor is added, removed or reconfigured. |
| `[settings]` | The settings governing the scroll (mode, autoplay, speed, font size, line spacing, larivaar, translations), logged at startup and then **only when one changes**, so a trace can be read against what the operator had configured. |
| `[scroll:preview]`, `[scroll:projection]` | The Akhand Paatth scroll trace from `scroll-debug.js`, labelled by surface. The two decks scroll in lock-step and a fault usually shows in only one, so telling them apart is the first thing anyone needs. |
| `[renderer:...]` | Renderer warnings, errors, crashes (`render-process-gone`) and hangs. |
| Unhandled | Main-process exceptions and rejections, via `log.catchErrors({ showDialog: false })` -- logged without ever putting a dialog on the projection screen. |

Cost. The scroll trace records discrete deck decisions (seed, append, prepend, prune, anchor
compensation), not frames, so it accumulates in the renderer's existing bounded ring buffer and is
drained in one batch every 5 seconds; the render thread performs no I/O and never crosses the
process boundary per event. Measured at roughly 125 KB/hour under continuous scrolling, so a
48-hour Akhand Paatth produces about 6 MB. `main.log` rotates to `main.old.log` at 8 MB, bounding
disk use at 16 MB whatever happens.

To collect logs from a pilot machine, copy that `logs` folder. Nothing in it is personal beyond
the Gurbani being displayed.

## Building

Requires Node 18 and a completed `npm ci`.

```sh
npm run build:local
npx electron-builder --win --x64 --publish never
```

`--publish never` keeps the build local; see the next section for publishing.

### If the machine has no Visual Studio C++ toolchain

Add `--config.npmRebuild=false`. electron-builder otherwise tries to compile the native `mdns`
module and stops.

```sh
npx electron-builder --win --x64 --publish never --config.npmRebuild=false
```

Nothing in the app requires `mdns` directly -- `node-mdns-easy` falls back to the pure-JS
`mdns-js` -- and the two remaining native modules (`realm`, `sharp`) are both N-API and therefore
ABI-stable across Node and Electron. The only expected casualty is Chromecast device discovery,
which the projector-driven pilot does not use. Prefer a machine with the toolchain for any build
where Chromecast matters.

### If 7-Zip fails to create symbolic links

electron-builder downloads a `winCodeSign` bundle that contains macOS symlinks. Creating those on
Windows needs Administrator or Developer Mode. Rather than elevate, pre-populate the cache without
them:

```powershell
$cache = "$env:LOCALAPPDATA\electron-builder\Cache\winCodeSign"
& node_modules\7zip-bin\win\x64\7za.exe x "$cache\<downloaded>.7z" "-o$cache\winCodeSign-2.6.0" -y '-xr!darwin'
```

## Publishing a release the pilot machine can update to

This is only needed to ship fixes *during* the pilot. For day one the installer can simply be
copied to the machine.

electron-builder writes `builds/beta.yml` alongside the installer. That file is the update
manifest -- without it `electron-updater` has nothing to compare against and silently does nothing.
It is named for the channel rather than `latest.yml` because `electron-updater` derives the channel
from the tag's prerelease identifier and requests `beta.yml` first.

Create a **pre-release** on the fork tagged `v<version>`, and attach both files:

```sh
$VERSION = "9.3.2-beta.1"
gh release create "v$VERSION" --repo amritpal-singh-98/sttm-desktop --prerelease `
  --title "Akhand Paatth infinite scroll -- $VERSION" `
  "builds/SikhiToTheMaxSetup-$VERSION.exe" builds/beta.yml
```

The same can be done through the GitHub web interface: *Releases* -> *Draft a new release*, create
the tag, tick *Set as a pre-release*, and attach both files.

Once published, an installed build logs the outcome of its check on the next launch:

```
Checking for update
Update for version 9.3.2-beta.0 is not available (latest version: 9.3.2-beta.0, downgrade is disallowed).
```

That line confirms the whole chain -- the fork is reachable, the beta channel resolved, and the
manifest parsed. Before the release existed the same check failed with an XML parse error, so it is
a useful thing to look for when a new beta does not appear to be reaching the pilot machine.

## Installing on a pilot machine

The beta installs **alongside** the normal SikhiToTheMax rather than replacing it, so if anything
goes wrong during a programme the operator can close it and open the usual app, which is untouched
and still has its own settings and database.

1. Close SikhiToTheMax Beta if a previous version is already running -- the installer cannot
   replace files that are in use, and says so up front.
2. Copy `SikhiToTheMaxSetup-<version>.exe` to the machine and run it.
3. Windows will show **"Windows protected your PC"**. Choose **More info**, then **Run anyway**.
   This appears because the installer is not code-signed, which is also true of the official
   SikhiToTheMax builds.
4. The installer requests administrator rights, so a UAC prompt follows. It creates a separate
   **SikhiToTheMax Beta** entry in the Start Menu, with the grey beta icon.
5. **The first launch downloads the Gurbani database (around 215 MB), so the machine needs an
   internet connection for that first run.** It has its own copy, separate from the normal app's.
   Later launches work offline.

### If the installer says the app "cannot be closed"

Partway through, the installer may show *"SikhiToTheMax Beta cannot be closed. Please close it
manually and click Retry to continue."* **Click Retry, not Cancel.**

The message is misleading. electron-builder reuses it for two unrelated failures, and this is the
second one: `extractAppPackage.nsh` shows it when the atomic copy from the temporary extraction
folder into the install folder fails five times in a row, which on a clean machine is normally
antivirus holding the 166 MB executable open while it scans it. Nothing needs closing -- verified
here by watching the process list throughout a failing install, where the only matching process was
the installer itself.

Retry falls through to a fallback that extracts straight into the install folder and generally
succeeds. Cancel aborts the install outright, leaving nothing behind.

To go back to the normal app, just open SikhiToTheMax as usual -- nothing needs uninstalling. The
beta can be removed at any time from *Add or remove programs*, where it appears as its own entry.

If something goes wrong, send the folder
`%APPDATA%\SikhiToTheMax Beta\logs` (paste that into the Explorer address bar). It contains the
session log described above, which is normally enough to reconstruct what happened.

## Cutting a subsequent beta

1. Rebase this branch onto the updated feature branch.
2. Bump `version` to the next prerelease (`9.3.2-beta.1`, ...). Nothing else changes.
3. Build, then publish as above.

Installed pilot machines pick it up on next launch.

## Known limitations of a locally produced build

- **Unsigned.** Windows SmartScreen shows "Windows protected your PC"; choose *More info* then
  *Run anyway*. This is not a regression: the official Windows builds are unsigned too -- there is
  no `certificateFile` in the build config, no signing secret in `.github/workflows`, and
  `verifyUpdateCodeSignature` is already `false`.
- **Analytics are inert.** `packaging/update-packagejson.js` only injects the Aptabase and Sentry
  keys when the matching environment variables are present, so a local build reports nothing. That
  is the desired behaviour here -- a pilot must not pollute the maintainers' dashboards.
- **The `sttm-desktop://` protocol handler is shared with the stable app** and is last-writer-wins
  in `HKCU`. This is pre-existing upstream behaviour, which the official alpha and beta tracks
  already have. It only affects single-sign-on deep links. The scheme is deliberately *not*
  renamed here, because the SikhiToTheMax website redirects logins to that fixed scheme; changing
  it would break login in the beta.
