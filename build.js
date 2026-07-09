// Bundles the renderer (ES modules + npm deps like vosk-browser / three) into
// a single file the index.html can load with a plain <script type="module">.
// esbuild keeps this fast and avoids shipping a heavy bundler config.
const esbuild = require('esbuild');
const path = require('path');

const watch = process.argv.includes('--watch');

const opts = {
  entryPoints: [path.join(__dirname, 'src', 'renderer', 'index.js')],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'chrome120',
  outfile: path.join(__dirname, 'dist', 'renderer.js'),
  sourcemap: true,
  logLevel: 'info',
  // vosk-browser embeds its worker as a base64 blob, so nothing extra to copy.
};

async function run() {
  if (watch) {
    const ctx = await esbuild.context(opts);
    await ctx.watch();
    console.log('[build] watching renderer…');
  } else {
    await esbuild.build(opts);
    console.log('[build] renderer bundled → dist/renderer.js');
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
