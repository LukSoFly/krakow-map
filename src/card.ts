// Karta miejsca w układzie plakatu.
const BASE = import.meta.env.BASE_URL;

export interface CardData {
  nazwa: string;
  kategoria: string;
  adres: string;
  mine: boolean;
  status?: string | null;
  ocena?: number | null;
  data_wizyty?: string | null;
  notatka?: string | null;
  tagi?: string[];
  foto?: string | null;
  website?: string | null;
  opening_hours?: string | null;
  osm_id?: string | null;
}

export interface Card {
  el: HTMLElement;
  open(d: CardData): void;
  close(): void;
  onClose(cb: () => void): void;
}

export function createCard(): Card {
  const el = document.createElement('aside');
  el.className = 'place-card';
  el.hidden = true;
  document.body.appendChild(el);
  let closeCb: (() => void) | null = null;

  function close() {
    el.hidden = true;
    el.innerHTML = '';
    closeCb?.();
  }

  function open(d: CardData) {
    const photo = d.foto
      ? `<img src="${BASE}photos/${d.foto}" alt="${esc(d.nazwa)}" loading="lazy" />`
      : `<div class="card-photo-empty"><span>+</span></div>`;

    const metaBits = [d.kategoria, d.adres].filter(Boolean).join(' · ');
    const rating =
      d.mine && d.status === 'odwiedzone' && d.ocena != null
        ? `<div class="card-rating"><b>${d.ocena}</b><span>/10</span></div>`
        : d.mine && d.status === 'do odwiedzenia'
          ? `<div class="card-flag">do odwiedzenia</div>`
          : '';

    const date = d.data_wizyty ? `<div class="card-row">wizyta · ${esc(d.data_wizyty)}</div>` : '';
    const hours = !d.mine && d.opening_hours ? `<div class="card-row">godziny · ${esc(d.opening_hours)}</div>` : '';
    const note = d.notatka ? `<p class="card-note">${esc(d.notatka)}</p>` : '';
    const tags = d.tagi && d.tagi.length
      ? `<div class="card-tags">${d.tagi.map((t) => `<span>+ ${esc(t)}</span>`).join('')}</div>`
      : '';
    const link = d.website
      ? `<a class="card-link" href="${esc(d.website)}" target="_blank" rel="noopener">strona ↗</a>`
      : '';
    const hint = !d.mine
      ? `<div class="card-hint">nieocenione — dodaj wpis z <code>osm_id: "${esc(d.osm_id || '')}"</code> do <code>my-places.json</code></div>`
      : '';

    el.innerHTML = `
      <button class="card-close" aria-label="Zamknij">×</button>
      <div class="card-photo">${photo}</div>
      <div class="card-body">
        <div class="card-head">
          <h2 class="card-name">${esc(d.nazwa)}</h2>
          ${rating}
        </div>
        <div class="card-meta">${esc(metaBits)}</div>
        ${date}${hours}${note}${tags}${link}${hint}
      </div>`;
    el.querySelector('.card-close')!.addEventListener('click', close);
    el.hidden = false;
  }

  return { el, open, close, onClose: (cb) => { closeCb = cb; } };
}

function esc(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!),
  );
}
