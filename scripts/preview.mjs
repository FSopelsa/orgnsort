// Serve the deterministic React fixture used for visual/manual UI checks.
// It deliberately has no Spotify adapter or account access.
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
// Bundle the fixture in memory so preview never changes production artifacts.
const result = await build({ absWorkingDir: root, entryPoints: ['tests/preview.tsx'], bundle: true, write: false, format: 'iife', jsx: 'transform', define: { 'process.env.NODE_ENV': '"development"' } });
const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Artists — fixture preview</title><link rel="stylesheet" href="/style.css"><style>body{margin:0;font-family:Arial,sans-serif;background:#121413}#preview-status{padding:10px;background:#c9e99c;color:#1a241b;font-size:12px}</style></head><body><div id="preview-status">Fixture preview · sample music · playback is simulated</div><div id="root"></div><script src="/app.js"></script></body></html>';
createServer(async (req, res) => {
  if (req.url === '/app.js') { res.setHeader('Content-Type', 'text/javascript'); res.end(result.outputFiles[0].contents); }
  else if (req.url === '/style.css') { res.setHeader('Content-Type', 'text/css'); res.end(await readFile(new URL('../src/ui/style.css', import.meta.url))); }
  else { res.setHeader('Content-Type', 'text/html'); res.end(html); }
}).listen(4173, '127.0.0.1', () => console.log('Artists fixture preview: http://127.0.0.1:4173'));
