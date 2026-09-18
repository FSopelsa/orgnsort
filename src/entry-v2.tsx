// Thin v2 registration entry. It waits for Spotify's globals, then injects the
// adapter and storage into the provider-neutral service and React UI.
import React, { useEffect, useState } from 'react';
import { App, type AppProps } from './ui/App';
import { Cache } from './core/cache';
import { LibraryService, PlaylistService } from './core/service';
import { createStorage, SpotifyV2Adapter, type V2Host } from './adapters/spotify-v2';

declare global { var Spicetify: V2Host & { React: typeof React } }

function Bootstrap() {
  const [app, setApp] = useState<AppProps>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let active = true;
    const started = Date.now();
    setError('');
    // Spotify initializes the exposed APIs after the custom-app route loads.
    function connect() {
      try {
        const host = globalThis.Spicetify;
        if (!host?.Platform?.LibraryAPI || !host.Platform.LocalStorageAPI?.namespace) throw new Error('Spotify is still starting.');
        const adapter = new SpotifyV2Adapter(host);
        const storage = createStorage(host);
        const cache = new Cache(storage);
        if (active) setApp({ service: new LibraryService(adapter, cache), playlists: new PlaylistService(adapter, cache), player: adapter, storage });
      } catch {
        if (!active) return;
        if (Date.now() - started > 15_000) setError('Artists could not connect to Spotify. Check that Spicetify is applied, then retry.');
        else timer = setTimeout(connect, 250);
      }
    }
    connect();
    return () => { active = false; clearTimeout(timer); };
  }, [attempt]);
  return app ? <App {...app} /> : <main className="orgnsort"><h1>Artists</h1><p role={error ? 'alert' : 'status'}>{error || 'Connecting to your library…'}</p>{error && <button onClick={() => setAttempt(v => v + 1)}>Retry connection</button>}</main>;
}
export function render() { return <Bootstrap />; }
