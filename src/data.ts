// Ładowanie lokalnych danych GeoJSON + plik moich ocen, join po osm_id.
import type {
  FeatureCollection,
  Feature,
  Point,
  Polygon,
  MultiPolygon,
  LineString,
} from 'geojson';

const BASE = import.meta.env.BASE_URL; // np. "/krakow-map/"

export interface MyPlaceEntry {
  osm_id: string | null;
  lon?: number;
  lat?: number;
  nazwa?: string;
  status: 'odwiedzone' | 'do odwiedzenia';
  ocena: number | null;
  data_wizyty: string | null;
  notatka: string | null;
  tagi: string[];
  foto: string | null;
}

export interface PoiProps {
  osm_id: string;
  name: string;
  kategoria: string;
  adres: string;
  opening_hours: string | null;
  website: string | null;
  area: string;
  mine?: boolean;
}

export interface MyPlaceProps extends Omit<MyPlaceEntry, 'lon' | 'lat'> {
  nazwa: string;
  kategoria: string;
  adres: string;
  area: string;
}

export interface LoadedData {
  areas: FeatureCollection<Polygon>;
  buildings: FeatureCollection<Polygon | MultiPolygon>;
  water: FeatureCollection<Polygon | MultiPolygon>;
  green: FeatureCollection<Polygon | MultiPolygon>;
  squares: FeatureCollection<Polygon | MultiPolygon>;
  roads: FeatureCollection<LineString>;
  pois: FeatureCollection<Point, PoiProps>;
  landmarks: FeatureCollection<Polygon | MultiPolygon>;
  myPlaces: FeatureCollection<Point, MyPlaceProps>;
  areasBbox: [number, number, number, number];
  categories: string[];
  counts: Record<string, { total: number; visited: number }>;
}

async function getJSON<T>(rel: string): Promise<T> {
  const res = await fetch(`${BASE}data/${rel}`);
  if (!res.ok) throw new Error(`Nie udało się wczytać data/${rel}: ${res.status}`);
  return res.json() as Promise<T>;
}

function bboxOf(fc: FeatureCollection): [number, number, number, number] {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const walk = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === 'number') {
      const [x, y] = c as number[];
      if (x < minX) minX = x; if (y < minY) minY = y;
      if (x > maxX) maxX = x; if (y > maxY) maxY = y;
    } else if (Array.isArray(c)) {
      for (const el of c) walk(el);
    }
  };
  for (const f of fc.features) if (f.geometry) walk((f.geometry as { coordinates: unknown }).coordinates);
  return [minX, minY, maxX, maxY];
}

export async function loadData(): Promise<LoadedData> {
  const [areas, buildings, water, green, squares, roads, pois, landmarks, mine] =
    await Promise.all([
      getJSON<FeatureCollection<Polygon>>('areas.geojson'),
      getJSON<FeatureCollection<Polygon | MultiPolygon>>('osm/buildings.geojson'),
      getJSON<FeatureCollection<Polygon | MultiPolygon>>('osm/water.geojson'),
      getJSON<FeatureCollection<Polygon | MultiPolygon>>('osm/green.geojson'),
      getJSON<FeatureCollection<Polygon | MultiPolygon>>('osm/squares.geojson'),
      getJSON<FeatureCollection<LineString>>('osm/roads.geojson'),
      getJSON<FeatureCollection<Point, PoiProps>>('osm/pois.geojson'),
      getJSON<FeatureCollection<Polygon | MultiPolygon>>('osm/landmarks.geojson'),
      getJSON<{ miejsca: MyPlaceEntry[] }>('my-places.json'),
    ]);

  // indeks POI po osm_id
  const poiById = new Map<string, Feature<Point, PoiProps>>();
  for (const f of pois.features) poiById.set(f.properties.osm_id, f);

  // zbuduj warstwę moich miejsc (join po osm_id lub lon/lat)
  const myFeatures: Feature<Point, MyPlaceProps>[] = [];
  for (const e of mine.miejsca || []) {
    let coords: [number, number] | null = null;
    let kategoria = 'moje';
    let adres = '';
    let area = 'stare-miasto';
    let nazwa = e.nazwa || 'Bez nazwy';
    if (e.osm_id && poiById.has(e.osm_id)) {
      const p = poiById.get(e.osm_id)!;
      coords = p.geometry.coordinates as [number, number];
      kategoria = p.properties.kategoria;
      adres = p.properties.adres;
      area = p.properties.area;
      nazwa = e.nazwa || p.properties.name;
      p.properties.mine = true;
    } else if (typeof e.lon === 'number' && typeof e.lat === 'number') {
      coords = [e.lon, e.lat];
    }
    if (!coords) continue;
    myFeatures.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: coords },
      properties: {
        osm_id: e.osm_id,
        nazwa,
        kategoria,
        adres,
        status: e.status,
        ocena: e.ocena,
        data_wizyty: e.data_wizyty,
        notatka: e.notatka,
        tagi: e.tagi || [],
        foto: e.foto,
        area,
      },
    });
  }
  const myPlaces: FeatureCollection<Point, MyPlaceProps> = {
    type: 'FeatureCollection',
    features: myFeatures,
  };

  // liczniki per kategoria
  const counts: Record<string, { total: number; visited: number }> = {};
  for (const f of pois.features) {
    const k = f.properties.kategoria;
    counts[k] = counts[k] || { total: 0, visited: 0 };
    counts[k].total += 1;
  }
  for (const f of myFeatures) {
    if (f.properties.status !== 'odwiedzone') continue;
    const k = f.properties.kategoria;
    counts[k] = counts[k] || { total: 0, visited: 0 };
    counts[k].visited += 1;
  }
  const categories = Object.keys(counts).sort((a, b) => counts[b].total - counts[a].total);

  return {
    areas, buildings, water, green, squares, roads, pois, landmarks, myPlaces,
    areasBbox: bboxOf(areas),
    categories,
    counts,
  };
}
