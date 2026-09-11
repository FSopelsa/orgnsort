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

- [ ] Set up TypeScript, esbuild, host React binding, manifest, build/watch scripts, and reproducible dependency lock.
- [ ] Define provider-neutral models, data-source/player/storage ports, and migration boundaries.

### 2. Library engine and adapter

- [ ] Implement pure normalization/grouping/filtering and pagination.
- [ ] Implement per-source caching and lazy album track retrieval with request deduplication.
- [ ] Implement v2 library access, session-scoped storage, playback, and navigation behind one adapter.

### 3. User interface

- [ ] Artist/album expansion, search, source toggles, grouping/sort controls, cover art and ordered tracks.
- [ ] Loading, retry, empty, stale-cache and partial-failure states; keyboard-accessible controls.
- [ ] Persist preferences/expansion; bound large artist lists with incremental display.

### 4. Verification and installation

- [ ] Test grouping with collaborations, duplicate IDs/editions, multidisc ordering, and search.
- [ ] Test pagination, failed refresh/cache recovery, cache corruption/expiry, and concurrent album requests.
- [ ] Typecheck and build; verify the v2 render contract and no accidental bundled React.
- [ ] Exercise the rendered UI with deterministic fixture data.
- [ ] Apply to the installed Spotify and check live loading/playback if runtime access is available. Record exact verification limits.
- [ ] Document run/install commands, limitations, and the v3 migration seam.

## Follow-up work

Selected-playlist imports, followed-artist discographies, complete contribution indexing, library write actions, optional startup context-menu extension, virtualized rows if real library sizes warrant them, and opt-in playlist export. These are not prerequisites for this first version.

## Evidence and references

- Installed CLI: 2.45.0; config backup records Spotify 1.2.99.317. Verify live compatibility before declaring the integration tested.
- https://spicetify.app/docs/development/custom-apps
- https://spicetify.app/docs/development/api-wrapper/methods/platform
- https://github.com/spicetify/spicetify-creator (deprecated; use direct esbuild)
- https://github.com/spicetify/modules (future migration reference)

## Progress / verification record

Implementation started. Results will be recorded here after verification.
