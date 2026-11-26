<!--
  Short-term loudness over time on a canvas: ink on the page's sunk ground, LUFS from 0 down to −40
  (anything quieter rests on the floor), a line every 10 LU, the target under the highlighter and the
  integrated loudness dashed. Its colours come from the page, so it follows light and dark.
-->
<script lang="ts">
  import { words } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { clock, level, tickStep } from './loudness.ts';

  interface Props {
    /** Short-term LUFS every 100 ms. */
    curve: Float32Array;
    seconds: number;
    target: number | null;
    integrated: number;
  }

  let { curve, seconds, target, integrated }: Props = $props();

  const w = words({
    en: {
      label: 'Short-term loudness over {length}: from {low} to {high} LUFS, integrated {i} LUFS.',
      target: 'TARGET',
      integrated: 'INTEGRATED',
    },
    de: {
      label: 'Kurzzeit-Lautheit über {length}: von {low} bis {high} LUFS, integriert {i} LUFS.',
      target: 'ZIEL',
      integrated: 'INTEGRIERT',
    },
  });

  const TOP = 0;
  const FLOOR = -40;
  const MONO = "'Martian Mono Variable', ui-monospace, Menlo, monospace";

  let box: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let probes: HTMLSpanElement;
  let width = $state(0);
  let height = $state(0);
  let themeTick = $state(0);

  $effect(() => {
    const size = new ResizeObserver(([entry]) => {
      width = entry.contentRect.width;
      height = entry.contentRect.height;
    });
    size.observe(box);
    const bump = () => themeTick++;
    const attrs = new MutationObserver(bump);
    attrs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const scheme = matchMedia('(prefers-color-scheme: dark)');
    scheme.addEventListener('change', bump);
    return () => {
      size.disconnect();
      attrs.disconnect();
      scheme.removeEventListener('change', bump);
    };
  });

  const mark = $derived(shared.decimal);

  /** The loudest and quietest short-term reading above the floor, for the words. */
  const span = $derived.by(() => {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 29; i < curve.length; i++) {
      const v = curve[i];
      if (!Number.isFinite(v) || v < -70) continue;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    return { lo, hi };
  });

  $effect(() => {
    void themeTick;
    draw(width, height, curve, seconds, target, integrated);
  });

  function draw(cw: number, ch: number, values: Float32Array, length: number, goal: number | null, i: number) {
    if (!cw || !ch || !canvas) return;
    const dpr = Math.min(3, devicePixelRatio || 1);
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const color = (name: string) => getComputedStyle(probes.querySelector<HTMLElement>(`[data-c="${name}"]`)!).color;
    const ink = color('ink');
    const ink2 = color('ink2');
    const rule = color('rule');
    const hl = color('mark');
    const hlInk = color('markInk');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    const left = 34;
    const right = 8;
    const top = 10;
    const bottom = 20;
    const pw = Math.max(10, cw - left - right);
    const ph = Math.max(10, ch - top - bottom);
    const yOf = (v: number) => top + ((TOP - Math.max(FLOOR, Math.min(TOP, Number.isFinite(v) ? v : FLOOR))) / (TOP - FLOOR)) * ph;
    const xOf = (t: number) => left + (Math.min(length, Math.max(0, t)) / Math.max(0.1, length)) * pw;
    ctx.font = `10px ${MONO}`;
    ctx.textBaseline = 'middle';

    // The scale: a line every 10 LU, labelled.
    ctx.lineWidth = 1;
    for (let v = TOP; v >= FLOOR; v -= 10) {
      const y = Math.round(yOf(v)) + 0.5;
      ctx.strokeStyle = rule;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(left + pw, y);
      ctx.stroke();
      ctx.fillStyle = ink2;
      ctx.textAlign = 'right';
      ctx.fillText(v === 0 ? '0' : `−${-v}`, left - 6, y);
    }
    // The time: a label every so often along the bottom.
    const step = tickStep(length, cw < 420 ? 3 : 5);
    ctx.textBaseline = 'alphabetic';
    for (let t = 0; t <= length + 1e-6; t += step) {
      const x = xOf(t);
      ctx.fillStyle = ink2;
      ctx.textAlign = t === 0 ? 'left' : x > left + pw - 20 ? 'right' : 'center';
      ctx.fillText(clock(t), x, ch - 5);
    }

    // The integrated loudness, dashed.
    if (Number.isFinite(i) && i > FLOOR) {
      const y = Math.round(yOf(i)) + 0.5;
      ctx.strokeStyle = ink2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(left + pw, y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // The curve: per column of pixels, the mean of the readings that fall in it.
    const n = values.length;
    const cols = Math.max(1, Math.floor(pw));
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    let started = false;
    for (let c = 0; c < cols; c++) {
      const a = Math.floor((c * n) / cols);
      const b = Math.max(a + 1, Math.floor(((c + 1) * n) / cols));
      let sum = 0;
      let count = 0;
      for (let k = a; k < b && k < n; k++) {
        const v = values[k];
        sum += Number.isFinite(v) ? Math.max(FLOOR, v) : FLOOR;
        count++;
      }
      if (!count) continue;
      const x = left + c + 0.5;
      const y = yOf(sum / count);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // The target, under the highlighter.
    if (goal !== null && Number.isFinite(goal)) {
      const y = yOf(goal);
      ctx.fillStyle = hl;
      ctx.fillRect(left, y - 1.5, pw, 3);
      const text = `${level(goal, mark)} ${w('target')}`;
      ctx.font = `600 10px ${MONO}`;
      const tw = ctx.measureText(text).width + 8;
      const ty = y - 9 < top ? y + 2 : y - 15;
      ctx.fillRect(left + pw - tw, ty, tw, 13);
      ctx.fillStyle = hlInk;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, left + pw - 4, ty + 7);
    }
    if (Number.isFinite(i) && i > FLOOR && (goal === null || Math.abs(yOf(i) - yOf(goal)) > 16)) {
      const y = yOf(i);
      const text = `${level(i, mark)} ${w('integrated')}`;
      ctx.font = `10px ${MONO}`;
      ctx.fillStyle = ink2;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, left + pw - 4, y - 8 < top ? y + 8 : y - 8);
    }
  }

  const label = $derived(
    w('label', {
      length: clock(seconds),
      low: Number.isFinite(span.lo) ? level(span.lo, mark) : '–',
      high: Number.isFinite(span.hi) ? level(span.hi, mark) : '–',
      i: level(integrated, mark),
    }),
  );
</script>

<div class="chart" bind:this={box} role="img" aria-label={label}>
  <canvas bind:this={canvas} aria-hidden="true"></canvas>
  <span class="probes" bind:this={probes} aria-hidden="true">
    <span data-c="ink" style="color: var(--ink)"></span>
    <span data-c="ink2" style="color: var(--ink-2)"></span>
    <span data-c="rule" style="color: var(--rule)"></span>
    <span data-c="mark" style="color: var(--mark)"></span>
    <span data-c="markInk" style="color: var(--mark-ink)"></span>
  </span>
</div>

<style>
  .chart {
    position: relative;
    height: 150px;
    border: 1px solid var(--ink);
    background: var(--sunk);
    min-width: 0;
  }

  @media (min-width: 760px) {
    .chart {
      height: 200px;
    }
  }

  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }

  .probes {
    display: none;
  }
</style>
