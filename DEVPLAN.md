# Orgnsort development plan

## Goal

Build a Spicetify v2 custom app named Artists: a searchable, expandable artist → album → track library. Albums remain Spotify albums; the app does not create folders/playlists or change saved music.

## Practical strategy

1. Ship a conventional v2 app (`index.js`, `manifest.json`, `style.css`). Build TypeScript/React with esbuild, using the host React runtime.
2. Keep models, grouping, normalization, pagination, cache policy, and source orchestration in `src/core`, independent of Spotify globals, React, browser storage, and network transports.
3. Put every legacy Spotify API call and Spotify response conversion in `src/adapters/spotify-v2.ts`. Inject storage, data sources, navigation, and playback through typed ports. The v2 entry point only registers/render-wires the app.
4. When v3 is the normal installed runtime, implement a new adapter and registration entry. Reuse core logic and React UI. This project does not claim v3 compatibility today.

## Scope and decisions

- Initial sources: Saved Albums and Liked Songs, independently selectable.
- Expand an album to fetch its complete track list lazily, including albums discovered through a single liked song. Clearly distinguish liked tracks from full albums.
- Mark album tracks that also appear in the user's visible Spotify playlists and link each marker to the matching playlist. Build this index lazily on the first expanded album and cache it briefly to avoid slowing initial library loading.
- Default grouping: album artists; optional credited-artists grouping uses contributors present in imported library tracks. It is not an exhaustive discography/credits index.
- Keep distinct Spotify album IDs/editions separate by default. Optional edition grouping is a display convenience, never a destructive merge.
- Sort artists alphabetically and albums by title/year. Track order is disc number followed by track number.
- Album and track playback uses the original album context. Explicit ordered playback disables shuffle; normal play respects Spotify settings.
- Artist action opens Spotify's artist page; playing a whole artist's collected albums in sequence is deferred until explicit queue management is designed.
- Use account-scoped, versioned, expiring metadata caches; failures must not overwrite good data or masquerade as empty libraries.
- Bound requests/pagination, handle unavailable tracks and retryable failures, show source-specific errors and cached-data status.
- No backend, client secret, telemetry, or third-party data service.

## Implementation stages

### 1. Foundation

- [x] Set up TypeScript, esbuild, host React binding, manifest, build/watch scripts, and reproducible dependency lock.
- [x] Define provider-neutral models, data-source/player/storage ports, and migration boundaries.

### 2. Library engine and adapter

- [x] Implement pure normalization/grouping/filtering and pagination.
- [x] Implement per-source caching and lazy album track retrieval with request deduplication.
- [x] Implement v2 library access, session-scoped storage, playback, and navigation behind one adapter.
- [x] Implement playlist metadata/membership access and playlist navigation behind the same v2 adapter.

### 3. User interface

- [x] Artist/album expansion, search, source toggles, grouping/sort controls, cover art and ordered tracks.
- [x] Show playlist membership markers and clickable matching playlist links on expanded tracks.
- [x] Loading, retry, empty, stale-cache and partial-failure states; keyboard-accessible controls.
- [x] Persist preferences/expansion; bound large artist lists with incremental display.

### 4. Verification and installation

- [x] Test grouping with collaborations, duplicate IDs/editions, multidisc ordering, and search.
- [x] Test pagination, failed refresh/cache recovery, cache corruption/expiry, and concurrent album requests.
- [x] Typecheck and build; verify the v2 render contract and no accidental bundled React.
- [x] Exercise the rendered UI with deterministic fixture data.
- [x] Apply to installed Spotify and verify deployed route plus Artists navigation entry.
- [ ] Verify real library loading, album expansion and playback inside Spotify (desktop automation limitation; see record below).
- [x] Document run/install commands, limitations, and the v3 migration seam.

## Follow-up work

Selected-playlist imports, followed-artist discographies, complete contribution indexing, library write actions, optional startup context-menu extension, virtualized rows if real library sizes warrant them, and opt-in playlist export. These are not prerequisites for this first version.

## Evidence and references

- Installed CLI: 2.45.0; config backup records Spotify 1.2.99.317. Verify live compatibility before declaring the integration tested.
- https://spicetify.app/docs/development/custom-apps
- https://spicetify.app/docs/development/api-wrapper/methods/platform
- https://github.com/spicetify/spicetify-creator (deprecated; use direct esbuild)
- https://github.com/spicetify/modules (future migration reference)

## Progress / verification record

### Implemented and deployed (2026-09-11)

- The core, Spotify v2 adapter and React UI are implemented. The production bundle uses host React and exposes the conventional global `render()` entry.
- `spicetify apply` succeeded on CLI 2.45.0. The deployed JavaScript route, stylesheet and manifest were inspected; the Artists navigation entry was observed in Spotify's accessibility tree.
- A deployment-path issue was found and fixed: this CLI recursively searches child folders for `index.js`, which can accidentally select a dependency when the source checkout contains `node_modules`. The build now places a complete installable app in `dist`, and `spicetify path -a orgnsort` resolves to that directory. Root artifacts remain available for manual installs.

### Verification completed on resume (2026-09-12)

- `npm run check` passed: TypeScript, all 16 automated tests, and the production build. Tests cover pure library logic, caching/pagination, adapter response conversion and playback arguments, plus rendered React interactions.
- The local browser fixture was visually inspected. Artist/album expansion, accent-insensitive search (`bjork` finds Björk), ordered-play and specific-track playback callbacks were exercised. Playback here is simulated, not Spotify audio.
- Corrected the preview-only fixture so other albums use unique track IDs and their own artists, with explicitly named sample tracks. Namespaced preview storage to avoid stale fixture data. The corrected fixture was reloaded and checked; TypeScript passed again. This fixture is excluded from the Spotify bundle.
- Reconfirmed `spicetify path -a orgnsort` resolves to `dist`; `node --check` passed for Spotify's deployed route.
- Initial sandbox-only preview/test failures were environmental (directory access and Windows account-info lookup). Approved execution outside that sandbox passed.

### Remaining live-runtime gate

The native Spotify screenshot API reported `SetIsBorderRequired` / unsupported interface, and element clicks failed because coordinate geometry was unavailable. Accessibility text confirmed registration, but it did not establish successful in-app data fetching or playback. Do not treat build/apply success or fixture playback as proof of live compatibility.

Manual acceptance: open Artists, load Saved Albums and Liked Songs separately and together, expand an artist and album, verify disc/track order, then test a specific track and Play in order. For a known playlist track, confirm the membership marker appears, the playlist name opens the correct Spotify playlist, and a refresh does not lose the index. Confirm refresh and reopening preserve the expected state. Large real libraries, unavailable tracks, account switching and Spotify update compatibility still need live validation.

The initial view covers saved albums and albums discovered through liked songs, not every release or contribution by every artist. Saved-library summaries may omit years; full discography and richer metadata enrichment remain follow-up work. The v3 adapter/registration migration is intentionally deferred until the target runtime is established.
