import type { Album, Artist, LibraryProvider, Page, PlayerPort, Playlist, PlaylistProvider, StoragePort, Track } from '../core/model';

// Spotify-owned, undocumented shapes belong ONLY in this file. Keep the public
// ports above independent of these types so a future adapter can replace this.
type Raw = Record<string, any>;
export interface V2Host {
  Platform: Raw;
  CosmosAsync?: { get(url: string): Promise<any> };
  GraphQL?: { Definitions: Raw; Request(query: unknown, variables: unknown): Promise<any> };
  Player?: { playUri(uri: string, context?: unknown, options?: unknown): Promise<void> };
}
// These converters absorb the several native, GraphQL, and Web API shapes so
// the rest of the app only sees the model contracts.
const size = 100;
const validId = (id: unknown, kind: string): id is string => typeof id === 'string' && new RegExp(`^spotify:${kind}:[a-zA-Z0-9]+$`).test(id);
const idOf = (raw: Raw, kind: string): string => {
  const id = raw.uri || (raw.id ? `spotify:${kind}:${raw.id}` : '');
  if (!validId(id, kind)) throw new Error(`Spotify returned an unsupported ${kind}.`);
  return id;
};
const playlistPattern = /^spotify:playlist(?:-v2)?:[a-zA-Z0-9]+$/;
export function playlistFromSpotify(raw: Raw): Playlist | undefined {
  const id = raw?.uri || (raw?.id ? `spotify:playlist:${raw.id}` : '');
  return typeof id === 'string' && playlistPattern.test(id) ? { id, name: String(raw.name || 'Untitled playlist') } : undefined;
}
function artists(raw: any): Artist[] {
  const list = Array.isArray(raw) ? raw : raw?.items || (raw ? [raw] : []);
  return list.map((a: Raw) => ({ id: idOf(a, 'artist'), name: String(a.name || a.profile?.name || 'Unknown artist') }));
}
function image(raw: Raw): string | undefined {
  const source = raw.images?.[0]?.url || raw.coverArt?.sources?.[0]?.url;
  return typeof source === 'string' && source.startsWith('https://') ? source : undefined;
}
export function albumFromSpotify(raw: Raw): Album {
  const credits = artists(raw.artists || raw.artist);
  if (!credits.length) throw new Error('Spotify returned an album without artist metadata.');
  const year = Number(String(raw.release_date || raw.date?.isoString || raw.year || '').slice(0, 4));
  return { id: idOf(raw, 'album'), name: String(raw.name || 'Untitled album'), artists: credits, image: image(raw), year: year > 0 ? year : undefined, totalTracks: raw.total_tracks ?? raw.tracksV2?.totalCount ?? raw.tracks?.totalCount };
}
export function trackFromSpotify(raw: Raw, album?: Album): Track {
  return {
    id: idOf(raw, 'track'), name: String(raw.name || 'Untitled track'),
    artists: artists(raw.artists), album: album || albumFromSpotify(raw.album),
    disc: Number(raw.disc_number ?? raw.discNumber) || 1,
    number: Number(raw.track_number ?? raw.trackNumber) || 0,
    durationMs: Number(raw.duration_ms ?? raw.duration?.milliseconds ?? raw.duration?.totalMilliseconds) || 0,
    playable: raw.is_playable !== false && raw.isPlayable !== false && raw.playability?.playable !== false && !raw.restrictions?.reason
  };
}

function arrayPage<T>(raw: Raw, offset: number, convert: (item: Raw) => T | undefined): Page<T> {
  // Pagination advances by raw rows, not converted rows: skipped playlists,
  // local files, or unsupported records must not shift the provider offset.
  if (!Array.isArray(raw?.items)) throw new Error('Spotify returned an unexpected library format.');
  const total = raw.totalLength ?? raw.total ?? raw.totalCount;
  const consumed = raw.items.length;
  if (!consumed && typeof total === 'number' && offset < total) throw new Error('Spotify returned an incomplete page. Please retry.');
  const next = typeof total === 'number' ? offset + consumed < total : raw.next ? true : consumed === size;
  return { items: raw.items.map(convert).filter((x: T | undefined): x is T => x !== undefined), next: consumed && next ? offset + consumed : undefined };
}

async function bounded<T>(operation: () => Promise<T>): Promise<T> {
  // Spotify internals occasionally hang; every network/player operation gets a
  // finite lifetime so the UI can recover and offer Retry.
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([operation(), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Spotify took too long to respond. Please retry.')), 20_000); })]);
  } finally { clearTimeout(timer); }
}
async function request<T>(operation: () => Promise<T>): Promise<T> {
  // Retry only transient rate-limit/server failures, respecting Retry-After.
  for (let attempt = 0; ; attempt++) {
    try { return await bounded(operation); }
    catch (error: any) {
      const status = error?.status ?? error?.statusCode ?? error?.response?.status;
      if (attempt >= 2 || !(status === 429 || status >= 500)) {
        if (status === 401 || status === 403) throw new Error('Spotify could not authorize this request. Reload Spotify and try again.');
        throw error;
      }
      const retry = Number(error?.headers?.['retry-after'] || 0);
      if (retry > 30) throw new Error('Spotify is rate limiting requests. Try again later.');
      await new Promise(resolve => setTimeout(resolve, Math.max(retry * 1000, 500 * 2 ** attempt)));
    }
  }
}

export class SpotifyV2Adapter implements LibraryProvider, PlayerPort, PlaylistProvider {
  constructor(private host: V2Host) {}
  private async web(path: string): Promise<Raw> {
    if (!this.host.CosmosAsync) throw new Error('Spotify request API is unavailable. Reload Spotify.');
    // Never pass arbitrary external URLs to Cosmos: it attaches session credentials.
    return request(() => this.host.CosmosAsync!.get(`https://api.spotify.com/v1/${path}`));
  }
  async savedAlbums(offset: number): Promise<Page<Album>> {
    const library = this.host.Platform.LibraryAPI;
    if (library?.getContents) {
      const raw = await request(() => library.getContents({ offset, limit: size, filters: [], sortOrder: ['2'], textFilter: '' })) as Raw;
      // Unfiltered enumeration avoids locale-specific labels and private filter IDs.
      // Consume ALL raw rows for offsets; only return album rows to the core.
      return arrayPage(raw, offset, item => validId(item.uri, 'album') ? albumFromSpotify(item) : undefined);
    }
    const raw = await this.web(`me/albums?limit=50&offset=${offset}`);
    return arrayPage(raw, offset, item => albumFromSpotify(item.album));
  }
  async likedTracks(offset: number): Promise<Page<Track>> {
    const library = this.host.Platform.LibraryAPI;
    const raw = library?.getTracks
      ? await request(() => library.getTracks({ offset, limit: size })) as Raw
      : await this.web(`me/tracks?limit=50&offset=${offset}`);
    return arrayPage(raw, offset, item => {
      const track = item.track || item;
      if (track.isLocal || track.is_local || !track.album || !validId(track.uri || `spotify:track:${track.id}`, 'track')) return;
      return trackFromSpotify(track);
    });
  }
  async playlists(offset: number): Promise<Page<Playlist>> {
    const raw = await this.web(`me/playlists?limit=50&offset=${offset}`);
    return arrayPage(raw, offset, playlistFromSpotify);
  }
  async playlistTrackIds(playlist: Playlist, offset: number): Promise<Page<string>> {
    const id = playlist.id.split(':')[2];
    if (!id) throw new Error('Spotify returned an invalid playlist identity.');
    const convert = (item: Raw): string | undefined => {
      const track = item?.item || item?.track || item;
      const uri = track?.uri || (track?.id ? `spotify:track:${track.id}` : '');
      return validId(uri, 'track') ? uri : undefined;
    };
    let raw: Raw;
    try {
      // Spotify's current Web API calls these playlist entries "items".
      raw = await this.web(`playlists/${encodeURIComponent(id)}/items?limit=50&offset=${offset}`);
    } catch (error: any) {
      // Older desktop clients exposed the deprecated /tracks route instead.
      const status = error?.status ?? error?.statusCode ?? error?.response?.status;
      if (status !== 404) throw error;
      raw = await this.web(`playlists/${encodeURIComponent(id)}/tracks?limit=50&offset=${offset}`);
    }
    return arrayPage(raw, offset, convert);
  }
  async albumTracks(album: Album, offset: number): Promise<Page<Track>> {
    const graph = this.host.GraphQL;
    if (graph?.Definitions.getAlbum) {
      const result = await request(() => graph.Request(graph.Definitions.getAlbum, { uri: album.id, offset, limit: size, locale: 'en', includePrerelease: false }));
      if (result.errors?.length) throw new Error('Spotify could not load this album. Retry or open it in Spotify.');
      const full = result.data?.albumUnion;
      const page = full?.tracksV2 || full?.tracks;
      if (!page) throw new Error('Album tracks are unavailable in this Spotify version.');
      const metadata = albumFromSpotify(full);
      return arrayPage(page, offset, item => trackFromSpotify(item.track || item, metadata));
    }
    const raw = await this.web(`albums/${album.id.split(':')[2]}/tracks?limit=50&offset=${offset}`);
    return arrayPage(raw, offset, item => trackFromSpotify(item, album));
  }
  async play(album: Album, track?: Track, ordered = false): Promise<void> {
    if (!this.host.Player?.playUri) throw new Error('Spotify playback is not ready. Reload Spotify.');
    if (track && !track.playable) throw new Error('This track is unavailable in your Spotify account.');
    if (ordered) {
      const player = this.host.Platform.PlayerAPI;
      if (!player?.setShuffle) throw new Error('Ordered playback is unavailable. Use Spotify’s shuffle control.');
      await bounded(() => player.setShuffle(false));
    }
    // Play the album context, optionally starting at the requested track.
    // Playing a bare track URI would lose the remainder of the album.
    await bounded(() => this.host.Player!.playUri(album.id, {}, track ? { skipTo: { uri: track.id } } : {}));
  }
  open(id: string): void {
    // Navigation is intentionally limited to validated Spotify entity IDs.
    const match = id.match(/^spotify:(artist|album|track|playlist(?:-v2)?):([a-zA-Z0-9]+)$/);
    if (!match) return;
    const type = match[1].startsWith('playlist') ? 'playlist' : match[1];
    this.host.Platform.History?.push(`/${type}/${match[2]}`);
  }
}

export function createStorage(host: V2Host): StoragePort {
  const storage = host.Platform.LocalStorageAPI;
  if (!storage?.namespace) throw new Error('Spotify account storage is not ready. Reload Spotify.');
  const namespace = storage.namespace;
  // Account changes invalidate this instance rather than exposing another library.
  const check = () => { if (storage.namespace !== namespace) throw new Error('Spotify account changed. Reopen Artists.'); };
  return {
    get(key) { check(); return storage.getItem(`orgnsort:v1:${key}`) ?? null; },
    set(key, value) { check(); storage.setItem(`orgnsort:v1:${key}`, value); }
  };
}
