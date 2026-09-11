# Artists / Orgnsort

A Spicetify v2 custom app for browsing Saved Albums and Liked Songs as an expandable **artist → album → track** collection.

## Use

Open **Artists** in Spotify's custom-app navigation (top-left corner - next to '<  >' ). Choose Saved albums, Liked songs, or both. Expand an artist, then an album. Album expansion loads the complete album, even when only one song is liked. Click a track to start there in the album context. **Play in order** explicitly turns Spotify shuffle off; the round play button respects the current shuffle setting.

Search matches artist names, album names, and imported liked-song titles. It does not search every track in unopened albums. **Credited artists** includes contributors found on imported liked tracks; it does not discover an artist's full discography. **Group editions** combines likely remaster/deluxe variants visually and exposes an edition selector; nothing is deleted or merged in Spotify.

The app never creates playlists, changes saved music, downloads audio, or sends data to third-party services. Metadata and preferences stay in account-scoped Spotify local storage. Source caches expire after 15 minutes; album tracks after 24 hours. Refresh library re-reads enabled sources. Failed refreshes preserve cached data and show an error.

## Develop

Use Node.js with npm (verified on Node 26.3.0). From this directory:

```powershell
npm ci
npm run check
npm run watch
```

`npm run check` runs TypeScript checks, automated tests, and the production build. React is a development/test dependency; the production bundle uses Spotify's React instance.

`npm run preview` serves the same UI with clearly labeled sample data at `http://127.0.0.1:4173`. Playback is simulated. It does not access your Spotify account.

The build writes `dist/index.js`, `dist/style.css`, and `dist/manifest.json`; root-level artifacts are also kept for manual installation. **Keep the `dist` folder:** Spicetify 2.45 recursively picks the first child directory containing `index.js`. Without `dist`, it can accidentally choose an npm dependency from `node_modules`.

## Install / apply on this PC

This checkout is already in `C:\Users\F\AppData\Roaming\spicetify\CustomApps\orgnsort`. The config currently includes `orgnsort`.

```powershell
npm run build
& 'C:\Users\F\AppData\Local\spicetify\spicetify.exe' path -a orgnsort
# Verify the resolved path ends in orgnsort\dist.
& 'C:\Users\F\AppData\Local\spicetify\spicetify.exe' apply
```

For a new installation, copy only the three files from `dist` into a new `CustomApps\orgnsort` folder, then run `spicetify config custom_apps orgnsort` and `spicetify apply`. This appends to existing apps.

For iterative development, keep `npm run watch` running and run `spicetify watch -a` in another terminal. Use the absolute executable path above if Spicetify is not on PATH. The first installation still needs `apply`.

## Architecture / future v3 migration

| Location | Responsibility |
| --- | --- |
| `src/core/model.ts` | Provider-neutral models and data, storage, player ports |
| `src/core/library.ts` | Text normalization, artist grouping, search, edition grouping, track ordering |
| `src/core/cache.ts` | Versioned cache policy; injected storage and clock |
| `src/core/service.ts` | Source selection, pagination, partial failure, lazy deduplicated album requests |
| `src/adapters/spotify-v2.ts` | All Spotify API calls, response conversions, account storage, navigation and playback |
| `src/entry-v2.tsx` | v2 render registration, bounded startup wait and dependency wiring |
| `src/ui` | React UI using only the core and injected ports |

For v3, add an adapter implementing the same ports and an entry point registering the page with the new runtime. Replace the host-React build binding as needed. The UI and core require no direct Spotify API rewrites. No v3 compatibility is claimed until tested against that runtime.

## Current limits

- Spotify internal APIs may change. Native LibraryAPI is preferred; REST fallbacks apply when native capabilities are absent. Native runtime errors are shown explicitly rather than silently switching pagination backends mid-scan.
- Native saved-album summaries may lack release year and may expose only their primary artist. Album details are fetched on expansion; sorting puts unknown years last.
- Local files without a Spotify album identity are skipped. This release does not catalog podcasts, playlist contents, or complete discographies.
- Search of complete album track lists, true artist-collection queue playback, and library editing are future work. Artist arrow buttons open the native Spotify artist page.
- At most 100 artists are initially rendered; **Show more** reveals the next 100. This is incremental display, not virtual scrolling.
- Album caches and expansion preferences are local to this device/account; there is no cross-device sync. Storage quota failures do not prevent browsing.

See [DEVPLAN.md](DEVPLAN.md) for milestones and the actual verification record.
