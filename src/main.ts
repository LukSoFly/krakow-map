import * as maplibregl from 'maplibre-gl';
// Worker MapLibre jako osobny plik emitowany przez Vite (z poprawnym base).
// Bez tego build produkcyjny szuka ./maplibre-gl-worker.mjs obok bundla → 404
// („Worker failed to load") i mapa nie rysuje danych. Dev działa i bez tego.
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import './styles.css';
import tokens from '../style/tokens.json';
import { applyTheme, getInitialMode, getMode, toggleMode, getPalette } from './theme';
import { loadData, type LoadedData } from './data';
import { buildBaseStyle, addOverlayLayers } from './style';
import { addMarkerImages } from './markers';
import { initUI } from './ui';

maplibregl.setWorkerUrl(maplibreWorkerUrl);

const map_center: [number, number] = tokens.map.center as [number, number];

function padBounds(
  bbox: [number, number, number, number],
  pad: number,
): [[number, number], [number, number]] {
  const [w, s, e, n] = bbox;
  return [[w - pad, s - pad], [e + pad, n + pad]];
}

function districtLabels(map: maplibregl.Map, data: LoadedData) {
  for (const f of data.areas.features) {
    const b = boundsOfRing((f.geometry.coordinates as number[][][])[0]);
    const el = document.createElement('div');
    el.className = 'district-label';
    el.textContent = (f.properties as { nazwa: string }).nazwa;
    new maplibregl.Marker({ element: el, anchor: 'center' })
      .setLngLat([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2])
      .addTo(map);
  }
}
function boundsOfRing(ring: number[][]): [number, number, number, number] {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x; if (y < minY) minY = y;
    if (x > maxX) maxX = x; if (y > maxY) maxY = y;
  }
  return [minX, minY, maxX, maxY];
}

/** Przycisk powrotu do domyślnego ujęcia 3D (pitch/bearing z tokenów).
 *  Ratunek, gdy po spłaszczeniu do widoku z góry trudno wrócić do makiety. */
function buildResetView(map: maplibregl.Map) {
  const btn = document.createElement('button');
  btn.className = 'ui-toggle ui-reset3d';
  btn.type = 'button';
  btn.title = 'Przywróć widok 3D';
  btn.textContent = '⟲ 3D';
  btn.addEventListener('click', () => {
    map.easeTo({
      pitch: tokens.map.pitch,
      bearing: tokens.map.bearing,
      duration: 600,
      essential: true,
    });
  });
  document.body.appendChild(btn);
}

function buildThemeToggle(map: maplibregl.Map) {
  const btn = document.createElement('button');
  btn.className = 'ui-toggle';
  btn.type = 'button';
  const label = () => { btn.textContent = getMode() === 'light' ? '◑ noc' : '◐ dzień'; };
  label();
  btn.addEventListener('click', () => {
    const next = toggleMode();
    const palette = applyTheme(next);
    repaint(map, palette);
    label();
  });
  document.body.appendChild(btn);
}

/** Przemalowanie warstw i znaczników po zmianie motywu (bez przeładowania stylu). */
function repaint(map: maplibregl.Map, p: ReturnType<typeof getPalette>) {
  addMarkerImages(map, p);
  map.setPaintProperty('bg', 'background-color', p.paper);
  map.setPaintProperty('green', 'fill-color', p.green);
  map.setPaintProperty('squares', 'fill-color', p.ochre);
  map.setPaintProperty('water', 'fill-color', p.water);
  map.setPaintProperty('buildings-3d', 'fill-extrusion-color', p.building);
  map.setPaintProperty('buildings-outline', 'line-color', p.outline);
  map.setPaintProperty('landmarks-outline', 'line-color', p.ink);
  for (const id of ['roads-label', 'landmarks-label', 'mine-visited', 'mine-todo']) {
    if (!map.getLayer(id)) continue;
    map.setPaintProperty(id, 'text-color', id === 'roads-label' ? p.steel : p.ink);
    map.setPaintProperty(id, 'text-halo-color', p.paper);
  }
}

async function init() {
  const palette = applyTheme(getInitialMode());
  let data: LoadedData;
  try {
    data = await loadData();
  } catch (e) {
    document.getElementById('map')!.innerHTML =
      `<div class="load-error">Nie udało się wczytać danych.<br><small>${(e as Error).message}</small><br><small>Uruchom <code>npm run fetch-osm</code>.</small></div>`;
    return;
  }

  const map = new maplibregl.Map({
    container: 'map',
    style: buildBaseStyle(data, palette),
    center: map_center,
    zoom: tokens.map.zoom,
    pitch: tokens.map.pitch,
    bearing: tokens.map.bearing,
    minZoom: tokens.map.minZoom,
    maxZoom: tokens.map.maxZoom,
    maxPitch: tokens.map.maxPitch,
    maxBounds: padBounds(data.areasBbox, tokens.map.boundsPaddingDeg),
    attributionControl: false,
    dragRotate: true,
    pitchWithRotate: true,
  });

  map.addControl(
    new maplibregl.AttributionControl({ compact: true, customAttribution: '© OpenStreetMap · ODbL' }),
    'bottom-right',
  );
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');

  map.on('load', () => {
    addMarkerImages(map, palette);
    addOverlayLayers(map);
    districtLabels(map, data);
    buildThemeToggle(map);
    buildResetView(map);
    initUI(map, data);
    // sygnał dla zrzutu ekranu / testów
    map.once('idle', () => {
      (window as unknown as { __mapReady?: boolean }).__mapReady = true;
    });
    (window as unknown as { __map?: maplibregl.Map }).__map = map;
  });
}

init();
