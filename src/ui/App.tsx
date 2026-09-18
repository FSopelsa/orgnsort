// React presentation layer. It consumes the service and player ports, so UI
// behavior can be previewed and tested without loading Spotify itself.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Album, PlayerPort, Preferences, SourceId, StoragePort, Track } from '../core/model';
import { readPreferences } from '../core/model';
import { buildLibrary, type LibraryAlbum } from '../core/library';
import { LibraryService, type PlaylistLookup, type PlaylistMatchesResult, type SourceResult, type TracksResult } from '../core/service';

export interface AppProps { service: LibraryService; player: PlayerPort; storage: StoragePort; playlists?: PlaylistLookup }
const sourceNames = { albums: 'Saved albums', liked: 'Liked songs' };
const duration = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

// A failed cover image falls back to a lightweight local placeholder.
function Cover({ album }: { album: Album }) {
  const [failed, setFailed] = useState(false);
  return album.image && !failed ? <img className="org-cover" src={album.image} alt="" loading="lazy" onError={() => setFailed(true)} /> : <span className="org-cover org-placeholder" aria-hidden="true">♫</span>;
}

function AlbumRow({ row, service, player, playlists, open, toggle, likedIds }: {
  row: LibraryAlbum; service: LibraryService; player: PlayerPort; playlists?: PlaylistLookup; open: boolean; toggle(): void; likedIds: Set<string>
}) {
  // Album tracks are fetched only after expansion; edition selection changes
  // the identity used for that lazy request.
  const [selected, setSelected] = useState(row.album.id);
  const album = row.editions.find(a => a.id === selected) || row.album;
  const [result, setResult] = useState<TracksResult>();
  const [playlistMatches, setPlaylistMatches] = useState<PlaylistMatchesResult>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [playError, setPlayError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true); setError(''); setResult(undefined);
    // Ignore a late response after the row has collapsed or unmounted.
    service.tracks(album, attempt > 0).then(data => { if (active) setResult(data); })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : 'Could not load this album.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [service, album.id, open, attempt]);
  useEffect(() => {
    if (!open || !result || !playlists) { setPlaylistMatches(undefined); return; }
    let active = true;
    setPlaylistMatches(undefined);
    playlists.matches(result.tracks.map(track => track.id)).then(data => { if (active) setPlaylistMatches(data); });
    return () => { active = false; };
  }, [album.id, open, playlists, result]);
  async function play(track?: Track, ordered = false) {
    // Keep the UI busy while the adapter changes shuffle/context and starts playback.
    setBusy(true); setPlayError('');
    try { await player.play(album, track, ordered); }
    catch (e) { setPlayError(e instanceof Error ? e.message : 'Playback failed. Please retry.'); }
    finally { setBusy(false); }
  }
  const fullAlbum = result?.tracks[0]?.album || album;
  return <li className="org-album">
    <div className="org-album-heading">
      <button className="org-expand org-album-expand" aria-expanded={open} onClick={toggle}>
        <span className="org-chevron" aria-hidden="true">{open ? '▾' : '▸'}</span><Cover key={album.id} album={album} />
        <span className="org-label"><strong>{album.name}</strong><small>{fullAlbum.year || 'Year unavailable'} · {row.sources.includes('albums') ? 'Saved album' : 'From liked songs'}{row.editions.length > 1 ? ` · ${row.editions.length} editions` : ''}</small></span>
      </button>
      <button className="org-icon-button" title={`Play ${album.name}`} aria-label={`Play ${album.name}`} disabled={busy} onClick={() => void play()}>▶</button>
    </div>
    {playError && <p role="alert" className="org-error">{playError}</p>}
    {open && <div className="org-album-content">
      <div className="org-album-toolbar">
        <span>Full album{result ? ` · ${result.tracks.length} tracks` : ''}</span>
        {playlists && !playlistMatches && <span role="status" className="org-playlist-status">Checking playlists…</span>}
        {playlistMatches?.error && <span className="org-playlist-status" title={playlistMatches.error}>Playlist matches unavailable</span>}
        {row.editions.length > 1 && <label>Edition <select aria-label={`Edition of ${row.album.name}`} value={album.id} onChange={e => setSelected(e.target.value)}>{row.editions.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
        <button disabled={busy} title="Starts the album and turns off Spotify shuffle" onClick={() => void play(undefined, true)}>Play in order</button>
        <button onClick={() => player.open(album.id)}>Open in Spotify ↗</button>
      </div>
      {loading && <p role="status" className="org-message">Loading tracks…</p>}
      {(error || result?.error) && <p role="alert" className="org-error">{error || result?.error} <button onClick={() => setAttempt(a => a + 1)}>Retry album</button></p>}
      {result && !loading && (result.tracks.length ? <ol className="org-tracks" aria-label={`Tracks on ${album.name}`}>
        {result.tracks.map(track => {
          const matches = playlistMatches?.matches[track.id] || [];
          return <li key={track.id} className="org-track-entry">
            <button className="org-track" disabled={busy || !track.playable} onClick={() => void play(track)} aria-label={`Play ${track.name}`}>
              <span className="org-track-number">{track.disc > 1 ? `${track.disc}.` : ''}{track.number || '–'}</span>
              <span className="org-label"><span>{track.name}</span><small>{track.artists.map(a => a.name).join(', ')}{!track.playable && ' · Unavailable'}</small></span>
              {likedIds.has(track.id) && <span className="org-liked" title="Liked song" aria-label="Liked song">♥</span>}
              {matches.length > 0 && <span className="org-playlist-mark" title={`In ${matches.length} playlist${matches.length === 1 ? '' : 's'}`} aria-label={`In ${matches.length} playlist${matches.length === 1 ? '' : 's'}`}>▦ {matches.length}</span>}
              <time>{duration(track.durationMs)}</time>
            </button>
            {matches.length > 0 && <div className="org-playlist-links" aria-label={`Playlists containing ${track.name}`}><span>In:</span>{matches.map(playlist => <button key={playlist.id} className="org-playlist-link" onClick={() => player.open(playlist.id)}>{playlist.name} ↗</button>)}</div>}
          </li>;
        })}
      </ol> : <p className="org-message">No tracks are available for this album.</p>)}
    </div>}
  </li>;
}

export function App({ service, player, storage, playlists }: AppProps) {
  // Preferences are persisted through the injected account-scoped storage.
  const [prefs, setPrefs] = useState<Preferences>(() => readPreferences(storage));
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Partial<Record<SourceId, SourceResult>>>(() => ({ albums: service.peek('albums'), liked: service.peek('liked') }));
  const [loading, setLoading] = useState<SourceId[]>([]);
  const [counts, setCounts] = useState<Partial<Record<SourceId, number>>>({});
  const [refresh, setRefresh] = useState(0);
  const [limit, setLimit] = useState(100);
  const [persistError, setPersistError] = useState(false);
  const force = useRef(false);
  const sourcesKey = prefs.sources.join(',');
  useEffect(() => {
    let active = true;
    const selected = [...prefs.sources];
    // Load enabled sources independently so a failure remains source-specific.
    const shouldForce = force.current;
    force.current = false;
    setLoading(selected); setCounts({});
    for (const source of selected) {
      service.load(source, shouldForce, count => { if (active) setCounts(c => ({ ...c, [source]: count })); }).then(result => {
        if (!active) return;
        setResults(previous => ({ ...previous, [source]: result }));
        setLoading(previous => previous.filter(s => s !== source));
      });
    }
    return () => { active = false; };
  }, [service, sourcesKey, refresh]);
  useEffect(() => {
    try { storage.set('preferences', JSON.stringify(prefs)); setPersistError(false); } catch { setPersistError(true); }
  }, [prefs, storage]);
  useEffect(() => setLimit(100), [query, sourcesKey, prefs.grouping, prefs.sort, prefs.groupEditions]);
  const data = useMemo(() => ({ albums: results.albums?.data, liked: results.liked?.data }), [results]);
  // Core grouping is memoized from source results and visible preferences/query.
  const artists = useMemo(() => buildLibrary(data, prefs, query), [data, prefs, query]);
  const likedIds = useMemo(() => new Set(prefs.sources.includes('liked') ? data.liked?.tracks.map(t => t.id) : []), [data, sourcesKey]);
  const albumCount = new Set(artists.flatMap(a => a.albums.flatMap(r => r.editions.map(e => e.id)))).size;
  const expanded = new Set(prefs.expanded);
  function toggle(id: string) { setPrefs(p => ({ ...p, expanded: p.expanded.includes(id) ? p.expanded.filter(v => v !== id) : [...p.expanded, id].slice(-500) })); }
  function reload() { force.current = true; setRefresh(v => v + 1); }
  return <main className="orgnsort">
    <header className="org-header">
      <div><span className="org-eyebrow">YOUR MUSIC, IN ORDER</span><h1>Artists<span className="org-title-dot">.</span></h1><p>A record collection. One artist at a time.</p></div>
      <button className="org-refresh" disabled={!!loading.length || !prefs.sources.length} onClick={reload}>{loading.length ? 'Refreshing…' : '↻ Refresh library'}</button>
    </header>
    <section className="org-controls" aria-label="Library controls">
      <label className="org-search"><span aria-hidden="true">⌕</span><input type="search" placeholder="Find an artist or album…" aria-label="Search artists, albums and liked songs" value={query} onChange={e => setQuery(e.target.value)} />{query && <button onClick={() => setQuery('')} aria-label="Clear search">×</button>}</label>
      <fieldset className="org-sources"><legend>Include</legend>{(['albums', 'liked'] as SourceId[]).map(source => <label key={source}><input type="checkbox" checked={prefs.sources.includes(source)} onChange={e => setPrefs(p => ({ ...p, sources: e.target.checked ? [...p.sources, source] : p.sources.filter(s => s !== source) }))} />{sourceNames[source]}</label>)}</fieldset>
      <div className="org-options">
        <label>Group by <select value={prefs.grouping} onChange={e => setPrefs(p => ({ ...p, grouping: e.target.value as Preferences['grouping'] }))}><option value="album">Album artist</option><option value="credited">Credited artists</option></select></label>
        <label>Albums <select value={prefs.sort} onChange={e => setPrefs(p => ({ ...p, sort: e.target.value as Preferences['sort'] }))}><option value="name">A–Z</option><option value="oldest">Oldest first</option><option value="newest">Newest first</option></select></label>
        <label><input type="checkbox" checked={prefs.groupEditions} onChange={e => setPrefs(p => ({ ...p, groupEditions: e.target.checked }))} />Group editions</label>
        <button className="org-collapse" onClick={() => setPrefs(p => ({ ...p, expanded: [] }))}>Collapse all</button>
      </div>
    </section>
    <div className="org-status" aria-live="polite"><span>{artists.length} artists <span aria-hidden="true">/</span> {albumCount} albums</span><span>{loading.length ? loading.map(s => `${sourceNames[s]}: ${counts[s] ?? 0}`).join(' · ') : 'Ready to browse'}</span></div>
    {prefs.grouping === 'credited' && <p className="org-note">Includes featured artists credited on your imported liked songs. This is not a complete discography.</p>}
    {prefs.sort !== 'name' && <p className="org-note">Albums without a known release year appear last. Spotify’s saved-library list may omit years.</p>}
    {prefs.sources.map(source => {
      const result = results[source];
      return result && (result.error || result.cached) ? <p key={source} className={result.error ? 'org-error' : 'org-note'} role={result.error ? 'alert' : undefined}>{sourceNames[source]}: {result.error || `using ${result.stale ? 'older' : 'cached'} library data`}{result.at ? ` · ${new Date(result.at).toLocaleString()}` : ''}{result.error && result.data ? ' · Showing the last successful scan.' : ''}{result.error && <button disabled={!!loading.length} onClick={reload}>Retry</button>}</p> : null;
    })}
    {persistError && <p className="org-note">Preferences could not be saved on this device.</p>}
    {!artists.length ? <div className="org-empty"><span aria-hidden="true">♫</span><h2>{loading.length ? 'Gathering your collection…' : !prefs.sources.length ? 'Choose your music sources' : query ? 'No matches in your collection' : prefs.sources.some(s => results[s]?.error) ? 'Your library could not be fully loaded' : 'Your record shelf starts here'}</h2><p>{query ? 'Search matches artist names, album titles and imported liked songs.' : 'Save an album or like a song in Spotify, then refresh your library.'}</p></div> : <ul className="org-artists" aria-label="Artists">
      {artists.slice(0, limit).map(({ artist, albums }) => <li className="org-artist" key={artist.id}>
        <div className="org-artist-heading"><button className="org-expand" onClick={() => toggle(artist.id)} aria-expanded={expanded.has(artist.id)}><span className="org-chevron" aria-hidden="true">{expanded.has(artist.id) ? '▾' : '▸'}</span><span className="org-initial" aria-hidden="true">{artist.name.slice(0, 1)}</span><span className="org-label"><strong>{artist.name}</strong><small>{albums.length} {albums.length === 1 ? 'album' : 'albums'}</small></span></button><button className="org-open" onClick={() => player.open(artist.id)} aria-label={`Open ${artist.name} in Spotify`}>↗</button></div>
        {expanded.has(artist.id) && <ul className="org-albums" aria-label={`Albums by ${artist.name}`}>{albums.map(row => <AlbumRow key={row.album.id} row={row} service={service} player={player} playlists={playlists} open={expanded.has(`${artist.id}/${row.album.id}`)} toggle={() => toggle(`${artist.id}/${row.album.id}`)} likedIds={likedIds} />)}</ul>}
      </li>)}
    </ul>}
    {artists.length > limit && <button className="org-more" onClick={() => setLimit(v => v + 100)}>Show more artists ({artists.length - limit} remaining)</button>}
    <footer className="org-footer">ORG'N'SORT'<br /><br />/Felix DKSN <span>Album playback follows Spotify’s shuffle setting. “Play in order” turns shuffle off.</span></footer>
  </main>;
}
