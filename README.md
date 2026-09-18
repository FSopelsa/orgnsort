# Artists (Orgnsort)

Artists is a Spicetify v2 custom app for browsing Spotify music as an expandable **artist → album → track** library. It reads saved albums and liked songs, groups them by artist, and keeps each album's native track order. It does not create playlists or change the Spotify library.

## What it does

- Browse Saved Albums, Liked Songs, or both.
- Expand an artist, then an album, to load its complete track list lazily.
- Search artist names, album names, and imported liked-song titles.
- Mark tracks that also occur in your Spotify playlists, with links that open the matching playlists.
- Group by album artist or by credited artists found in imported liked songs.
- Keep separate Spotify album editions by default, with an optional display-only edition grouping.
- Play an album or a selected track in its original album context. **Play in order** explicitly disables shuffle; normal play respects Spotify's current shuffle setting.
- Cache metadata locally, show partial failures, and preserve good cached data when a refresh fails.

The app does not download audio, use a backend, require a client secret, send metadata to a third party, or edit saved music. It is intentionally a library browser rather than a playlist generator.

## Prerequisites

For core development and fixture testing:

- Node.js 20 or newer
- npm (comes with Node.js)
- Git

For installing and testing the app in Spotify:

- Spotify Desktop
- Spicetify CLI, applied to the installed Spotify client

If Spicetify is not installed yet, follow its [Getting Started guide](https://spicetify.app/docs/getting-started). Its [Custom Apps guide](https://spicetify.app/docs/customization/custom-apps) documents the platform-specific install locations and manual registration flow.

The app currently targets the Spicetify v2 custom-app runtime. v3 support is deliberately not claimed yet.

## Quick start after cloning

```bash
git clone https://github.com/FSopelsa/orgnsort.git
cd orgnsort
npm ci
npm run check
```

`npm run check` runs the TypeScript check, all automated tests, and the production bundle. A successful first run means the portable core and build are healthy; it does not by itself prove compatibility with a particular Spotify release.

Useful development commands:

```bash
npm run typecheck       # TypeScript only
npm test                # automated tests only
npm run build           # generate the installable app
npm run preview         # fixture UI at http://127.0.0.1:4173
npm run watch           # rebuild while source files change
```

The preview uses deterministic sample data and simulated playback. It never accesses a Spotify account.

## Install the app in Spotify

There are two useful layouts:

- For a quick trial, clone anywhere and copy the built `dist` contents into Spicetify's `CustomApps/orgnsort` folder.
- For ongoing development, clone this repository directly as `CustomApps/orgnsort`. Then `npm run watch` can rebuild its local `dist` folder while Spicetify watches the app.

### Fastest trial: use the committed build

The repository includes the latest generated files in `dist`, so someone who only wants to try the current iteration can skip Node.js and npm:

1. Clone or download the repository.
2. Copy the contents of `dist` into Spicetify's `CustomApps/orgnsort` folder using the platform-specific copy command below.
3. Follow the registration step below.

For source development, or after changing TypeScript/React files, build first:

```bash
npm run build
```

Then copy the regenerated `dist` contents and continue with the installation steps below.

1. Find Spicetify's user-data directory on the current machine:

   ```bash
   spicetify path userdata
   ```

   If `spicetify` is not on `PATH`, use the executable location from that machine's Spicetify installation. Do not commit that local path to the repository.

2. Install the built app into the returned `userdata` directory under `CustomApps/orgnsort`.

   PowerShell:

   ```powershell
   $userdata = (spicetify path userdata).Trim()
   $target = Join-Path $userdata 'CustomApps\orgnsort'
   New-Item -ItemType Directory -Force -Path $target | Out-Null
   Copy-Item -Path (Join-Path $PWD 'dist\*') -Destination $target -Recurse -Force
   ```

   macOS/Linux shell:

   ```bash
   userdata="$(spicetify path userdata)"
   mkdir -p "$userdata/CustomApps/orgnsort"
   cp -R dist/. "$userdata/CustomApps/orgnsort/"
   ```

   Alternatively, if this repository itself is already cloned into `CustomApps/orgnsort`, building in place is enough.

3. Register and apply the app:

   ```bash
   spicetify config custom_apps orgnsort
   spicetify apply
   ```

   Keep any existing custom-app entries when editing the configuration. The command above adds `orgnsort` to the configured app list; it does not remove other apps.

4. Open Spotify's custom-app navigation and select **Artists**.

The build produces `dist/index.js`, `dist/style.css`, and `dist/manifest.json`. Those are the canonical install artifacts. Root-level `index.js`, `style.css`, and `manifest.json` are retained for conventional manual installs. Keeping the complete `dist` directory is important: some Spicetify CLI versions recursively search an app directory and can otherwise select an `index.js` from an installed dependency under `node_modules`.

For iterative development, run `npm run watch` in one terminal and use Spicetify's watch/apply workflow in another terminal. A first installation still requires `spicetify apply`.

If the app does not appear, confirm that the installed folder contains `index.js` and `manifest.json`, run `spicetify config custom_apps` to check that `orgnsort` is enabled, then run `spicetify apply` and restart Spotify. If the page appears but cannot connect, open Spotify's developer tools (`Ctrl`+`Shift`+`I` on Windows/Linux or `Cmd`+`Option`+`I` on macOS) and inspect the console; Spotify's internal APIs can change between client releases.

## Project layout

| Path | Responsibility |
| --- | --- |
| `src/core/model.ts` | Provider-neutral models and injected ports |
| `src/core/library.ts` | Normalization, grouping, search, edition grouping, track ordering |
| `src/core/cache.ts` | Versioned, account-scoped cache policy |
| `src/core/service.ts` | Source selection, pagination, partial failure, lazy request deduplication |
| `src/adapters/spotify-v2.ts` | All Spotify v2 API calls and response conversion |
| `src/entry-v2.tsx` | v2 startup, host registration, and dependency wiring |
| `src/ui` | React UI using the core and injected ports only |
| `tests` | Core, adapter, UI, and deterministic preview fixtures |
| `scripts/build.mjs` | esbuild entry, host-React binding, and artifact copying |
| `scripts/preview.mjs` | Local fixture server |
| `dist` | Canonical generated install artifacts |

### Architecture boundary

The core never imports Spicetify, React, browser storage, or a transport implementation. The Spotify adapter is the only place that knows about legacy Spotify globals, Cosmos/GraphQL definitions, `Platform.LibraryAPI`, `LocalStorageAPI`, navigation, and playback. This keeps grouping, normalization, caching, and source orchestration reusable.

For a future v3 migration, add a v3 adapter implementing the same ports and a v3 registration entry. The core and most of the UI should remain unchanged; the host-React build binding may also need to move to the v3 runtime.

## Adding functionality

1. Start with a provider-neutral model or port in `src/core/model.ts` if the feature needs a new capability.
2. Implement grouping, normalization, caching, or orchestration in `src/core`; keep it testable without Spotify.
3. Add Spotify-specific request and response mapping only in `src/adapters/spotify-v2.ts`.
4. Wire the behavior through the service and injected UI ports rather than reaching into `globalThis.Spicetify` from a component.
5. Add or update tests, run `npm run check`, and exercise the deterministic fixture with `npm run preview`.
6. Rebuild before installing into Spotify. Do not edit generated `index.js`, `style.css`, or `dist` files by hand.

## Known limits

- Spotify's internal APIs can change. Native `LibraryAPI` is preferred, with constrained Spotify REST fallbacks when native capabilities are absent.
- Saved-library summaries can omit release years and may expose only the primary album artist. Full album details are loaded when expanded.
- Local files without a Spotify album identity, podcasts, playlist contents, complete discographies, and all historical contributions are outside this first version.
- Complete track-title search only covers albums that have already been opened. True whole-artist queue playback and library editing are future work.
- Playlist matches are discovered lazily when an album is first opened. The first lookup scans playlists visible to the current Spotify session, then caches the track-to-playlist index for 15 minutes; unavailable tracks, episodes, and playlist folders are not indexed.
- The first 100 artists are rendered initially; **Show more** reveals additional artists. This is incremental display, not virtual scrolling.
- Caches and expansion preferences are local to the current Spotify account/device. There is no cross-device synchronization.

See [`DEVPLAN.md`](DEVPLAN.md) for the implementation decisions, verification record, and the remaining live-Spotify acceptance gate.
