// Source orchestration: bounded pagination, cache recovery, and lazy album loads.
// It depends only on the provider-neutral ports from model.ts.
import type { Album, LibraryProvider, Page, SourceData, SourceId, Track } from './model';
import { Cache } from './cache';
import { orderTracks } from './library';

export async function paginate<T>(fetchPage: (offset: number) => Promise<Page<T>>, progress?: (count: number) => void): Promise<T[]> {
  // The offset must move forward; the hard page cap prevents a broken provider
  // from creating an unbounded request loop.
  const items: T[] = [];
  let offset = 0;
  for (let page = 0; page < 4000; page++) {
    const result = await fetchPage(offset);
    if (!Array.isArray(result.items)) throw new Error('The music source returned an invalid page.');
    items.push(...result.items);
    progress?.(items.length);
    if (result.next === undefined) return items;
    if (!Number.isInteger(result.next) || result.next <= offset) throw new Error('The music source repeated a page. Please retry.');
    offset = result.next;
  }
  throw new Error('Library scan exceeded its safety limit.');
}

// Validate persisted data at the boundary, including nested fields used by the UI.
const artistValid = (v: any) => typeof v?.id === 'string' && typeof v?.name === 'string';
const albumValid = (v: any) => typeof v?.id === 'string' && typeof v?.name === 'string' && Array.isArray(v.artists) && v.artists.every(artistValid);
const trackValid = (v: any) => typeof v?.id === 'string' && typeof v?.name === 'string' && albumValid(v.album) && Array.isArray(v.artists) && v.artists.every(artistValid) && Number.isFinite(v.disc) && Number.isFinite(v.number) && Number.isFinite(v.durationMs) && typeof v.playable === 'boolean';
const sourceValid = (v: any): v is SourceData => Array.isArray(v?.albums) && v.albums.every(albumValid) && Array.isArray(v.tracks) && v.tracks.every(trackValid) && Number.isFinite(v.skipped);
const tracksValid = (v: unknown): v is Track[] => Array.isArray(v) && v.every(trackValid);
export interface SourceResult { data?: SourceData; cached: boolean; stale: boolean; error?: string; at?: number }
export interface TracksResult { tracks: Track[]; stale: boolean; error?: string }

export class LibraryService {
  private pending = new Map<string, Promise<TracksResult>>();
  constructor(private provider: LibraryProvider, private cache: Cache) {}
  // Used by the UI for immediate cached rendering before a refresh completes.
  peek(source: SourceId): SourceResult | undefined {
    const cached = this.cache.read(`source:${source}`, sourceValid);
    return cached && { data: cached.value, cached: true, stale: cached.stale, at: cached.at };
  }
  async load(source: SourceId, force = false, progress?: (count: number) => void): Promise<SourceResult> {
    const cached = this.peek(source);
    if (cached && !cached.stale && !force) return cached;
    try {
      // Saved albums and liked songs are scanned independently so one failure
      // can still leave the other source usable.
      const data: SourceData = { albums: [], tracks: [], skipped: 0 };
      if (source === 'albums') data.albums = await paginate(o => this.provider.savedAlbums(o), progress);
      else data.tracks = await paginate(o => this.provider.likedTracks(o), progress);
      this.cache.write(`source:${source}`, data, 15 * 60_000);
      return { data, cached: false, stale: false, at: Date.now() };
    } catch (error) {
      return { ...cached, cached: !!cached, stale: !!cached, error: error instanceof Error ? error.message : 'Could not read this source. Please retry.' };
    }
  }
  tracks(album: Album, force = false): Promise<TracksResult> {
    // Sharing the in-flight promise prevents duplicate requests when React rows
    // mount or refresh concurrently.
    const current = this.pending.get(album.id);
    if (current) return current;
    const task = this.fetchTracks(album, force).finally(() => this.pending.delete(album.id));
    this.pending.set(album.id, task);
    return task;
  }
  private async fetchTracks(album: Album, force: boolean): Promise<TracksResult> {
    const cached = this.cache.read(`tracks:${album.id}`, tracksValid);
    if (cached && !cached.stale && !force) return { tracks: cached.value, stale: false };
    try {
      const tracks = orderTracks(await paginate(o => this.provider.albumTracks(album, o)));
      this.cache.write(`tracks:${album.id}`, tracks, 24 * 60 * 60_000);
      return { tracks, stale: false };
    } catch (error) {
      if (!cached) throw error;
      return { tracks: cached.value, stale: true, error: 'Showing cached tracks; album refresh failed.' };
    }
  }
}
