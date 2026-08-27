# Beta pilot builds

This branch (`beta/akhandpatt-pilot`) exists only to package the infinite-scroll Akhand Paatth
work as a standalone beta app for real-world testing at a Gurdwara. It carries **no feature code**
— it is a thin packaging overlay on top of the feature branch, so that the pull request stays
free of build and distribution concerns.

Keep it that way. If a fix is needed, make it on the feature branch and rebase this branch on top.

## What this branch changes, and why

All of it is in `package.json`.

| Change | Reason |
| --- | --- |
| `productName` → `SikhiToTheMax Beta` | Electron derives `userData` from `productName`, so the beta automatically gets its own `%APPDATA%\SikhiToTheMax Beta` — separate preferences, Gurbani database, auth token and single-instance lock. Also gives it a separate install directory and Start Menu entry. |
| `version` → `9.3.2-beta.0` | Mirrors the `master`/beta track that `packaging/release` produces. It also makes `electron-updater` accept prereleases: `allowPrerelease` defaults to true when the running app's own version has a prerelease component, so no code change is needed for the beta to see `beta.1`, `beta.2`, and so on. |
| `build.win.icon` → `assets/STTM-beta.ico`, `build.mac.icon` → `assets/STTM-beta.icns` | Same as the official beta track. Makes the two apps distinguishable in the taskbar. |
| `build.appId` → `org.khalisfoundation.sttm.beta` | **The one deliberate divergence from `packaging/release`.** NSIS derives its uninstall registry key from `UUID.v5(appId)`, so sharing the upstream `appId` would make this installer treat an existing stable SikhiToTheMax install as the same product and uninstall it. The point of the pilot is that the operator can fall back to the stable app, so the two must coexist. |
| `build.publish` → GitHub provider on the fork | Upstream publishes to `s3://sttm-releases`. Left alone, a pilot build would poll the *maintainers'* beta channel and could replace itself with an unrelated build mid-programme. Pointing it at the fork also means fixes can be shipped to the pilot machine during testing. |

The fork is public, so `electron-updater` reads it anonymously — no token is baked into the app.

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

### If the build stops on `No module named 'distutils'`

`mdns` builds through node-gyp 9.4.1, which imports `distutils`. Python removed it in 3.12, so
a machine whose default Python is newer fails here even with a working C++ toolchain. Point
node-gyp at a Python that has it, either 3.11 or a newer one with `setuptools` installed, which
supplies a replacement:

```sh
<python-3.12>/python.exe -m pip install setuptools
$env:PYTHON = "<python-3.12>/python.exe"
```

The same drift breaks the upstream Windows build workflow, which fails on the runner image's
Visual Studio 18 for the same reason: a pinned toolchain meeting a moved environment.

Nothing in the app requires `mdns` directly — `node-mdns-easy` falls back to the pure-JS
`mdns-js` — and the two remaining native modules (`realm`, `sharp`) are both N-API and therefore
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

electron-builder writes `builds/latest.yml` alongside the installer. That file is the update
manifest — without it `electron-updater` has nothing to compare against and silently does nothing.

Create a **pre-release** on the fork tagged `v<version>`, and attach both files:

```sh
gh release create v9.3.2-beta.0 --repo amritpal-singh-98/sttm-desktop --prerelease \
  --title "Akhand Paatth infinite scroll — beta 0" \
  builds/SikhiToTheMaxSetup-9.3.2-beta.0.exe builds/latest.yml
```

## Cutting a subsequent beta

1. Rebase this branch onto the updated feature branch.
2. Bump `version` to the next prerelease (`9.3.2-beta.1`, ...). Nothing else changes.
3. Build, then publish as above.

Installed pilot machines pick it up on next launch.

## Known limitations of a locally produced build

- **Unsigned.** Windows SmartScreen shows "Windows protected your PC"; choose *More info* then
  *Run anyway*. This is not a regression: the official Windows builds are unsigned too — there is
  no `certificateFile` in the build config, no signing secret in `.github/workflows`, and
  `verifyUpdateCodeSignature` is already `false`.
- **Analytics are inert.** `packaging/update-packagejson.js` only injects the Aptabase and Sentry
  keys when the matching environment variables are present, so a local build reports nothing. That
  is the desired behaviour here — a pilot must not pollute the maintainers' dashboards.
- **The `sttm-desktop://` protocol handler is shared with the stable app** and is last-writer-wins
  in `HKCU`. This is pre-existing upstream behaviour, which the official alpha and beta tracks
  already have. It only affects single-sign-on deep links. The scheme is deliberately *not*
  renamed here, because the SikhiToTheMax website redirects logins to that fixed scheme; changing
  it would break login in the beta.
