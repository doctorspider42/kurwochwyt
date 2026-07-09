// Rasterizes assets/icon.svg into the PNGs + .ico that Electron / electron-builder
// need. Run via `npm run icon`. Outputs:
//   build/icon.ico   (multi-size, used by electron-builder for the Windows exe)
//   build/icon.png   (512px, used as the in-app window/taskbar icon)
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const pngToIcoMod = require('png-to-ico');
const pngToIco = pngToIcoMod.default || pngToIcoMod;

const root = path.join(__dirname, '..');
const svgPath = path.join(root, 'assets', 'icon.svg');
const buildDir = path.join(root, 'build');

async function main() {
  fs.mkdirSync(buildDir, { recursive: true });
  const svg = fs.readFileSync(svgPath);

  // 512px master PNG for the app window.
  await sharp(svg, { density: 384 }).resize(512, 512).png().toFile(path.join(buildDir, 'icon.png'));

  // Multiple sizes baked into the .ico.
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const buffers = await Promise.all(
    sizes.map((s) => sharp(svg, { density: 384 }).resize(s, s).png().toBuffer())
  );
  const ico = await pngToIco(buffers);
  fs.writeFileSync(path.join(buildDir, 'icon.ico'), ico);

  console.log('[icon] wrote build/icon.png and build/icon.ico (' + sizes.join(',') + ')');
}

main().catch((err) => { console.error(err); process.exit(1); });
