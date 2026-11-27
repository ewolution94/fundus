/**
 * A preview seen large (the user's wish, 2026-11-27): Lightbox.svelte shows what `show()` is given
 * over the whole screen, fitted or at its real pixels, with the others of a set a step away. A tool
 * puts the kit's Enlarge button on its preview; anything it draws can go in: a picture's address, a
 * Blob, a canvas, an <img>, an <svg>.
 */

export type Source = string | Blob | HTMLCanvasElement | HTMLImageElement | SVGSVGElement;
/** A piece drawn only when it's shown (a PDF's page at full size): the set opens at once. */
export type Later = () => Promise<Source>;

export interface Shown {
  url: string;
  /** What it is, for the caption and screen readers: a file name, "Page 3", "180 × 180". */
  label: string;
  /** Made here, so let go of when the lightbox closes. */
  owned: boolean;
  /** Still to draw; `url` is empty until it is. */
  later?: Later;
  failed?: boolean;
}

export interface Piece {
  source: Source | Later;
  label?: string;
}

export const lightbox = $state({ items: [] as Shown[], index: 0, open: false });

async function urlOf(source: Source): Promise<{ url: string; owned: boolean }> {
  if (typeof source === 'string') return { url: source, owned: false };
  if (source instanceof Blob) return { url: URL.createObjectURL(source), owned: true };
  if (source instanceof HTMLImageElement) return { url: source.currentSrc || source.src, owned: false };
  if (source instanceof HTMLCanvasElement) {
    const blob = await new Promise<Blob | null>((resolve) => source.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('The canvas gave no picture');
    return { url: URL.createObjectURL(blob), owned: true };
  }
  // An <svg> on the page: as a file of its own, at the size it's drawn if it names none.
  const copy = source.cloneNode(true) as SVGSVGElement;
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  if (!copy.getAttribute('width') || !copy.getAttribute('height')) {
    const box = source.viewBox.baseVal;
    const rect = source.getBoundingClientRect();
    copy.setAttribute('width', String(box?.width || rect.width));
    copy.setAttribute('height', String(box?.height || rect.height));
  }
  const text = new XMLSerializer().serializeToString(copy);
  return { url: URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' })), owned: true };
}

/** Opens the lightbox on `pieces`, at `index`. */
export async function show(pieces: Piece | Piece[], index = 0) {
  const list = Array.isArray(pieces) ? pieces : [pieces];
  const items: Shown[] = [];
  for (const [i, p] of list.entries()) {
    const label = p.label ?? (list.length > 1 ? String(i + 1) : '');
    if (typeof p.source === 'function') {
      items.push({ url: '', owned: false, label, later: p.source });
      continue;
    }
    try {
      const { url, owned } = await urlOf(p.source);
      items.push({ url, owned, label });
    } catch {
      // A piece that can't be shown is left out.
    }
  }
  if (!items.length) return;
  close();
  lightbox.items = items;
  lightbox.index = Math.min(Math.max(0, index), items.length - 1);
  lightbox.open = true;
  void load(lightbox.index);
}

/** Draws a piece that waits to be drawn; a lightbox closed or reopened meanwhile lets go of it. */
async function load(i: number) {
  const item = lightbox.items[i];
  if (!item?.later) return;
  const later = item.later;
  item.later = undefined;
  try {
    const { url, owned } = await urlOf(await later());
    if (lightbox.items[i] !== item) {
      if (owned) URL.revokeObjectURL(url);
      return;
    }
    item.url = url;
    item.owned = owned;
  } catch {
    if (lightbox.items[i] === item) item.failed = true;
  }
}

/** Closes it and lets go of the pictures made for it. */
export function close() {
  for (const item of lightbox.items) if (item.owned) URL.revokeObjectURL(item.url);
  lightbox.items = [];
  lightbox.open = false;
}

/** One on or back in a set; the one after that is drawn ahead, so stepping on feels instant. */
export function step(by: number) {
  const n = lightbox.items.length;
  if (n < 2) return;
  lightbox.index = (lightbox.index + by + n) % n;
  void load(lightbox.index);
  void load((lightbox.index + by + n) % n);
}
