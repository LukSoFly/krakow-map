// Stan filtrów + budowa wyrażeń MapLibre i ich zastosowanie do warstw.
import type { Map as MLMap, FilterSpecification, ExpressionSpecification } from 'maplibre-gl';

export interface FilterState {
  search: string;
  onlyMine: boolean;
  status: 'all' | 'odwiedzone' | 'do odwiedzenia';
  area: 'all' | 'stare-miasto' | 'kazimierz';
  category: 'all' | string;
  minRating: number; // 1 = bez limitu
}

export function defaultState(): FilterState {
  return { search: '', onlyMine: false, status: 'all', area: 'all', category: 'all', minRating: 1 };
}

function areaExpr(s: FilterState): ExpressionSpecification | null {
  return s.area === 'all' ? null : ['==', ['get', 'area'], s.area];
}
function catExpr(s: FilterState): ExpressionSpecification | null {
  return s.category === 'all' ? null : ['==', ['get', 'kategoria'], s.category];
}
function searchExpr(s: FilterState): ExpressionSpecification | null {
  const q = s.search.trim().toLowerCase();
  if (!q) return null;
  const name: ExpressionSpecification = ['downcase', ['coalesce', ['get', 'name'], ['get', 'nazwa'], '']];
  return ['>=', ['index-of', q, name], 0];
}
function all(parts: (ExpressionSpecification | null)[]): FilterSpecification {
  const xs = parts.filter(Boolean) as ExpressionSpecification[];
  return ['all', ...xs] as FilterSpecification;
}

/**
 * Filtruje warstwę pozostałych POI (symbole „+"). Moje miejsca (pinezki HTML)
 * filtruje moduł pinezek osobno — patrz src/pins.ts i wywołanie w ui.ts.
 */
export function applyFilters(map: MLMap, s: FilterState): void {
  if (!map.getLayer('poi-plus')) return;
  map.setFilter('poi-plus', all([['!=', ['get', 'mine'], true], areaExpr(s), catExpr(s), searchExpr(s)]));
  setVisible(map, 'poi-plus', !s.onlyMine);
}

function setVisible(map: MLMap, layer: string, visible: boolean): void {
  if (map.getLayer(layer)) map.setLayoutProperty(layer, 'visibility', visible ? 'visible' : 'none');
}
