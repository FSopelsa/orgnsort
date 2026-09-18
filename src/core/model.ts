// Provider-neutral contracts shared by the library engine, UI, tests, and adapters.
// Spotify IDs may be opaque to this layer; only the adapter needs to understand them.
export interface Artist { id: string; name: string }
export interface Album { id: string; name: string; artists: Artist[]; year?: number; image?: string; totalTracks?: number }
export interface Track { id: string; name: string; artists: Artist[]; album: Album; disc: number; number: number; durationMs: number; playable: boolean }
// Playlist metadata stays provider-neutral so the UI can link to playlists
// without knowing whether the source is Spotify v2 or a future provider.
export interface Playlist { id: string; name: string }
export type SourceId = 'albums' | 'liked';
export interface SourceData { albums: Album[]; tracks: Track[]; skipped: number }
export interface Page<T> { items: T[]; next?: number }
export interface StoragePort { get(key: string): string | null; set(key: string, value: string): void }
export interface LibraryProvider {
  savedAlbums(offset: number): Promise<Page<Album>>;
  likedTracks(offset: number): Promise<Page<Track>>;
  albumTracks(album: Album, offset: number): Promise<Page<Track>>;
}
export interface PlaylistProvider {
  playlists(offset: number): Promise<Page<Playlist>>;
  playlistTrackIds(playlist: Playlist, offset: number): Promise<Page<string>>;
}
export interface PlayerPort {
  play(album: Album, track?: Track, ordered?: boolean): Promise<void>;
  open(id: string): void;
}
export interface Preferences {
  sources: SourceId[];
  grouping: 'album' | 'credited';
  sort: 'name' | 'oldest' | 'newest';
  groupEditions: boolean;
  expanded: string[];
}
export const defaults: Preferences = { sources: ['albums', 'liked'], grouping: 'album', sort: 'name', groupEditions: false, expanded: [] };

// Preferences are user data, so malformed or outdated storage falls back safely.
export function readPreferences(storage: StoragePort): Preferences {
  try {
    const p = JSON.parse(storage.get('preferences') || '{}');
    return {
      sources: Array.isArray(p.sources) ? [...new Set(p.sources.filter((s: unknown) => s === 'albums' || s === 'liked'))] as SourceId[] : defaults.sources,
      grouping: p.grouping === 'credited' ? 'credited' : 'album',
      sort: ['name', 'oldest', 'newest'].includes(p.sort) ? p.sort : 'name',
      groupEditions: p.groupEditions === true,
      expanded: Array.isArray(p.expanded) ? p.expanded.filter((v: unknown) => typeof v === 'string').slice(0, 500) : []
    };
  } catch { return { ...defaults }; }
}
