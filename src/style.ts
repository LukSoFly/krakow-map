// Budowa własnego stylu MapLibre z tokenów i lokalnych danych. Bez podkładu, bez kluczy API.
import type { StyleSpecification, ExpressionSpecification, Map as MLMap } from 'maplibre-gl';
import tokens from '../style/tokens.json';
import type { LoadedData } from './data';
import type { Palette } from './theme';

const BASE = import.meta.env.BASE_URL;

/** Mnożnik szerokości jezdni wg klasy drogi (OSM highway). */
const roadClassFactor: ExpressionSpecification = [
  'match', ['get', 'highway'],
  ['motorway', 'trunk', 'primary', 'primary_link'], 2.4,
  ['secondary', 'secondary_link'], 1.8,
  ['tertiary', 'tertiary_link'], 1.4,
  ['residential', 'unclassified', 'living_street', 'road'], 1.0,
  'pedestrian', 1.15,
  'service', 0.55,
  ['footway', 'path', 'steps', 'cycleway', 'track', 'corridor'], 0.4,
  0.8,
];

// Szerokość jezdni (px). MapLibre wymaga, by „zoom" było wejściem top-level
// interpolate, dlatego mnożnik klasy drogi wchodzi w wartości przystanków.
const roadSurfaceWidth: ExpressionSpecification = [
  'interpolate', ['exponential', 1.6], ['zoom'],
  13, ['*', roadClassFactor, 0.6],
  16, ['*', roadClassFactor, 3.2],
  19, ['*', roadClassFactor, 12],
  20.5, ['*', roadClassFactor, 22],
];
const roadCasingWidth: ExpressionSpecification = [
  'interpolate', ['exponential', 1.6], ['zoom'],
  13, ['+', ['*', roadClassFactor, 0.6], 1.3],
  16, ['+', ['*', roadClassFactor, 3.2], 1.3],
  19, ['+', ['*', roadClassFactor, 12], 1.3],
  20.5, ['+', ['*', roadClassFactor, 22], 1.3],
];

/** Drobne drogi (chodniki, ścieżki) rysujemy dopiero od bliższego zoomu — mniej szumu. */
const minorRoad: ExpressionSpecification = [
  'match', ['get', 'highway'],
  ['footway', 'path', 'steps', 'cycleway', 'track', 'corridor', 'service'], true,
  false,
];

/** Styl bazowy: tło, zieleń, woda, ulice, place, bryły 3D, obrysy. (Symbole dodaje addOverlayLayers.) */
export function buildBaseStyle(data: LoadedData, p: Palette): StyleSpecification {
  const geo = (d: unknown) => ({ type: 'geojson' as const, data: d as GeoJSON.GeoJSON });

  const outlineWidth: ExpressionSpecification = [
    'interpolate', ['linear'], ['zoom'],
    tokens.line.buildingOutlineMinZoom, tokens.line.buildingOutlineMin,
    18, tokens.line.buildingOutlineMax,
  ];

  return {
    version: 8,
    name: 'krakow-poster',
    glyphs: `${BASE}fonts/{fontstack}/{range}.pbf`,
    sources: {
      green: geo(data.green),
      water: geo(data.water),
      squares: geo(data.squares),
      buildings: geo(data.buildings),
      landmarks: geo(data.landmarks),
      pois: geo(data.pois),
      mine: geo(data.myPlaces),
      roads: geo(data.roads),
    },
    // niskie światło kierunkowe => bryły prawie płaskie (papierowa makieta)
    light: {
      anchor: 'viewport',
      color: '#ffffff',
      intensity: tokens.extrusion.directional,
      position: [1.2, 210, 34],
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': p.paper } },
      {
        id: 'green', type: 'fill', source: 'green',
        paint: { 'fill-color': p.green, 'fill-opacity': 0.9 },
      },
      {
        id: 'squares', type: 'fill', source: 'squares',
        paint: { 'fill-color': p.ochre, 'fill-opacity': 0.55 },
      },
      {
        id: 'water', type: 'fill', source: 'water',
        paint: { 'fill-color': p.water },
      },
      // ---- ULICE (nawierzchnia + krawędź) — pod bryłami, tworzą realny układ ----
      {
        id: 'roads-casing', type: 'line', source: 'roads',
        minzoom: 13.5,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': p.roadEdge,
          'line-width': roadCasingWidth,
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 15, 0.5, 17, 0.7],
        },
      },
      {
        id: 'roads-surface', type: 'line', source: 'roads',
        minzoom: 13.5,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['case', minorRoad, p.roadMinor, p.road],
          'line-width': roadSurfaceWidth,
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 13.5, 0.4, 15, 0.9, 17, 1],
        },
      },
      {
        id: 'buildings-3d', type: 'fill-extrusion', source: 'buildings',
        paint: {
          'fill-extrusion-color': p.building,
          'fill-extrusion-height': ['*', ['get', 'height'], tokens.extrusion.exaggeration],
          'fill-extrusion-base': ['coalesce', ['get', 'min_height'], 0],
          'fill-extrusion-opacity': tokens.extrusion.opacity,
          'fill-extrusion-vertical-gradient': tokens.extrusion.verticalGradient,
        },
      },
      {
        id: 'buildings-outline', type: 'line', source: 'buildings',
        minzoom: tokens.line.buildingOutlineMinZoom,
        paint: {
          'line-color': p.outline,
          'line-width': outlineWidth,
          'line-opacity': 0.75,
        },
      },
      {
        id: 'landmarks-outline', type: 'line', source: 'landmarks',
        paint: { 'line-color': p.ink, 'line-width': tokens.line.landmarkOutline },
      },
      {
        id: 'roads-label', type: 'symbol', source: 'roads',
        minzoom: 15.5,
        filter: ['!=', ['coalesce', ['get', 'name'], ''], ''],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['IBM Plex Mono'],
          'symbol-placement': 'line',
          'text-size': ['interpolate', ['linear'], ['zoom'], 15.5, 9, 18, 11.5],
          'text-letter-spacing': 0.02,
          'text-max-angle': 38,
          'symbol-spacing': 280,
          'text-padding': 4,
        },
        paint: {
          'text-color': p.steel,
          'text-halo-color': p.paper,
          'text-halo-width': 1.3,
        },
      },
      {
        id: 'landmarks-label', type: 'symbol', source: 'landmarks',
        minzoom: 13.5,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Inter Tight'],
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.12,
          'text-size': ['interpolate', ['linear'], ['zoom'], 14, 8.5, 17, 12],
          'text-max-width': 7,
          'text-allow-overlap': false,
        },
        paint: {
          'text-color': p.ink,
          'text-halo-color': p.paper,
          'text-halo-width': 1.6,
          'text-opacity': 0.92,
        },
      },
    ],
  };
}

/**
 * Warstwa symboli dla POZOSTAŁYCH POI (drobny „+"). Moje miejsca rysuje moduł
 * pinezek (src/pins.ts) jako znaczniki HTML ze zdjęciem — nie tutaj.
 */
export function addOverlayLayers(map: MLMap): void {
  map.addLayer({
    id: 'poi-plus', type: 'symbol', source: 'pois',
    minzoom: tokens.marker.plusMinZoom,
    filter: ['!=', ['get', 'mine'], true],
    layout: {
      'icon-image': 'plus',
      'icon-size': 0.72,
      'icon-allow-overlap': false,
      'icon-padding': 2,
    },
  });
}
