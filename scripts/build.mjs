// Build the TypeScript/React source into the three artifacts Spicetify loads.
// React is resolved from Spotify at runtime rather than bundled into the app.
import { build, context } from 'esbuild';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const options = {
  absWorkingDir: root,
  entryPoints: ['src/entry-v2.tsx'],
  outfile: 'dist/index.js',
  bundle: true,
  format: 'iife',
  globalName: 'Orgnsort',
  target: 'chrome110',
  jsx: 'transform',
  minify: false,
  legalComments: 'none',
  // Only the v2 entry and this binding know where the host's React lives.
  plugins: [{ name: 'host-react', setup(b) {
    b.onResolve({ filter: /^react$/ }, () => ({ path: 'react', namespace: 'host' }));
    b.onLoad({ filter: /.*/, namespace: 'host' }, () => ({ contents: 'module.exports = globalThis.Spicetify.React;' }));
  } }, { name: 'styles', setup(b) {
    b.onEnd(async result => {
      if (result.errors.length) return;
      await mkdir(path.join(root, 'dist'), { recursive: true });
      await copyFile(path.join(root, 'src/ui/style.css'), path.join(root, 'dist/style.css'));
      await copyFile(path.join(root, 'manifest.json'), path.join(root, 'dist/manifest.json'));
      // Also retain conventional artifacts at the source root for manual installs.
      for (const file of ['index.js', 'style.css']) await copyFile(path.join(root, 'dist', file), path.join(root, file));
    });
  } }],
  footer: { js: '\nfunction render() { return Orgnsort.render(); }' },
  logLevel: 'info'
};
if (process.argv.includes('--watch')) {
  // Watch CSS and the manifest explicitly because they are copied assets, not
  // imports in the JavaScript dependency graph.
  const ctx = await context(options);
  await ctx.watch();
  // esbuild does not watch unimported CSS, so watch that file explicitly.
  const { watch } = await import('node:fs');
  watch(path.join(root, 'src/ui/style.css'), () => { void ctx.rebuild().catch(console.error); });
  watch(path.join(root, 'manifest.json'), () => { void ctx.rebuild().catch(console.error); });
} else {
  // A normal build also validates the v2 render contract and host-React choice.
  await build(options);
  const output = await readFile(path.join(root, 'index.js'), 'utf8');
  if (!output.includes('function render()') || output.includes('react.development.js')) throw new Error('Invalid host bundle');
}
