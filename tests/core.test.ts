// Core tests exercise provider-neutral behavior with an in-memory storage port.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLibrary, orderTracks } from '../src/core/library';
import { defaults, readPreferences, type Album, type LibraryProvider, type PlaylistProvider, type StoragePort, type Track } from '../src/core/model';
import { Cache } from '../src/core/cache';
import { LibraryService, paginate, PlaylistService } from '../src/core/service';

export const artist = { id: 'artist:1', name: 'Björk' };
export const album: Album = { id: 'album:1', name: 'Debut', artists: [artist], year: 1993 };
export const track: Track = { id: 'track:1', name: 'Human Behaviour', artists: [artist], album, disc: 1, number: 1, durationMs: 252000, playable: true };
export function memory(): StoragePort { const data = new Map<string, string>(); return { get: k => data.get(k) ?? null, set: (k, v) => { data.set(k, v); } }; }
// This provider is deliberately minimal; service tests replace individual calls
// to model failures, pagination, and concurrent album requests.
const provider = (): LibraryProvider => ({ savedAlbums: async () => ({ items: [album] }), likedTracks: async () => ({ items: [track] }), albumTracks: async () => ({ items: [track] }) });

test('artist identity, duplicate albums, collaborative credits and accent-insensitive search', () => {
  const guest = { id: 'artist:2', name: 'Guest' };
  const source = { albums: { albums: [album, album], tracks: [], skipped: 0 }, liked: { albums: [], tracks: [{ ...track, artists: [artist, guest] }, track], skipped: 0 } };
  assert.equal(buildLibrary(source, defaults).length, 1);
  assert.equal(buildLibrary(source, defaults)[0].albums.length, 1);
  assert.equal(buildLibrary(source, { ...defaults, grouping: 'credited' }).length, 2);
  assert.equal(buildLibrary(source, defaults, 'bjork debut').length, 1);
  assert.equal(buildLibrary(source, defaults, 'human').length, 1);
  assert.equal(buildLibrary(source, { ...defaults, sources: [] }).length, 0);
});
test('edition display grouping retains every ID without mutating inputs or merging distinct artists', () => {
  const deluxe = { ...album, id: 'album:2', name: 'Debut (Deluxe Edition)' };
  const other = { ...album, id: 'album:3', artists: [{ id: 'artist:other', name: artist.name }] };
  const data = { albums: { albums: [album, deluxe, other], tracks: [], skipped: 0 } };
  const grouped = buildLibrary(data, { ...defaults, groupEditions: true });
  assert.equal(grouped.length, 2);
  assert.deepEqual(grouped[0].albums[0].editions.map(a => a.id), ['album:1', 'album:2']);
  assert.equal(buildLibrary(data, defaults)[0].albums.length, 2);
});
test('multidisc ordering uses numeric track positions and de-duplicates IDs', () => {
  const tracks = [ { ...track, id: 'disc2', disc: 2, number: 1 }, { ...track, id: 'ten', number: 10 }, { ...track, id: 'two', number: 2 }, track, track ];
  assert.deepEqual(orderTracks(tracks).map(t => t.id), ['track:1', 'two', 'ten', 'disc2']);
});
test('pagination consumes filtered empty pages and rejects repeated offsets', async () => {
  assert.deepEqual(await paginate(async offset => offset === 0 ? { items: [], next: 100 } : { items: ['album'] }), ['album']);
  await assert.rejects(paginate(async () => ({ items: ['a'], next: 0 })), /repeated a page/);
});
test('cache validates version, corrupted JSON and expiry; storage quota is non-fatal', () => {
  const store = memory(); let now = 100; const cache = new Cache(store, () => now);
  const valid = (v: unknown): v is string => typeof v === 'string';
  cache.write('a', 'value', 10); now = 111;
  assert.equal(cache.read('a', valid)?.stale, true);
  store.set('cache:a', '{bad json'); assert.equal(cache.read('a', valid), undefined);
  const bad = new Cache({ get: () => null, set: () => { throw new Error('Quota'); } });
  assert.doesNotThrow(() => bad.write('a', 1, 10));
});
test('a failed refresh preserves last successful source, while failures without cache remain errors', async () => {
  const p = provider(); const service = new LibraryService(p, new Cache(memory()));
  await service.load('albums');
  p.savedAlbums = async () => { throw new Error('Offline'); };
  const result = await service.load('albums', true);
  assert.equal(result.data?.albums.length, 1); assert.equal(result.stale, true); assert.equal(result.error, 'Offline');
  assert.equal(service.peek('albums')?.data?.albums.length, 1);
  p.likedTracks = async () => { throw new Error('Denied'); };
  const failed = await service.load('liked'); assert.equal(failed.data, undefined); assert.equal(failed.error, 'Denied');
});
test('album fetches are lazy, shared concurrently and cached', async () => {
  const p = provider(); let calls = 0;
  p.albumTracks = async () => { calls++; return { items: [track] }; };
  const service = new LibraryService(p, new Cache(memory()));
  await service.load('albums'); assert.equal(calls, 0);
  await Promise.all([service.tracks(album), service.tracks(album)]); assert.equal(calls, 1);
  await service.tracks(album); assert.equal(calls, 1);
  await service.tracks(album, true); assert.equal(calls, 2);
});
test('malformed nested cached records and preferences are rejected safely', () => {
  const store = memory();
  new Cache(store).write('source:albums', { albums: [{ id: 'bad', name: 'bad' }], tracks: [], skipped: 0 }, 1000);
  assert.equal(new LibraryService(provider(), new Cache(store)).peek('albums'), undefined);
  store.set('preferences', '{"sources":["bad","liked","liked"],"expanded":[null,"a"],"sort":"broken"}');
  assert.deepEqual(readPreferences(store), { ...defaults, sources: ['liked'], expanded: ['a'] });
});

test('playlist membership is indexed once, cached, and selected by track ID', async () => {
  const playlists = [{ id: 'spotify:playlist:one', name: 'Morning records' }, { id: 'spotify:playlist:two', name: 'Driving' }];
  let playlistCalls = 0; let trackCalls = 0;
  const provider: PlaylistProvider = {
    playlists: async () => { playlistCalls++; return { items: playlists }; },
    playlistTrackIds: async playlist => { trackCalls++; return { items: playlist.id.endsWith('one') ? ['track:1', 'track:2'] : ['track:2'] }; }
  };
  const service = new PlaylistService(provider, new Cache(memory()));
  const first = await service.matches(['track:1', 'track:2', 'track:missing']);
  assert.deepEqual(first.matches['track:1'].map(p => p.name), ['Morning records']);
  assert.deepEqual(first.matches['track:2'].map(p => p.name), ['Morning records', 'Driving']);
  assert.deepEqual(first.matches['track:missing'], []);
  await service.matches(['track:2']);
  assert.equal(playlistCalls, 1); assert.equal(trackCalls, 2);
});
