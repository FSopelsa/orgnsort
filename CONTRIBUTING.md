# Contributing

## Development loop

```bash
npm ci
npm run check
npm run preview
```

Make source changes under `src` or `tests`, then run `npm run check` before opening a pull request. Use the preview server for UI work; its data and playback are deterministic and do not require Spotify credentials.

## Boundaries to preserve

- Keep the core provider-neutral. Do not import Spicetify globals into `src/core` or `src/ui`.
- Keep all Spotify v2 calls and response-shape conversion in `src/adapters/spotify-v2.ts`.
- Keep playlist indexing provider-neutral in `src/core/service.ts`; only the adapter should know Spotify playlist endpoints and URI shapes.
- Prefer injected ports for storage, data sources, navigation, and playback.
- Preserve account-scoped cache keys and expiry behavior.
- Do not edit generated root or `dist` artifacts by hand; regenerate them with `npm run build`.

## Pull request checklist

- [ ] `npm run check` passes.
- [ ] Tests cover new grouping, cache, adapter, or UI behavior as appropriate.
- [ ] Playlist-related changes cover membership indexing and navigation when applicable.
- [ ] The fixture preview still starts and exercises the changed path.
- [ ] No machine-specific paths, credentials, or Spotify account data were added.
- [ ] README or `DEVPLAN.md` is updated when behavior or setup changes.
- [ ] Generated artifacts are rebuilt when source changes affect the installed app.
