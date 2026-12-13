import tokens from '../style/tokens.json';

export type Mode = 'light' | 'dark';
export type Palette = typeof tokens.color;

const KEY = 'krakow-map-theme';
let current: Mode = 'light';

export function getInitialMode(): Mode {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* brak dostępu do localStorage */ }
  return 'light'; // plakat domyślnie jasny
}

export function getPalette(mode: Mode = current): Palette {
  return mode === 'dark' ? (tokens.colorDark as Palette) : (tokens.color as Palette);
}

export function getMode(): Mode {
  return current;
}

/** Ustawia zmienne CSS z tokenów i zapamiętuje tryb. Zwraca aktualną paletę. */
export function applyTheme(mode: Mode): Palette {
  current = mode;
  const palette = getPalette(mode);
  const root = document.documentElement;
  for (const [k, v] of Object.entries(palette)) {
    root.style.setProperty(`--c-${k}`, v as string);
  }
  root.style.setProperty('--font-display', `"${tokens.font.display}", system-ui, sans-serif`);
  root.style.setProperty('--font-mono', `"${tokens.font.mono}", ui-monospace, monospace`);
  root.style.setProperty('--display-ls', `${tokens.font.displayLetterSpacing}em`);
  root.setAttribute('data-theme', mode);
  try { localStorage.setItem(KEY, mode); } catch { /* ignore */ }
  return palette;
}

export function toggleMode(): Mode {
  return current === 'light' ? 'dark' : 'light';
}
