// Panel sterujący: tytuł, zakładki Mapa/Kolekcja, filtry, wyszukiwarka, toggle, liczniki.
import type { Map as MLMap, MapGeoJSONFeature } from 'maplibre-gl';
import tokens from '../style/tokens.json';
import type { LoadedData } from './data';
import { createCard, type CardData } from './card';
import { createCollection } from './collection';
import { applyFilters, defaultState, type FilterState } from './filters';
import { createPinLayer } from './pins';

const PLACE_LAYERS = ['poi-plus'];

export function initUI(map: MLMap, data: LoadedData): void {
  const state = defaultState();
  const card = createCard();

  // Pinezki moich miejsc (znaczniki HTML ze zdjęciem). Klik → karta.
  const pins = createPinLayer(map, data, (f) => {
    openCard(toCardData(f.properties, true));
    const [lon, lat] = f.geometry.coordinates;
    flyTo(lon, lat, false);
  });
  pins.setZoomLabels(map.getZoom());
  map.on('zoom', () => pins.setZoomLabels(map.getZoom()));

  const collection = createCollection(
    data,
    (f) => {
      setView('mapa');
      const [lon, lat] = f.geometry.coordinates;
      flyTo(lon, lat);
      openCard(toCardData(f.properties, true));
    },
    () => setView('mapa'),
  );

  // ---- panel DOM ----
  const root = document.createElement('div');
  root.id = 'ui-root';
  root.innerHTML = panelHtml(data.categories);
  document.body.appendChild(root);
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;

  const counterEl = $('.counter');

  // ---- widoki ----
  function setView(v: 'mapa' | 'kolekcja') {
    root.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) =>
      b.classList.toggle('on', b.dataset.view === v),
    );
    if (v === 'kolekcja') collection.show();
    else collection.hide();
  }
  root.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) =>
    b.addEventListener('click', () => setView(b.dataset.view as 'mapa' | 'kolekcja')),
  );

  // ---- zwijanie panelu (mobile) ----
  $('.panel-collapse').addEventListener('click', () => root.classList.toggle('collapsed'));

  // ---- filtry ----
  const update = () => { applyFilters(map, state); pins.applyFilter(state); updateCounter(); };

  $<HTMLInputElement>('.f-search').addEventListener('input', (e) => {
    state.search = (e.target as HTMLInputElement).value;
    update();
  });
  $<HTMLInputElement>('.f-onlymine').addEventListener('change', (e) => {
    state.onlyMine = (e.target as HTMLInputElement).checked;
    update();
  });
  bindChips('.f-status', (v) => { state.status = v as FilterState['status']; update(); });
  bindChips('.f-area', (v) => { state.area = v as FilterState['area']; update(); });
  $<HTMLSelectElement>('.f-category').addEventListener('change', (e) => {
    state.category = (e.target as HTMLSelectElement).value;
    update();
  });
  const ratingVal = $('.f-rating-v');
  $<HTMLInputElement>('.f-rating').addEventListener('input', (e) => {
    state.minRating = Number((e.target as HTMLInputElement).value);
    ratingVal.textContent = state.minRating > 1 ? String(state.minRating) : '—';
    update();
  });

  function bindChips(sel: string, cb: (v: string) => void) {
    const group = $(sel);
    group.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
      b.addEventListener('click', () => {
        group.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
        b.classList.add('on');
        cb(b.dataset.v!);
      }),
    );
  }

  // ---- liczniki ----
  function updateCounter() {
    const { total, visited } = countFor(data, state.area, state.category);
    const label = state.category === 'all' ? 'miejsc' : state.category;
    counterEl.innerHTML = `odwiedzone: <b>${visited}</b> / ${total} · ${label}`;
  }

  // ---- karta + klik ----
  function openCard(d: CardData) { card.open(d); }
  for (const layer of PLACE_LAYERS) {
    map.on('click', layer, (e) => {
      const f = e.features?.[0];
      if (!f) return;
      const mine = layer !== 'poi-plus';
      openCard(toCardData(f.properties, mine));
      const g = f.geometry;
      if (g.type === 'Point') flyTo(g.coordinates[0], g.coordinates[1], false);
    });
    map.on('mouseenter', layer, () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = ''; });
  }

  function flyTo(lon: number, lat: number, zoomIn = true) {
    map.flyTo({
      center: [lon, lat],
      zoom: zoomIn ? Math.max(map.getZoom(), 16.6) : map.getZoom(),
      pitch: tokens.map.pitch,
      duration: 900,
      essential: true,
    });
  }

  update();
}

// liczniki z danych
function countFor(data: LoadedData, area: string, category: string) {
  let total = 0, visited = 0;
  for (const f of data.pois.features) {
    if (area !== 'all' && f.properties.area !== area) continue;
    if (category !== 'all' && f.properties.kategoria !== category) continue;
    total++;
  }
  for (const f of data.myPlaces.features) {
    if (f.properties.status !== 'odwiedzone') continue;
    if (area !== 'all' && f.properties.area !== area) continue;
    if (category !== 'all' && f.properties.kategoria !== category) continue;
    visited++;
  }
  return { total, visited };
}

// właściwości klikniętego obiektu → dane karty
function toCardData(props: MapGeoJSONFeature['properties'], mine: boolean): CardData {
  let tagi: string[] = [];
  const raw = props.tagi;
  if (Array.isArray(raw)) tagi = raw;
  else if (typeof raw === 'string' && raw) { try { tagi = JSON.parse(raw); } catch { tagi = [raw]; } }
  return {
    nazwa: props.nazwa ?? props.name ?? 'Bez nazwy',
    kategoria: props.kategoria ?? '',
    adres: props.adres ?? '',
    mine,
    status: props.status,
    ocena: props.ocena ?? null,
    data_wizyty: props.data_wizyty ?? null,
    notatka: props.notatka ?? null,
    tagi,
    foto: props.foto ?? null,
    website: props.website ?? null,
    opening_hours: props.opening_hours ?? null,
    osm_id: props.osm_id ?? null,
  };
}

function panelHtml(categories: string[]): string {
  const opts = ['<option value="all">wszystkie kategorie</option>']
    .concat(categories.map((c) => `<option value="${c}">${c}</option>`))
    .join('');
  return `
    <div class="panel">
      <div class="brand">
        <div class="brand-title">Moje miejsca</div>
        <div class="brand-sub">Kraków · Stare Miasto + Kazimierz</div>
      </div>
      <div class="tabs">
        <button data-view="mapa" class="on">Mapa</button>
        <button data-view="kolekcja">Kolekcja</button>
      </div>
      <div class="filters">
        <input class="f-search" type="search" placeholder="Szukaj nazwy…" autocomplete="off" />
        <label class="f-toggle"><input type="checkbox" class="f-onlymine" /> <span>tylko moje miejsca</span></label>
        <div class="chips f-status">
          <button data-v="all" class="on">wszystkie</button>
          <button data-v="odwiedzone">odwiedzone</button>
          <button data-v="do odwiedzenia">do odwiedzenia</button>
        </div>
        <div class="chips f-area">
          <button data-v="all" class="on">cały obszar</button>
          <button data-v="stare-miasto">Stare Miasto</button>
          <button data-v="kazimierz">Kazimierz</button>
        </div>
        <select class="f-category">${opts}</select>
        <label class="f-rating-l">ocena min <span class="f-rating-v">—</span>
          <input class="f-rating" type="range" min="1" max="10" value="1" step="1" />
        </label>
        <div class="counter"></div>
      </div>
      <button class="panel-collapse" aria-label="Zwiń / rozwiń panel">≡</button>
    </div>`;
}
