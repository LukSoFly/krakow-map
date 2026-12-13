// Znaczniki rysowane na canvas i dodawane do mapy jako obrazki (bez glifów/ikon zewnętrznych).
import type { Map as MLMap } from 'maplibre-gl';
import type { Palette } from './theme';

const RATIO = 2; // ostrość na ekranach hi-dpi

interface Img { width: number; height: number; data: Uint8ClampedArray }

function canvas(sizePx: number): { ctx: CanvasRenderingContext2D; px: number } {
  const px = Math.round(sizePx * RATIO);
  const c = document.createElement('canvas');
  c.width = px; c.height = px;
  const ctx = c.getContext('2d')!;
  ctx.scale(RATIO, RATIO);
  return { ctx, px };
}
function toImg(ctx: CanvasRenderingContext2D, px: number): Img {
  const d = ctx.getImageData(0, 0, px, px);
  return { width: px, height: px, data: d.data };
}

/** Pełny kwadrat (moje ocenione) — cynober + cienki obrys. */
function squareFilled(fill: string, ink: string): Img {
  const S = 22;
  const { ctx, px } = canvas(S);
  const m = 2, r = 2, s = S - m * 2;
  roundRect(ctx, m, m, s, s, r);
  ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = 1; ctx.strokeStyle = ink; ctx.globalAlpha = 0.9; ctx.stroke();
  return toImg(ctx, px);
}

/** Pusty kwadrat z obrysem (do odwiedzenia). */
function squareOutline(stroke: string, paper: string): Img {
  const S = 22;
  const { ctx, px } = canvas(S);
  const m = 2.5, r = 2, s = S - m * 2;
  roundRect(ctx, m, m, s, s, r);
  ctx.fillStyle = paper; ctx.globalAlpha = 0.55; ctx.fill();
  ctx.globalAlpha = 1; ctx.lineWidth = 2; ctx.strokeStyle = stroke; ctx.stroke();
  return toImg(ctx, px);
}

/** Drobny znak „+” (pozostałe POI). */
function plus(color: string): Img {
  const S = 13;
  const { ctx, px } = canvas(S);
  ctx.strokeStyle = color; ctx.lineWidth = 1.4; ctx.lineCap = 'butt';
  const c = S / 2, a = 3.6;
  ctx.beginPath();
  ctx.moveTo(c - a, c); ctx.lineTo(c + a, c);
  ctx.moveTo(c, c - a); ctx.lineTo(c, c + a);
  ctx.stroke();
  return toImg(ctx, px);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Dodaje (lub odświeża przy zmianie motywu) obrazki znaczników. */
export function addMarkerImages(map: MLMap, p: Palette): void {
  const imgs: Record<string, Img> = {
    'sq-filled': squareFilled(p.accent, p.ink),
    'sq-outline': squareOutline(p.accent, p.paper),
    'plus': plus(p.steel),
  };
  for (const [name, img] of Object.entries(imgs)) {
    if (map.hasImage(name)) map.removeImage(name);
    map.addImage(name, img, { pixelRatio: RATIO });
  }
}
