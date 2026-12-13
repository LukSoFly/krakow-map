// Widok „kolekcja": siatka miniatur odwiedzonych miejsc (jak zdjęcia na stalowym panelu).
import type { Feature, Point } from 'geojson';
import type { LoadedData, MyPlaceProps } from './data';

const BASE = import.meta.env.BASE_URL;
type MyFeat = Feature<Point, MyPlaceProps>;

export interface Collection {
  el: HTMLElement;
  show(): void;
  hide(): void;
  isOpen(): boolean;
}

export function createCollection(
  data: LoadedData,
  onPick: (f: MyFeat) => void,
  onBack: () => void,
): Collection {
  const el = document.createElement('section');
  el.className = 'collection';
  el.hidden = true;
  document.body.appendChild(el);

  let sort: 'ocena' | 'data' = 'ocena';

  function visited(): MyFeat[] {
    return data.myPlaces.features.filter((f) => f.properties.status === 'odwiedzone');
  }
  function sorted(): MyFeat[] {
    const v = visited();
    if (sort === 'ocena') return v.sort((a, b) => (b.properties.ocena ?? 0) - (a.properties.ocena ?? 0));
    return v.sort((a, b) => String(b.properties.data_wizyty ?? '').localeCompare(String(a.properties.data_wizyty ?? '')));
  }

  function render() {
    const items = sorted();
    el.innerHTML = `
      <header class="collection-head">
        <div class="collection-title">
          <button class="collection-back">← Mapa</button>
          <h2>Kolekcja <span>${items.length} odwiedzonych</span></h2>
        </div>
        <div class="collection-sort">
          <button data-sort="ocena" class="${sort === 'ocena' ? 'on' : ''}">wg oceny</button>
          <button data-sort="data" class="${sort === 'data' ? 'on' : ''}">wg daty</button>
        </div>
      </header>
      <div class="collection-grid">
        ${items.map(thumb).join('') || '<p class="collection-empty">Brak odwiedzonych miejsc. Dodaj wpis w <code>my-places.json</code>.</p>'}
      </div>`;

    el.querySelector('.collection-back')!.addEventListener('click', onBack);
    el.querySelectorAll<HTMLButtonElement>('.collection-sort button').forEach((b) =>
      b.addEventListener('click', () => { sort = b.dataset.sort as 'ocena' | 'data'; render(); }),
    );
    el.querySelectorAll<HTMLElement>('.thumb').forEach((t) =>
      t.addEventListener('click', () => {
        const id = t.dataset.idx!;
        onPick(items[Number(id)]);
      }),
    );
  }

  function thumb(f: MyFeat, i: number): string {
    const p = f.properties;
    const img = p.foto
      ? `<img src="${BASE}photos/${p.foto}" alt="" loading="lazy" />`
      : `<div class="thumb-empty"><span>+</span></div>`;
    return `
      <button class="thumb" data-idx="${i}">
        <div class="thumb-photo">${img}<span class="thumb-rating">${p.ocena ?? '–'}</span></div>
        <div class="thumb-name">${escapeHtml(p.nazwa)}</div>
        <div class="thumb-meta">${escapeHtml(p.kategoria)}${p.data_wizyty ? ' · ' + p.data_wizyty : ''}</div>
      </button>`;
  }

  return {
    el,
    show() { render(); el.hidden = false; },
    hide() { el.hidden = true; },
    isOpen() { return !el.hidden; },
  };
}

function escapeHtml(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!),
  );
}
