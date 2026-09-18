// Adapter contract tests use small Spotify-shaped fixtures, never a real account.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { albumFromSpotify, playlistFromSpotify, trackFromSpotify, SpotifyV2Adapter, createStorage } from '../src/adapters/spotify-v2';

const artist = { uri: 'spotify:artist:abc', name: 'Artist' };
const album = { uri: 'spotify:album:abc', name: 'Album', artists: [artist] };
const nativeTrack = { uri: 'spotify:track:abc', name: 'Song', album: { ...album, artists: undefined, artist }, artists: [artist], discNumber: 2, trackNumber: 3, duration: { milliseconds: 90000 }, isPlayable: false };
// Conversion must preserve nested album identity and unavailable-track state.
test('converts current native liked-track shape and unavailable tracks', () => {
  const track = trackFromSpotify(nativeTrack);
  assert.equal(track.album.artists[0].id, artist.uri); assert.equal(track.disc, 2); assert.equal(track.number, 3); assert.equal(track.durationMs, 90000); assert.equal(track.playable, false);
});
test('native library consumes non-album rows for pagination', async () => {
  const adapter = new SpotifyV2Adapter({ Platform: { LibraryAPI: { getContents: async () => ({ items: [{ uri: 'spotify:playlist:def' }, album], totalLength: 3 }) } } });
  const page = await adapter.savedAlbums(0); assert.equal(page.items.length, 1); assert.equal(page.next, 2);
});
test('REST fallback is Spotify-only and uses returned totals for short pages', async () => {
  const urls: string[] = [];
  const adapter = new SpotifyV2Adapter({ Platform: {}, CosmosAsync: { get: async url => { urls.push(url); return { items: [{ album }], total: 2 }; } } });
  assert.equal((await adapter.savedAlbums(0)).next, 1);
  assert.deepEqual(urls, ['https://api.spotify.com/v1/me/albums?limit=50&offset=0']);
});
test('playlist adapter returns playlist metadata and track URI membership', async () => {
  const urls: string[] = [];
  const adapter = new SpotifyV2Adapter({ Platform: {}, CosmosAsync: { get: async url => {
    urls.push(url);
    if (url.includes('/me/playlists')) return { items: [{ uri: 'spotify:playlist:mix', name: 'Mix' }], total: 1 };
    return { items: [{ item: { uri: 'spotify:track:abc' } }, { item: { uri: 'spotify:episode:nope' } }], total: 2 };
  } } });
  const page = await adapter.playlists(0);
  assert.deepEqual(page.items, [{ id: 'spotify:playlist:mix', name: 'Mix' }]);
  assert.deepEqual(await adapter.playlistTrackIds(page.items[0], 0), { items: ['spotify:track:abc'], next: undefined });
  assert.deepEqual(urls, ['https://api.spotify.com/v1/me/playlists?limit=50&offset=0', 'https://api.spotify.com/v1/playlists/mix/items?limit=50&offset=0']);
  assert.equal(playlistFromSpotify({ uri: 'spotify:track:bad', name: 'Bad' }), undefined);
});
test('playlist navigation uses Spotify playlist route', () => {
  const paths: string[] = [];
  const adapter = new SpotifyV2Adapter({ Platform: { History: { push: (path: string) => paths.push(path) } } });
  adapter.open('spotify:playlist:mix');
  assert.deepEqual(paths, ['/playlist/mix']);
});
test('GraphQL album pagination preserves full album context', async () => {
  const full = { ...album, artists: { items: [{ uri: artist.uri, profile: { name: 'Artist' } }] }, date: { isoString: '1999-01-01' }, tracksV2: { totalCount: 2, items: [{ track: { ...nativeTrack, album: undefined } }] } };
  const adapter = new SpotifyV2Adapter({ Platform: {}, GraphQL: { Definitions: { getAlbum: {} }, Request: async () => ({ data: { albumUnion: full } }) } });
  const page = await adapter.albumTracks(albumFromSpotify(album), 0);
  assert.equal(page.next, 1); assert.equal(page.items[0].album.year, 1999); assert.equal(page.items[0].album.id, album.uri);
});
test('ordered playback awaits shuffle off, plays album context and selects clicked track', async () => {
  const calls: unknown[] = [];
  const adapter = new SpotifyV2Adapter({ Platform: { PlayerAPI: { setShuffle: async (state: boolean) => { calls.push(state); } } }, Player: { playUri: async (...args) => { calls.push(args); } } });
  await adapter.play(albumFromSpotify(album), trackFromSpotify({ ...nativeTrack, isPlayable: true }), true);
  assert.deepEqual(calls, [false, [album.uri, {}, { skipTo: { uri: nativeTrack.uri } }]]);
});
test('empty incomplete pages fail instead of silently truncating a library', async () => {
  const adapter = new SpotifyV2Adapter({ Platform: { LibraryAPI: { getTracks: async () => ({ items: [], totalLength: 8 }) } } });
  await assert.rejects(adapter.likedTracks(0), /incomplete page/);
});
test('account storage is namespaced and an account switch invalidates the old handle', () => {
  const map = new Map(); const api = { namespace: 'person1', getItem: (k: string) => map.get(k), setItem: (k: string, v: string) => map.set(k, v) };
  const storage = createStorage({ Platform: { LocalStorageAPI: api } });
  storage.set('preferences', '{}'); assert.equal(map.has('orgnsort:v1:preferences'), true);
  api.namespace = 'person2'; assert.throws(() => storage.get('preferences'), /account changed/);
});
