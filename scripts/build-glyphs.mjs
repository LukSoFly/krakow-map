// Generuje glify SDF (PBF) z fontów do public/fonts/<krój>/<zakres>.pbf — self-hosted, bez zależności na żywo.
// Uruchom raz (lub po zmianie krojów): npm run build-glyphs
// Fonty pobiera automatycznie do public/fonts/_src/, jeśli ich nie ma.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fontnik from 'fontnik';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FONTS = path.join(ROOT, 'public', 'fonts');
const SRC = path.join(FONTS, '_src');

// krój → nazwa pliku + URL źródła (Google Fonts / OFL)
const FACES = [
  {
    stack: 'Inter Tight',
    file: 'InterTight.ttf',
    url: 'https://github.com/google/fonts/raw/main/ofl/intertight/InterTight%5Bwght%5D.ttf',
  },
  {
    stack: 'IBM Plex Mono',
    file: 'IBMPlexMono-Regular.ttf',
    url: 'https://github.com/google/fonts/raw/main/ofl/ibmplexmono/IBMPlexMono-Regular.ttf',
  },
];

// zakresy pokrywające łacinę + polskie znaki (256–511) + interpunkcję (…, –, —)
const RANGES = [[0, 255], [256, 511], [8192, 8447]];

const range = (font, start, end) =>
  new Promise((res, rej) => fontnik.range({ font, start, end }, (e, d) => (e ? rej(e) : res(d))));

async function ensureFont(face) {
  const p = path.join(SRC, face.file);
  if (fs.existsSync(p)) return fs.readFileSync(p);
  fs.mkdirSync(SRC, { recursive: true });
  process.stdout.write(`↓ pobieram ${face.file}… `);
  const r = await fetch(face.url, { headers: { 'User-Agent': 'krakow-map/0.1' } });
  if (!r.ok) throw new Error(`HTTP ${r.status} dla ${face.url}`);
  const buf = Buffer.from(await r.arrayBuffer());
  fs.writeFileSync(p, buf);
  console.log(`${(buf.length / 1024).toFixed(0)} KB`);
  return buf;
}

async function main() {
  for (const face of FACES) {
    const font = await ensureFont(face);
    const dir = path.join(FONTS, face.stack);
    fs.mkdirSync(dir, { recursive: true });
    for (const [start, end] of RANGES) {
      const pbf = await range(font, start, end);
      fs.writeFileSync(path.join(dir, `${start}-${end}.pbf`), pbf);
    }
    console.log(`✓ ${face.stack}: ${RANGES.length} zakresów → public/fonts/${face.stack}/`);
  }
}

main().catch((e) => { console.error('✗', e.message); process.exit(1); });
