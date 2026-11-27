<!--
  The cut-out with a brush over it: the photo, its mask as alpha, over a checkerboard (or the chosen
  colour). Painting (mouse, pen or finger; pointer events, the pointer captured) draws on the mask
  at the size shown, at once; the finished stroke goes to the tool in the photo's own pixels, which
  makes the result at full size. While Keep is chosen, what the mask removed shows faintly, so there
  is something to paint back.
-->
<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { fit } from '../../lib/images.ts';
  import { words } from '../../lib/i18n.svelte.ts';
  import { brushRadius, type BrushMode, type Stroke } from './cutout.ts';
  import { maskAt, cut, paint, release, type AnyCanvas } from './render.ts';

  interface Props {
    /** The photo at its working size. */
    photo: ImageBitmap;
    width: number;
    height: number;
    /** The model's mask (1024 × 1024, in a canvas's alpha). */
    base: AnyCanvas;
    strokes: Stroke[];
    mode: BrushMode;
    /** The brush's diameter on screen, in CSS px. */
    size: number;
    /** A colour behind the cut-out, or null for the checkerboard. */
    ground: string | null;
    label: string;
    onstroke: (s: Stroke) => void;
    /** Beside the hint under it: the tool's Enlarge. */
    aside?: Snippet;
  }

  let { photo, width, height, base, strokes, mode, size, ground, label, onstroke, aside }: Props = $props();

  const w = words({
    en: { hint: 'Paint with the brush to fix the edge. Ctrl or ⌘ Z takes a stroke back.' },
    de: { hint: 'Mal mit dem Pinsel, um die Kante zu korrigieren. Strg oder ⌘ Z nimmt einen Strich zurück.' },
  });

  let stage: HTMLDivElement;
  let view: HTMLCanvasElement;
  /** The display size: the photo fitted into 1400 px, sharp enough on a phone's screen. */
  const shown = $derived(fit(width, height, 1400, 1400));
  const k = $derived(shown.width / width);

  // The photo and the mask at the display size, kept between paints.
  let photoD: HTMLCanvasElement | null = null;
  let maskD: HTMLCanvasElement | null = null;
  let cutD: HTMLCanvasElement | null = null;
  const canvas = (w0: number, h0: number) => Object.assign(document.createElement('canvas'), { width: w0, height: h0 });
  /** Counts the canvases made, so the mask is drawn into new ones. */
  let made = $state(0);

  $effect(() => {
    const { width: dw, height: dh } = shown;
    const p = photo;
    photoD = canvas(dw, dh);
    const g = photoD.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(p, 0, 0, dw, dh);
    maskD = canvas(dw, dh);
    cutD = canvas(dw, dh);
    view.width = dw;
    view.height = dh;
    untrack(() => made++);
    return () => release(photoD, maskD, cutD);
  });

  // The mask again whenever its strokes or the model's mask change (an undo, another photo).
  $effect(() => {
    const list = strokes;
    const b = base;
    const kk = k;
    void made;
    void ground;
    void mode;
    if (!maskD) return;
    maskAt(b, list, maskD.width, maskD.height, kk, maskD);
    compose();
  });

  let frame = 0;
  function compose() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!photoD || !maskD || !cutD || !view) return;
      const g = view.getContext('2d')!;
      g.clearRect(0, 0, view.width, view.height);
      if (mode === 'keep') {
        g.globalAlpha = 0.28;
        g.drawImage(photoD, 0, 0);
        g.globalAlpha = 1;
      }
      cut(photoD, maskD, view.width, view.height, cutD);
      g.drawImage(cutD, 0, 0);
    });
  }

  // Painting.
  let stroke: (Stroke & { pointer: number }) | null = null;
  let cursor = $state<{ x: number; y: number } | null>(null);

  const at = (e: PointerEvent) => {
    const rect = stage.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * width, y: ((e.clientY - rect.top) / rect.height) * height, rect };
  };

  function down(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (stroke) return;
    e.preventDefault();
    try {
      stage.setPointerCapture(e.pointerId);
    } catch {
      // A pointer the browser no longer knows (a touch already lifted): paint without capture.
    }
    const p = at(e);
    stroke = { mode, r: brushRadius(size, width, p.rect.width), points: [p.x, p.y], pointer: e.pointerId };
    if (maskD) paint(maskD.getContext('2d')!, stroke, k);
    compose();
    move(e);
  }

  function move(e: PointerEvent) {
    const rect = stage.getBoundingClientRect();
    cursor = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    if (!stroke || e.pointerId !== stroke.pointer) return;
    const from = stroke.points.length;
    for (const ev of e.getCoalescedEvents?.() ?? [e]) {
      const p = at(ev);
      stroke.points.push(p.x, p.y);
    }
    if (maskD) paint(maskD.getContext('2d')!, stroke, k, from);
    compose();
  }

  function up(e: PointerEvent) {
    if (!stroke || e.pointerId !== stroke.pointer) return;
    const { pointer, ...done } = stroke;
    void pointer;
    stroke = null;
    try {
      stage.releasePointerCapture(e.pointerId);
    } catch {
      // The pointer is gone already (a cancelled touch).
    }
    if (e.pointerType !== 'mouse') cursor = null;
    onstroke(done);
  }
</script>

<div
  class="brush"
  role="img"
  aria-label={label}
  aria-describedby="cutout-hint"
  bind:this={stage}
  style:--ratio={width / height}
  style:--ground={ground}
  class:on-colour={ground !== null}
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}
  onpointerleave={(e) => {
    if (!stroke && e.pointerType === 'mouse') cursor = null;
  }}
>
  <canvas bind:this={view} aria-hidden="true"></canvas>
  {#if cursor}
    <span class="ring" aria-hidden="true" style:left="{cursor.x}px" style:top="{cursor.y}px" style:width="{size}px" style:height="{size}px"></span>
  {/if}
</div>
<div class="hint-row">
  <p id="cutout-hint" class="note">{w('hint')}</p>
  {@render aside?.()}
</div>

<style>
  .hint-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  .hint-row .note {
    min-width: 0;
  }

  .brush {
    position: relative;
    width: min(100%, calc(min(62vh, 620px) * var(--ratio)));
    aspect-ratio: var(--ratio);
    margin-inline: auto;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    cursor: none;
    overflow: hidden;
    background: repeating-conic-gradient(var(--sunk) 0 25%, var(--card) 0 50%) 0 0 / 16px 16px;
  }

  .brush.on-colour {
    background: var(--ground);
  }

  canvas {
    display: block;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }

  /* The brush: a ring the size it paints, light and dark so it shows on anything. */
  .ring {
    position: absolute;
    translate: -50% -50%;
    box-sizing: border-box;
    border: 1px solid var(--card);
    outline: 1.5px solid var(--ink);
    border-radius: 50%;
    pointer-events: none;
  }

  .note {
    margin: 0;
  }
</style>
