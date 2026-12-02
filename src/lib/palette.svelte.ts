// Settings → General → Colours: each shelf in its own colour (the default since 2026-12-02,
// plans/fundus/colour.html, idea A) or the monochrome look from before, ink with one yellow, for
// whoever prefers it. Monochrome is <html data-palette="mono">; public/boot.js applies it before
// first paint, so keep the key and the attribute in step there. The shelf colours themselves are in
// app.css ("Shelf colours").
import { themeShift } from '../../vendor/ewo/elements/theme-shift.js';

export type Palette = 'colour' | 'mono';

const KEY = 'fundus:palette';

function load(): Palette {
  try {
    return localStorage.getItem(KEY) === 'mono' ? 'mono' : 'colour';
  } catch {
    return 'colour';
  }
}

class PaletteSetting {
  current = $state<Palette>(load());

  /** The control updates at once; the page follows under Folio's veil, like a theme change. */
  set(next: Palette) {
    if (next === this.current) return;
    this.current = next;
    themeShift(() => apply(next));
  }
}

function apply(next: Palette) {
  const root = document.documentElement;
  if (next === 'mono') root.dataset.palette = 'mono';
  else delete root.dataset.palette;
  try {
    if (next === 'mono') localStorage.setItem(KEY, 'mono');
    else localStorage.removeItem(KEY);
  } catch {}
}

export const palette = new PaletteSetting();
