// JSDOM UI tests verify user-visible state transitions without Spotify or a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import { App } from '../src/ui/App';
import { Cache } from '../src/core/cache';
import { LibraryService } from '../src/core/service';
import type { Album, Track, StoragePort } from '../src/core/model';

test('rendered browser expands, loads an album, plays a track, filters sources and persists state', async () => {
  // The injected service/player make every side effect observable and deterministic.
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
  const album: Album = { id: 'album:1', name: 'A record', artists: [{ id: 'artist:1', name: 'A musician' }] };
  const track: Track = { id: 'track:1', name: 'Opening track', album, artists: album.artists, disc: 1, number: 1, durationMs: 90000, playable: true };
  const values = new Map<string, string>(); const storage: StoragePort = { get: k => values.get(k) ?? null, set: (k, v) => { values.set(k, v); } };
  const calls: unknown[] = []; let albumLoads = 0;
  const service = new LibraryService({ savedAlbums: async () => ({ items: [album] }), likedTracks: async () => ({ items: [track] }), albumTracks: async () => { albumLoads++; return { items: [track] }; } }, new Cache(storage));
  const root = createRoot(document.getElementById('root')!);
  const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.includes(text))!;
  await act(async () => { root.render(<App service={service} storage={storage} player={{ play: async (...args) => { calls.push(args); }, open: id => calls.push(id) }} />); });
  assert.match(document.body.textContent!, /1 artists/); assert.equal(albumLoads, 0);
  await act(async () => button('A musician').click());
  await act(async () => button('A record').click());
  assert.equal(albumLoads, 1); assert.match(document.body.textContent!, /Opening track/);
  await act(async () => document.querySelector<HTMLButtonElement>('[aria-label="Play Opening track"]')!.click());
  assert.equal(calls.length, 1);
  assert.equal((calls[0] as any[])[1].id, track.id);
  await act(async () => button('Play in order').click());
  assert.equal((calls[1] as any[])[2], true);
  await act(async () => button('Collapse all').click());
  assert.equal(document.querySelector('[aria-label="Tracks on A record"]'), null);
  const checks = document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
  await act(async () => checks[0].click());
  await act(async () => checks[1].click());
  assert.match(document.body.textContent!, /Choose your music sources/);
  assert.deepEqual(JSON.parse(values.get('preferences')!).sources, []);
  await act(async () => root.unmount()); dom.window.close();
});

test('rendered tracks show playlist markers and open matching playlists', async () => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
  const album: Album = { id: 'album:playlist', name: 'Playlist record', artists: [{ id: 'artist:playlist', name: 'Playlist artist' }] };
  const track: Track = { id: 'track:playlist', name: 'Playlist song', album, artists: album.artists, disc: 1, number: 1, durationMs: 90000, playable: true };
  const values = new Map<string, string>(); const storage: StoragePort = { get: k => values.get(k) ?? null, set: (k, v) => { values.set(k, v); } };
  const calls: unknown[] = [];
  const service = new LibraryService({ savedAlbums: async () => ({ items: [album] }), likedTracks: async () => ({ items: [] }), albumTracks: async () => ({ items: [track] }) }, new Cache(storage));
  const playlists = { matches: async () => ({ matches: { [track.id]: [{ id: 'spotify:playlist:mix', name: 'Morning records' }] }, stale: false }) };
  const root = createRoot(document.getElementById('root')!);
  const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.includes(text))!;
  await act(async () => { root.render(<App service={service} storage={storage} playlists={playlists} player={{ play: async () => {}, open: id => calls.push(id) }} />); });
  await act(async () => button('Playlist artist').click());
  await act(async () => button('Playlist record').click());
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
  assert.match(document.body.textContent!, /In:Morning records/);
  assert.equal(document.querySelector('.org-playlist-mark')?.getAttribute('aria-label'), 'In 1 playlist');
  await act(async () => (document.querySelector('.org-playlist-link') as HTMLButtonElement).click());
  assert.deepEqual(calls, ['spotify:playlist:mix']);
  await act(async () => root.unmount()); dom.window.close();
});
