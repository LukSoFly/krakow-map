// Pobiera dane OpenStreetMap dla obszarów z data/areas.geojson przez Overpass API,
// przycina do granic, klasyfikuje POI i zapisuje warstwy GeoJSON do data/osm/.
// Uruchom: npm run fetch-osm
//
// Opcje przez zmienne środowiskowe:
//   OVERPASS_URL  — alternatywny endpoint (domyślnie overpass-api.de)
//
// Dane © OpenStreetMap contributors, licencja ODbL.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import osmtogeojson from 'osmtogeojson';
import * as turf from '@turf/turf';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const DATA = path.join(ROOT, 'public', 'data');
const OUT = path.join(DATA, 'osm');

const USE_CACHE = process.argv.includes('--cached');
const RAW_CACHE = path.join(ROOT, '.cache', 'overpass-raw.json'); // poza public/ (nie trafia do builda)

const ENDPOINTS = [
  process.env.OVERPASS_URL,
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
].filter(Boolean);

// ---------- obszary + bbox ----------
const areas = JSON.parse(fs.readFileSync(path.join(DATA, 'areas.geojson'), 'utf8'));
const areaPolys = areas.features.map((f) => ({ id: f.properties.id, feature: f }));
const [minLon, minLat, maxLon, maxLat] = turf.bbox(areas);
const bboxStr = `${minLat},${minLon},${maxLat},${maxLon}`; // S,W,N,E dla Overpass
const bboxPoly = turf.bboxPolygon([minLon, minLat, maxLon, maxLat]);

// ---------- zapytanie Overpass ----------
const QUERY = `
[out:json][timeout:240];
(
  nwr["building"](${bboxStr});
  way["highway"](${bboxStr});
  nwr["natural"="water"](${bboxStr});
  way["waterway"="riverbank"](${bboxStr});
  nwr["water"](${bboxStr});
  nwr["leisure"~"^(park|garden|common)$"](${bboxStr});
  way["landuse"~"^(grass|cemetery|recreation_ground|village_green)$"](${bboxStr});
  way["highway"="pedestrian"]["area"="yes"](${bboxStr});
  nwr["place"="square"](${bboxStr});
  nwr["amenity"~"^(cafe|restaurant|bar|pub|fast_food|ice_cream|library)$"](${bboxStr});
  nwr["tourism"~"^(museum|gallery|artwork|attraction|hotel|viewpoint)$"](${bboxStr});
  nwr["amenity"="place_of_worship"](${bboxStr});
  nwr["shop"](${bboxStr});
  nwr["historic"](${bboxStr});
);
out geom;
`;

// ---------- pobieranie ----------
async function fetchOverpass() {
  let lastErr;
  for (const url of ENDPOINTS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        process.stdout.write(`→ Overpass: ${url} (próba ${attempt})… `);
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'krakow-map/0.1 (static OSM data build)',
          },
          body: 'data=' + encodeURIComponent(QUERY),
        });
        if (!res.ok) {
          console.log(`HTTP ${res.status}`);
          lastErr = new Error(`HTTP ${res.status}`);
          if (res.status === 429 || res.status === 504) {
            await sleep(5000 * attempt);
            continue;
          }
          break; // inny błąd → następny endpoint
        }
        const json = await res.json();
        console.log(`OK (${json.elements?.length ?? 0} elementów)`);
        return json;
      } catch (e) {
        console.log('błąd sieci');
        lastErr = e;
        await sleep(3000 * attempt);
      }
    }
  }
  throw lastErr ?? new Error('Nie udało się pobrać danych z Overpass.');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- pomocnicze ----------
function heightMeters(tags) {
  const raw = tags.height ?? tags['building:height'];
  if (raw != null) {
    const h = parseFloat(String(raw).replace(',', '.'));
    if (!Number.isNaN(h) && h > 0) return { h, est: false };
  }
  const lv = tags['building:levels'];
  if (lv != null) {
    const l = parseFloat(lv);
    if (!Number.isNaN(l) && l > 0) return { h: Math.max(4, l * 3.2), est: false };
  }
  return { h: 12, est: true };
}
function minHeightMeters(tags) {
  const raw = tags.min_height;
  if (raw != null) {
    const h = parseFloat(String(raw).replace(',', '.'));
    if (!Number.isNaN(h) && h >= 0) return h;
  }
  const lv = tags['building:min_level'];
  if (lv != null) {
    const l = parseFloat(lv);
    if (!Number.isNaN(l) && l > 0) return l * 3.2;
  }
  return 0;
}

function category(tags) {
  const a = tags.amenity, t = tags.tourism, s = tags.shop, h = tags.historic;
  if (a === 'cafe') return 'kawiarnia';
  if (a === 'restaurant' || a === 'fast_food') return 'restauracja';
  if (a === 'bar' || a === 'pub') return 'bar';
  if (a === 'ice_cream') return 'lody';
  if (t === 'museum') return 'muzeum';
  if (t === 'gallery' || s === 'art') return 'galeria';
  if (a === 'place_of_worship') {
    const r = tags.religion;
    if (r === 'jewish') return 'synagoga';
    return 'kościół';
  }
  if (s === 'books' || a === 'library') return 'księgarnia';
  if (t === 'artwork') return 'sztuka';
  if (t === 'hotel') return 'hotel';
  if (h) return 'zabytek';
  if (s) return 'sklep';
  if (t === 'attraction' || t === 'viewpoint') return 'atrakcja';
  return 'inne';
}

function address(tags) {
  const street = tags['addr:street'] || '';
  const nr = tags['addr:housenumber'] || '';
  return `${street} ${nr}`.trim();
}

// kluczowe zabytki (dopasowanie po nazwie, bez względu na wielkość liter)
const LANDMARKS = [
  'wawel', 'sukiennice', 'kościół mariacki', 'bazylika mariacka',
  'stara synagoga', 'synagoga remu', 'synagoga tempel', 'synagoga izaaka',
  'synagoga wysoka', 'synagoga kupa', 'bazylika bożego ciała', 'kościół bożego ciała',
  'collegium maius', 'ratusz',
];
function isLandmark(tags) {
  const n = (tags.name || '').toLowerCase();
  if (!n) return false;
  return LANDMARKS.some((k) => n.includes(k));
}

// który obszar (points: in-polygon, poly/line: intersects). Zwraca id lub null.
function areaOf(feature) {
  const g = feature.geometry;
  if (!g) return null;
  try {
    if (g.type === 'Point') {
      for (const a of areaPolys) {
        if (turf.booleanPointInPolygon(feature, a.feature)) return a.id;
      }
      return null;
    }
    for (const a of areaPolys) {
      if (turf.booleanIntersects(feature, a.feature)) return a.id;
    }
  } catch {
    return null;
  }
  return null;
}

function toPoint(feature) {
  if (feature.geometry.type === 'Point') return feature;
  try {
    const c = turf.centroid(feature);
    return { type: 'Feature', geometry: c.geometry, properties: feature.properties };
  } catch {
    return null;
  }
}

function clipToBbox(feature) {
  const t = feature.geometry.type;
  if (t === 'Polygon' || t === 'MultiPolygon' || t === 'LineString' || t === 'MultiLineString') {
    try {
      const c = turf.bboxClip(feature, [minLon, minLat, maxLon, maxLat]);
      if (!c.geometry || !c.geometry.coordinates || c.geometry.coordinates.length === 0) return null;
      c.properties = feature.properties;
      return c;
    } catch {
      return feature;
    }
  }
  return feature;
}

// zaokrąglij współrzędne do 6 miejsc (mniejsze pliki)
function round(fc) {
  const r = (n) => Math.round(n * 1e6) / 1e6;
  const walk = (coords) =>
    typeof coords[0] === 'number'
      ? [r(coords[0]), r(coords[1])]
      : coords.map(walk);
  for (const f of fc.features) if (f.geometry) f.geometry.coordinates = walk(f.geometry.coordinates);
  return fc;
}

function fc(features) {
  return { type: 'FeatureCollection', features: features.filter(Boolean) };
}

// ---------- główny bieg ----------
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  let raw;
  if (USE_CACHE && fs.existsSync(RAW_CACHE)) {
    console.log('→ używam zapisanej odpowiedzi Overpass (_raw.json, bez sieci)');
    raw = JSON.parse(fs.readFileSync(RAW_CACHE, 'utf8'));
  } else {
    raw = await fetchOverpass();
    fs.mkdirSync(path.dirname(RAW_CACHE), { recursive: true });
    fs.writeFileSync(RAW_CACHE, JSON.stringify(raw));
    console.log('→ zapisano surową odpowiedź do data/osm/_raw.json (do --cached)');
  }
  const gj = osmtogeojson(raw);
  console.log(`→ osmtogeojson: ${gj.features.length} obiektów`);

  const buildings = [];
  const roads = [];
  const water = [];
  const green = [];
  const squares = [];
  const pois = [];
  const landmarks = [];

  for (const f of gj.features) {
    const tags = f.properties || {};
    const osmId = f.id || (tags.type && tags.id ? `${tags.type}/${tags.id}` : undefined);
    const geomType = f.geometry?.type;
    if (!geomType) continue;

    const isPoly = geomType === 'Polygon' || geomType === 'MultiPolygon';
    const isLine = geomType === 'LineString' || geomType === 'MultiLineString';

    // obszar
    const area = areaOf(f);
    if (!area) continue;

    // BUDYNKI
    if (tags.building && isPoly) {
      const { h, est } = heightMeters(tags);
      buildings.push({
        type: 'Feature',
        geometry: f.geometry,
        properties: {
          osm_id: osmId,
          name: tags.name || null,
          height: Math.round(h * 10) / 10,
          min_height: Math.round(minHeightMeters(tags) * 10) / 10,
          h_est: est,
          area,
        },
      });
    }

    // DROGI (tylko do etykiet ulic)
    if (tags.highway && isLine) {
      const clipped = clipToBbox(f);
      if (clipped) {
        roads.push({
          type: 'Feature',
          geometry: clipped.geometry,
          properties: { osm_id: osmId, name: tags.name || null, highway: tags.highway, area },
        });
      }
    }

    // WODA
    if ((tags.natural === 'water' || tags.waterway === 'riverbank' || tags.water) && isPoly) {
      const clipped = clipToBbox(f);
      if (clipped) {
        water.push({
          type: 'Feature',
          geometry: clipped.geometry,
          properties: { osm_id: osmId, name: tags.name || null, area },
        });
      }
    }

    // ZIELEŃ
    const isGreen =
      ['park', 'garden', 'common'].includes(tags.leisure) ||
      ['grass', 'cemetery', 'recreation_ground', 'village_green'].includes(tags.landuse);
    if (isGreen && isPoly) {
      const clipped = clipToBbox(f);
      if (clipped) {
        green.push({
          type: 'Feature',
          geometry: clipped.geometry,
          properties: { osm_id: osmId, name: tags.name || null, kind: tags.leisure || tags.landuse, area },
        });
      }
    }

    // PLACE (pedestrian area / place=square) — subtelny akcent ochry
    const isSquare =
      tags.place === 'square' ||
      (tags.highway === 'pedestrian' && tags.area === 'yes');
    if (isSquare && isPoly) {
      const clipped = clipToBbox(f);
      if (clipped) {
        squares.push({
          type: 'Feature',
          geometry: clipped.geometry,
          properties: { osm_id: osmId, name: tags.name || null, area },
        });
      }
    }

    // POI (punktowo)
    const isPoi =
      ['cafe', 'restaurant', 'bar', 'pub', 'fast_food', 'ice_cream', 'library', 'place_of_worship'].includes(tags.amenity) ||
      ['museum', 'gallery', 'artwork', 'attraction', 'hotel', 'viewpoint'].includes(tags.tourism) ||
      !!tags.shop ||
      !!tags.historic;
    if (isPoi && tags.name) {
      const pt = toPoint(f);
      if (pt) {
        // ponowny test obszaru dla centroidu (poly mógł wystawać)
        const parea = areaOf(pt) || area;
        pois.push({
          type: 'Feature',
          geometry: pt.geometry,
          properties: {
            osm_id: osmId,
            name: tags.name,
            kategoria: category(tags),
            adres: address(tags),
            amenity: tags.amenity || null,
            tourism: tags.tourism || null,
            shop: tags.shop || null,
            historic: tags.historic || null,
            opening_hours: tags.opening_hours || null,
            website: tags.website || tags['contact:website'] || null,
            area: parea,
          },
        });
      }
    }

    // ZABYTKI KLUCZOWE (obrys)
    if (isLandmark(tags) && isPoly) {
      landmarks.push({
        type: 'Feature',
        geometry: f.geometry,
        properties: { osm_id: osmId, name: tags.name, area },
      });
    }
  }

  const layers = {
    buildings: fc(buildings),
    roads: fc(roads),
    water: fc(water),
    green: fc(green),
    squares: fc(squares),
    pois: fc(pois),
    landmarks: fc(landmarks),
  };

  for (const [name, data] of Object.entries(layers)) {
    round(data);
    fs.writeFileSync(path.join(OUT, `${name}.geojson`), JSON.stringify(data));
  }

  printStats(layers);
}

function printStats(layers) {
  const line = '─'.repeat(52);
  console.log('\n' + line);
  console.log('  STATYSTYKA DANYCH OSM (przycięte do obszarów)');
  console.log(line);

  const byArea = (features) => {
    const c = { 'stare-miasto': 0, kazimierz: 0 };
    for (const f of features) c[f.properties.area] = (c[f.properties.area] || 0) + 1;
    return c;
  };

  const rowsGeom = [
    ['Budynki', layers.buildings.features],
    ['Drogi (odcinki)', layers.roads.features],
    ['Woda (obiekty)', layers.water.features],
    ['Zieleń (obiekty)', layers.green.features],
    ['Place', layers.squares.features],
    ['Zabytki kluczowe', layers.landmarks.features],
  ];
  for (const [label, feats] of rowsGeom) {
    const a = byArea(feats);
    console.log(
      `  ${label.padEnd(20)} ${String(feats.length).padStart(5)}` +
        `   (Stare Miasto ${a['stare-miasto']}, Kazimierz ${a.kazimierz})`,
    );
  }

  // budynki z realną wysokością vs estymowaną
  const est = layers.buildings.features.filter((f) => f.properties.h_est).length;
  const real = layers.buildings.features.length - est;
  console.log(
    `  ${'  ↳ wys. z OSM'.padEnd(20)} ${String(real).padStart(5)}` +
      `   (estymowane: ${est})`,
  );

  console.log(line);
  console.log('  POI wg kategorii:');
  const cats = {};
  for (const f of layers.pois.features) {
    const k = f.properties.kategoria;
    cats[k] = cats[k] || { 'stare-miasto': 0, kazimierz: 0, total: 0 };
    cats[k][f.properties.area] += 1;
    cats[k].total += 1;
  }
  const sorted = Object.entries(cats).sort((a, b) => b[1].total - a[1].total);
  for (const [k, v] of sorted) {
    console.log(
      `  ${k.padEnd(20)} ${String(v.total).padStart(5)}` +
        `   (SM ${v['stare-miasto']}, Kaz ${v.kazimierz})`,
    );
  }
  console.log(`  ${'RAZEM POI'.padEnd(20)} ${String(layers.pois.features.length).padStart(5)}`);
  console.log(line + '\n');

  // zapisz też do pliku
  fs.writeFileSync(
    path.join(OUT, '_stats.json'),
    JSON.stringify(
      {
        generated: new Date().toISOString(),
        counts: Object.fromEntries(
          Object.entries(layers).map(([k, v]) => [k, v.features.length]),
        ),
        poi_by_category: Object.fromEntries(sorted.map(([k, v]) => [k, v.total])),
      },
      null,
      2,
    ),
  );
}

main().catch((e) => {
  console.error('\n✗ Błąd:', e.message);
  process.exit(1);
});
