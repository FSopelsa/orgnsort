// Deterministic visual fixture; never included in the Spotify bundle.
// Keep this data varied enough to expose artist search, album expansion, and
// track identity mistakes during manual UI work.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '../src/ui/App';
import { Cache } from '../src/core/cache';
import { LibraryService } from '../src/core/service';
import type { Album, Track } from '../src/core/model';
const a = { id: 'artist:alice', name: 'Alice Coltrane' };
const b = { id: 'artist:miles', name: 'Miles Davis' };
const c = { id: 'artist:bjork', name: 'Björk' };
const albums: Album[] = [
  { id: 'album:journey', name: 'Journey in Satchidananda', artists: [a], year: 1971 },
  { id: 'album:universal', name: 'Universal Consciousness', artists: [a], year: 1971 },
  { id: 'album:blue', name: 'Kind of Blue', artists: [b], year: 1959 },
  { id: 'album:debut', name: 'Debut', artists: [c], year: 1993 }
];
// Alice's album has named tracks; other albums receive distinct generated tracks
// below so the fixture cannot accidentally hide album-context bugs.
const tracks: Track[] = ['Journey in Satchidananda', 'Shiva-Loka', 'Stopover Bombay', 'Something About John Coltrane', 'Isis and Osiris'].map((name, i) => ({ id: `track:${i}`, name, artists: [a], album: albums[0], disc: 1, number: i + 1, durationMs: 220000 + i * 41000, playable: true }));
const storage = { get: (key: string) => localStorage.getItem(`orgnsort-preview:v2:${key}`), set: (key: string, value: string) => localStorage.setItem(`orgnsort-preview:v2:${key}`, value) };
if (!storage.get('preferences')) storage.set('preferences', JSON.stringify({ sources: ['albums', 'liked'], expanded: [a.id, `${a.id}/${albums[0].id}`] }));
const service = new LibraryService({ savedAlbums: async () => ({ items: albums }), likedTracks: async () => ({ items: [tracks[0]] }), albumTracks: async album => ({ items: album.id === albums[0].id ? tracks : tracks.map((t, i) => ({ ...t, id: `${album.id}:track:${i}`, name: `Sample track ${i + 1}`, artists: album.artists, album })) }) }, new Cache(storage));
const playlists = { matches: async (ids: string[]) => ({ matches: Object.fromEntries(ids.map(id => [id, id === tracks[0].id ? [{ id: 'spotify:playlist:morning', name: 'Morning records' }] : []])), stale: false }) };
createRoot(document.getElementById('root')!).render(<App service={service} playlists={playlists} storage={storage} player={{ play: async (album, track) => { document.getElementById('preview-status')!.textContent = `Preview: ${track?.name || album.name}`; }, open: id => { document.getElementById('preview-status')!.textContent = `Preview link: ${id}`; } }} />);
