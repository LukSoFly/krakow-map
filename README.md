# Moje miejsca — Kraków

Minimalistyczna, statyczna mapa miejsc, które odwiedzam i oceniam w Krakowie —
na razie **Stare Miasto** (obręb Plant + Wawel) i **Kazimierz**. Styl „drukowanej mapy / plakatu",
bryły budynków w 3D (papierowa makieta), jeden kolor akcentu (cynober) zarezerwowany dla moich miejsc.

- **MapLibre GL JS** z własnym stylem wektorowym — bez podkładu, bez kluczy API.
- Wszystkie dane z **OpenStreetMap** zapisane lokalnie (GeoJSON), bez zapytań na żywo.
- Vite + vanilla TypeScript. Deploy: GitHub Actions → GitHub Pages.

## Szybki start

```bash
npm install
npm run dev        # http://localhost:5173/krakow-map/
npm run build      # produkcyjny build do dist/
npm run preview    # podgląd builda
```

## Jak dodać / ocenić miejsce

Edytuj **`public/data/my-places.json`** (klucz `miejsca`) i zrób commit — nie trzeba znać kodu.
Każdy wpis to:

```json
{
  "osm_id": "node/123456",
  "status": "odwiedzone",
  "ocena": 8,
  "data_wizyty": "2026-05-12",
  "notatka": "Dobra kawa, cicho rano.",
  "tagi": ["kawa", "śniadanie"],
  "foto": "node_123456.jpg"
}
```

- **`osm_id`** — identyfikator z OpenStreetMap (`node/…`, `way/…` lub `relation/…`).
  Znajdziesz go w `public/data/osm/pois.geojson` (pole `osm_id`) albo klikając miejsce na mapie
  (karta nieocenionego POI podaje gotowy `osm_id` do skopiowania).
- Jeśli miejsca **nie ma w OSM**, pomiń `osm_id` i podaj `"lon"` oraz `"lat"` (stopnie dziesiętne) + `"nazwa"`.
- **`status`** — `"odwiedzone"` lub `"do odwiedzenia"`. `ocena` (1–10) tylko dla odwiedzonych.
- **`foto`** — nazwa pliku w `public/photos/` (`.jpg`, `.png` lub `.svg`, opcjonalnie). Proporcja 4:3 wygląda najlepiej.
  Zdjęcie pojawia się jako **miniatura na pinezce** oraz w karcie i w Kolekcji.

Odwiedzone pokazują się jako **pinezka ze zdjęciem** (miniatura z plakietką oceny; wielkość zależna od oceny),
„do odwiedzenia" jako pusty cynobrowy kwadracik. Klik w pinezkę otwiera kartę; odwiedzone trafiają do widoku **Kolekcja**.
Moduł pinezek (`src/pins.ts`) działa na dowolnej kolekcji „moich miejsc" — przy dołożeniu nowej dzielnicy nie wymaga zmian.

### Nawigacja po mapie 3D

- Przeciąganie — przesuwanie; scroll / `+` `−` — zoom; prawy przycisk (lub przycisk kompasu) — obrót i pochylenie.
- **⟲ 3D** (prawy górny róg) — przywraca domyślne ujęcie makiety, gdy spłaszczysz mapę do widoku z góry.

## Jak odświeżyć dane OSM

```bash
npm run fetch-osm            # pobiera z Overpass API i przycina do granic obszarów
npm run fetch-osm -- --cached # ponowne przycięcie z zapisanej odpowiedzi (bez sieci) — np. po zmianie granic
```

Skrypt [`scripts/fetch-osm.mjs`](scripts/fetch-osm.mjs) zapisuje warstwy do `public/data/osm/`
(`buildings, roads, water, green, squares, pois, landmarks`) i wypisuje statystykę (budynki + POI wg kategorii).
Surowa odpowiedź trafia do `public/data/osm/_raw.json` (ignorowana w gicie) i służy do `--cached`.

### Granice obszarów

`public/data/areas.geojson` to dwa poligony (`stare-miasto`, `kazimierz`). Stare Miasto wyliczam z pierścienia
Plant + Wawelu + klina Stradomia skryptem [`scripts/_areas.mjs`](scripts/_areas.mjs) (Stradom domyka Stare Miasto
z północną krawędzią Kazimierza — bez tego budynki Stradomskiej wypadały poza obszary). Kazimierz zdefiniowany ręcznie.
Po zmianie granic uruchom `node scripts/_areas.mjs` (jeśli ruszasz skrypt granic), a potem `npm run fetch-osm -- --cached`,
by przyciąć dane na nowo (używa zapisanej odpowiedzi Overpass z `.cache/`, bez sieci).

Dokładanie kolejnej dzielnicy: dopisz poligon do `areas.geojson` (lub do skryptu granic), uruchom `fetch-osm`,
dodaj chip obszaru w panelu (`src/ui.ts`). Reszta — styl, pinezki, karty, filtry — działa bez zmian.

## Jak zmienić wygląd (paleta, czcionki, grubości linii)

Wszystko jest w jednym pliku: **[`style/tokens.json`](style/tokens.json)**.

- `color` / `colorDark` — paleta (jasna i ciemna). `accent` to cynober moich miejsc.
- `map` — domyślny widok (`center`, `zoom`, `pitch`, `bearing`), `maxBounds` liczy się z granic.
- `extrusion.exaggeration` — przewyższenie brył 3D. `line.*` — grubości obrysów. `marker.*` — znaczniki.
- `font` — kroje (grotesk + monospace). Zmiana kroju na mapie wymaga przegenerowania glifów (niżej).

### Glify etykiet (jednorazowo / po zmianie krojów)

Etykiety na mapie używają glifów SDF (self-hosted, bez zależności na żywo):

```bash
npm run build-glyphs   # pobiera TTF i generuje public/fonts/<krój>/<zakres>.pbf
```

Typografia UI (panel, karty) ładuje się z Google Fonts w `index.html`.

## Deploy (GitHub Pages)

Repo buduje się i publikuje przez [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)
przy każdym pushu do `main`. W ustawieniach repo: **Settings → Pages → Source: GitHub Actions**.

Ścieżka bazowa to `/krakow-map/` (w [`vite.config.ts`](vite.config.ts)) — jeśli repo nazwiesz inaczej,
zmień `base` na `'/<nazwa-repo>/'`.

## Struktura

```
public/data/          # dane (edytowalne): areas.geojson, my-places.json, osm/*.geojson
public/fonts/         # glify SDF etykiet
public/photos/        # zdjęcia miejsc (opcjonalne)
style/tokens.json     # paleta, czcionki, parametry mapy — jedno źródło prawdy
scripts/fetch-osm.mjs # Overpass → GeoJSON
scripts/build-glyphs.mjs
src/                  # main, style, data, ui, card, collection, filters, markers, theme
```

## Licencja danych

Dane mapy © **OpenStreetMap contributors**, licencja **ODbL**. Atrybucja widoczna na mapie.
