// Deterministic visual fixture; never included in the Spotify bundle.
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
const tracks: Track[] = ['Journey in Satchidananda', 'Shiva-Loka', 'Stopover Bombay', 'Something About John Coltrane', 'Isis and Osiris'].map((name, i) => ({ id: `track:${i}`, name, artists: [a], album: albums[0], disc: 1, number: i + 1, durationMs: 220000 + i * 41000, playable: true }));
const storage = { get: (key: string) => localStorage.getItem(key), set: (key: string, value: string) => localStorage.setItem(key, value) };
if (!storage.get('preferences')) storage.set('preferences', JSON.stringify({ sources: ['albums', 'liked'], expanded: [a.id, `${a.id}/${albums[0].id}`] }));
const service = new LibraryService({ savedAlbums: async () => ({ items: albums }), likedTracks: async () => ({ items: [tracks[0]] }), albumTracks: async album => ({ items: tracks.map(t => ({ ...t, album })) }) }, new Cache(storage));
createRoot(document.getElementById('root')!).render(<App service={service} storage={storage} player={{ play: async (album, track) => { document.getElementById('preview-status')!.textContent = `Preview: ${track?.name || album.name}`; }, open: id => { document.getElementById('preview-status')!.textContent = `Preview link: ${id}`; } }} />);
