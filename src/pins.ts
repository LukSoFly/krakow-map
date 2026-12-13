// Moduł pinezek moich miejsc: znaczniki HTML z miniaturą zdjęcia.
// Odwiedzone → kwadratowa miniatura (zdjęcie lub cynober z oceną), wielkość wg oceny.
// Do odwiedzenia → pusty cynobrowy kwadracik.
// Klik → callback (otwiera kartę). Filtrowanie i etykiety obsługiwane tu, w JS,
// bo to garść obiektów — reszta POI jest lekką warstwą symboli w stylu mapy.
//
// Projekt pod rozbudowę na kolejne dzielnice: moduł nie zna granic ani kategorii,
// działa na dowolnej kolekcji „moich miejsc" (data.myPlaces).
import * as maplibregl from 'maplibre-gl';
import type { Map as MLMap } from 'maplibre-gl';
import type { Feature, Point } from 'geojson';
import tokens from '../style/tokens.json';
import type { LoadedData, MyPlaceProps } from './data';
import type { FilterState } from './filters';

const BASE = import.meta.env.BASE_URL;

export interface PinLayer {
  applyFilter(state: FilterState): void;
  setZoomLabels(zoom: number): void;
  destroy(): void;
}

type MyFeature = Feature<Point, MyPlaceProps>;

function thumbSize(ocena: number | null): number {
  const { thumbMinPx, thumbMaxPx } = tokens.pin;
  const o = typeof ocena === 'number' ? ocena : 6;
  const t = Math.min(1, Math.max(0, (o - tokens.marker.ratingMin) / (tokens.marker.ratingMax - tokens.marker.ratingMin)));
  return Math.round(thumbMinPx + (thumbMaxPx - thumbMinPx) * t);
}

function buildElement(f: MyFeature): HTMLElement {
  const p = f.properties;
  const visited = p.status === 'odwiedzone';
  const el = document.createElement('div');
  el.className = `pin ${visited ? 'pin-visited' : 'pin-todo'}`;

  if (visited) {
    const size = thumbSize(p.ocena);
    const thumb = document.createElement('div');
    thumb.className = 'pin-thumb';
    thumb.style.width = `${size}px`;
    thumb.style.height = `${size}px`;
    if (p.foto) {
      const img = document.createElement('img');
      img.src = `${BASE}photos/${p.foto}`;
      img.alt = p.nazwa;
      img.loading = 'lazy';
      img.onerror = () => { thumb.classList.add('pin-thumb-fallback'); img.remove(); renderFallback(); };
      thumb.appendChild(img);
    } else {
      thumb.classList.add('pin-thumb-fallback');
    }
    function renderFallback() {
      if (p.ocena != null) {
        const n = document.createElement('span');
        n.className = 'pin-score';
        n.textContent = String(p.ocena);
        thumb.appendChild(n);
      }
    }
    if (!p.foto) renderFallback();
    // plakietka z oceną na zdjęciu
    if (p.foto && p.ocena != null) {
      const badge = document.createElement('span');
      badge.className = 'pin-badge';
      badge.textContent = String(p.ocena);
      thumb.appendChild(badge);
    }
    el.appendChild(thumb);
  } else {
    const sq = document.createElement('div');
    sq.className = 'pin-square';
    sq.style.width = `${tokens.pin.todoPx}px`;
    sq.style.height = `${tokens.pin.todoPx}px`;
    el.appendChild(sq);
  }

  const stem = document.createElement('div');
  stem.className = 'pin-stem';
  el.appendChild(stem);

  const label = document.createElement('div');
  label.className = 'pin-label';
  label.textContent = p.nazwa;
  el.appendChild(label);

  return el;
}

function matches(p: MyPlaceProps, s: FilterState): boolean {
  if (s.area !== 'all' && p.area !== s.area) return false;
  if (s.category !== 'all' && p.kategoria !== s.category) return false;
  if (s.search.trim()) {
    const q = s.search.trim().toLowerCase();
    if (!p.nazwa.toLowerCase().includes(q)) return false;
  }
  const visited = p.status === 'odwiedzone';
  if (s.status === 'odwiedzone' && !visited) return false;
  if (s.status === 'do odwiedzenia' && visited) return false;
  if (s.minRating > 1) {
    if (!visited) return false;
    if ((p.ocena ?? 0) < s.minRating) return false;
  }
  return true;
}

export function createPinLayer(
  map: MLMap,
  data: LoadedData,
  onClick: (f: MyFeature) => void,
): PinLayer {
  const entries: { feature: MyFeature; marker: maplibregl.Marker; el: HTMLElement }[] = [];

  for (const f of data.myPlaces.features as MyFeature[]) {
    const el = buildElement(f);
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      onClick(f);
    });
    const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
      .setLngLat(f.geometry.coordinates as [number, number])
      .addTo(map);
    entries.push({ feature: f, marker, el });
  }

  function applyFilter(state: FilterState) {
    for (const e of entries) {
      e.el.style.display = matches(e.feature.properties, state) ? '' : 'none';
    }
  }

  function setZoomLabels(zoom: number) {
    const on = zoom >= tokens.pin.labelMinZoom;
    for (const e of entries) e.el.classList.toggle('pin-labels-on', on);
  }

  function destroy() {
    for (const e of entries) e.marker.remove();
    entries.length = 0;
  }

  return { applyFilter, setZoomLabels, destroy };
}
