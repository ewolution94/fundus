<!--
  F-113 Upscale a photo: Real-ESRGAN general x4v3 (shared/models.mjs) in ONNX Runtime's worker, tile
  by tile (upscale.ts: 128 px in, 512 px out, overlapping and blended, so no seams). 4× is the
  model's own; 2× is that halved. A photo with transparency keeps it: its alpha is scaled on the
  canvas beside the model's colours. Photos up to 1024 px on the long side (4096 px out, Safari's
  largest canvas); a bigger one waits until the user says to work on a copy at 1024 px. Several
  photos go one after the other, with progress per tile and a Cancel. Saved in the shared Photo
  format and quality, the place kept or dropped as that setting says.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import DropWell from '../../components/kit/DropWell.svelte';
  import FileRow from '../../components/kit/FileRow.svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import SharedNote from '../../components/kit/SharedNote.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import NextTools from '../../components/kit/NextTools.svelte';
  import Enlarge from '../../components/kit/Enlarge.svelte';
  import { show, type Piece } from '../../lib/lightbox.svelte.ts';
  import Download from '../../components/kit/Download.svelte';
  import { words, t } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { openSettings } from '../../components/settings/sections.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { files as filesOf, type Item } from '../../lib/inbox.svelte.ts';
  import { perFile } from '../../lib/jobs.svelte.ts';
  import { decode, draw, encode, canEncode, preview, isPhoto, extOf, fit, makeCanvas, targetType } from '../../lib/images.ts';
  import { formatBytes, kindOf, outName, type Kind } from '../../lib/files.ts';
  import { formatNumber } from '../../lib/numbers.ts';
  import { openModel, type Model } from '../../lib/onnx.ts';
  import type { Output } from '../../lib/save.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import { upscale, half, hasAlpha, bleed, fitCap, tileCount, suffix, Stopped, TILE, SCALE, CAP, type Factor } from './upscale.ts';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const MODEL = '/models/realesrgan-x4v3-83adcbbe.onnx';

  const w = words({
    en: {
      photos: 'Your photos',
      drop: 'Drop small photos here, or choose them',
      dropHint: 'Up to 1024 px on the long side. JPG, HEIC, PNG, WebP.',
      add: 'Add photos',
      factor: 'Bigger by',
      factorHint: '2× is the 4× result halved: just as sharp, a quarter of the pixels.',
      result: 'Result',
      saves: 'Saves',
      quality: 'quality {q}',
      without: 'without place, camera, time',
      with: 'with place, camera, time',
      change: 'Change',
      detail: 'A detail at full size',
      before: 'Before',
      after: 'After',
      took: '{tiles} tiles · {s} s on {threads} threads',
      tookOne: '{tiles} tiles · {s} s on 1 thread',
      tile: 'Tile {done} of {total} · {name}',
      starting: 'Starting the model…',
      reading: 'Reading the photo…',
      waiting: 'Waiting',
      working: 'Upscaling…',
      cancel: 'Cancel',
      cancelled: 'Stopped. What’s done is kept.',
      goOn: 'Go on',
      big: '{name} is {size}: the model takes up to 1024 px on the long side.',
      bigMany: '{n} photos are over 1024 px on the long side, which is what the model takes.',
      useCopy: 'Upscale a copy at 1024 px',
      onCopy: 'Bigger photos are upscaled from a copy at 1024 px.',
      tooBig: 'Over 1024 px: waiting for your go',
      notPhoto: '{name} isn’t a photo this browser can open.',
      failed: 'Couldn’t upscale {name}.',
      showName: 'Show {name}',
      transparent: 'Keeps its transparency.',
    },
    de: {
      photos: 'Deine Fotos',
      drop: 'Kleine Fotos hier ablegen oder auswählen',
      dropHint: 'Bis 1024 px an der langen Seite. JPG, HEIC, PNG, WebP.',
      add: 'Fotos dazu',
      factor: 'Größer um',
      factorHint: '2× ist das 4×-Ergebnis halbiert: genauso scharf, ein Viertel der Pixel.',
      result: 'Ergebnis',
      saves: 'Speichert',
      quality: 'Qualität {q}',
      without: 'ohne Ort, Kamera, Zeit',
      with: 'mit Ort, Kamera, Zeit',
      change: 'Ändern',
      detail: 'Ein Ausschnitt in voller Größe',
      before: 'Vorher',
      after: 'Nachher',
      took: '{tiles} Kacheln · {s} s auf {threads} Threads',
      tookOne: '{tiles} Kacheln · {s} s auf 1 Thread',
      tile: 'Kachel {done} von {total} · {name}',
      starting: 'Das Modell startet…',
      reading: 'Das Foto wird gelesen…',
      waiting: 'Wartet',
      working: 'Wird vergrößert…',
      cancel: 'Abbrechen',
      cancelled: 'Abgebrochen. Was fertig ist, bleibt.',
      goOn: 'Weiter',
      big: '{name} hat {size}: Das Modell nimmt bis 1024 px an der langen Seite.',
      bigMany: '{n} Fotos haben über 1024 px an der langen Seite, so viel nimmt das Modell.',
      useCopy: 'Eine Kopie mit 1024 px vergrößern',
      onCopy: 'Größere Fotos werden aus einer Kopie mit 1024 px vergrößert.',
      tooBig: 'Über 1024 px: wartet auf dein Okay',
      notPhoto: '{name} ist kein Foto, das dieser Browser öffnen kann.',
      failed: '{name} ließ sich nicht vergrößern.',
      showName: '{name} zeigen',
      transparent: 'Behält seine Transparenz.',
    },
  });

  const o = remember('upscale', { factor: 4 as Factor });

  interface Entry {
    file: File;
    kind: Kind;
    thumb: string;
    width: number;
    height: number;
    /** Over the cap: worked on only from a copy, once the user says so. */
    over: boolean;
  }

  /** How a photo went through the model. */
  interface Run {
    alpha: boolean;
    ms: number;
    tiles: number;
    threads: number;
  }

  /** The model's 4× result for a photo, kept so 2× and another format need no second run. */
  interface Raw extends Run {
    rgba: Uint8ClampedArray;
    width: number;
    height: number;
  }

  interface Done {
    output: Output;
    width: number;
    height: number;
    run: Run;
  }

  let entries = $state<Entry[]>([]);
  let adding = $state(0);
  let errors = $state<string[]>([]);
  /** The model's files are on the device. */
  let ready = $state(false);
  /** Bigger photos are worked on from a copy at the cap. */
  let copies = $state(false);
  /** Cancel was tapped: nothing goes on until Go on. */
  let halted = $state(false);
  let progress = $state<{ file: File; done: number; total: number } | null>(null);
  let starting = $state(false);
  let shownFile = $state<File | null>(null);
  let view = $state<'before' | 'after'>('after');
  let webpOk = $state(true);
  void canEncode('image/webp').then((ok) => (webpOk = ok));

  const mark = $derived(shared.decimal);

  async function add(list: File[]) {
    errors = [];
    adding++;
    const fresh: Entry[] = [];
    for (const file of list) {
      try {
        if (!(await isPhoto(file))) throw new Error();
        const kind = await kindOf(file);
        const d = await decode(file);
        const t = fit(d.width, d.height, 240, 240);
        const thumb = preview((await encode(draw(d.bitmap, t.width, t.height, 'image/png'), 'image/png', 100, null, true)).blob).url;
        d.bitmap.close();
        fresh.push({ file, kind, thumb, width: d.width, height: d.height, over: fitCap(d.width, d.height).over });
      } catch {
        errors = [...errors, w('notPhoto', { name: file.name })];
      }
    }
    entries = [...entries, ...fresh];
    // New photos start the work again, as a new file does in every tool that stops.
    if (fresh.length) goOn();
    adding--;
  }

  function remove(i: number) {
    const e = entries[i];
    URL.revokeObjectURL(e.thumb);
    forgetRaw(e.file);
    forgetSource(e.file);
    jobs.forget(e.file);
    entries = entries.filter((_, k) => k !== i);
    if (shownFile === e.file) shownFile = null;
  }

  // The model, opened once; the 4× results, kept within a budget (the newest stay).
  let model: Promise<Model> | null = null;
  const getModel = () => (model ??= openModel(MODEL).catch((e) => ((model = null), Promise.reject(e))));
  const raws = new Map<File, Raw>();
  const running = new Map<File, Promise<Raw>>();
  const BUDGET = 320e6;
  let stopAll = false;

  function keepRaw(file: File, r: Raw) {
    raws.set(file, r);
    let total = 0;
    for (const x of raws.values()) total += x.rgba.byteLength;
    for (const [f, x] of raws) {
      if (total <= BUDGET || raws.size <= 1) break;
      if (f === file) continue;
      total -= x.rgba.byteLength;
      forgetRaw(f);
    }
  }

  function forgetRaw(file: File) {
    raws.delete(file);
  }

  /** The photo as the model saw it, for Before: kept as long as the photo is in the list. */
  let sources = $state<Map<File, string>>(new Map());
  function forgetSource(file: File) {
    const url = sources.get(file);
    if (!url) return;
    URL.revokeObjectURL(url);
    const next = new Map(sources);
    next.delete(file);
    sources = next;
  }

  /** The photo through the model at 4×, once (a second ask waits for the first). */
  function rawOf(file: File): Promise<Raw> {
    const kept = raws.get(file);
    if (kept) return Promise.resolve(kept);
    let p = running.get(file);
    if (!p) {
      p = makeRaw(file).finally(() => running.delete(file));
      running.set(file, p);
    }
    return p;
  }

  async function makeRaw(file: File): Promise<Raw> {
    const d = await decode(file);
    const size = fitCap(d.width, d.height);
    const canvas = draw(d.bitmap, size.width, size.height, 'image/png');
    d.bitmap.close();
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
    const pixels = ctx.getImageData(0, 0, size.width, size.height).data;
    if (!sources.has(file)) sources = new Map(sources).set(file, preview((await encode(canvas, 'image/png', 100, null, true)).blob).url);
    const alpha = hasAlpha(pixels);
    const total = tileCount(size.width, size.height);
    starting = !model;
    const m = await getModel().finally(() => (starting = false));
    const [input] = m.inputs;
    const [output] = m.outputs;
    progress = { file, done: 0, total };
    const t0 = performance.now();
    const gone = () => stopAll || !untrack(() => entries).some((e) => e.file === file);
    try {
      const rgba = await upscale(
        alpha ? bleed(pixels, size.width, size.height) : pixels,
        size.width,
        size.height,
        async (data) => (await m.run({ [input]: { type: 'float32', data, dims: [1, 3, TILE, TILE] } }))[output].data,
        { onTile: (done) => (progress = { file, done, total }), stopped: gone },
      );
      const ms = performance.now() - t0;
      const W = size.width * SCALE;
      const H = size.height * SCALE;
      if (alpha) scaleAlpha(pixels, size.width, size.height, rgba, W, H);
      const r: Raw = { rgba, width: W, height: H, alpha, ms, tiles: total, threads: m.threads };
      keepRaw(file, r);
      return r;
    } finally {
      if (progress?.file === file) progress = null;
    }
  }

  /** The photo's alpha scaled 4× on the canvas (smoothly), into the model's colours. */
  function scaleAlpha(src: Uint8ClampedArray, w0: number, h0: number, into: Uint8ClampedArray, W: number, H: number) {
    const a = new Uint8ClampedArray(w0 * h0 * 4);
    for (let i = 0; i < w0 * h0; i++) {
      a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = 255;
      a[i * 4 + 3] = src[i * 4 + 3];
    }
    const small = makeCanvas(w0, h0);
    (small.getContext('2d') as CanvasRenderingContext2D).putImageData(new ImageData(a, w0, h0), 0, 0);
    const big = makeCanvas(W, H);
    const g = big.getContext('2d') as CanvasRenderingContext2D;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(small as CanvasImageSource, 0, 0, W, H);
    const scaled = g.getImageData(0, 0, W, H).data;
    for (let i = 3; i < into.length; i += 4) into[i] = scaled[i];
  }

  const typeFor = (kind: Kind) => {
    const t = targetType(kind, shared.photoFormat);
    return t === 'image/webp' && !webpOk ? 'image/jpeg' : t;
  };

  // What's worked on: everything the model may take, once the files are here and nobody stopped it.
  const workable = $derived(ready && !halted ? entries.filter((e) => !e.over || copies).map((e) => e.file) : []);
  const key = () => `${o.factor}|${shared.photoFormat}|${webpOk}|${shared.quality}|${shared.stripLocation}|${shared.names}|${copies}`;

  const jobs = perFile<Done>(
    () => workable,
    key,
    async (file, stale) => {
      const entry = untrack(() => entries).find((e) => e.file === file)!;
      const factor = o.factor;
      const type = typeFor(entry.kind);
      const quality = shared.quality;
      const stripIt = shared.stripLocation;
      const names = shared.names;
      const raw = await rawOf(file);
      if (stale()) throw new Error('stale');
      let px = raw.rgba;
      let width = raw.width;
      let height = raw.height;
      if (factor === 2) {
        px = half(px, width, height);
        width /= 2;
        height /= 2;
      }
      const flat = makeCanvas(width, height);
      (flat.getContext('2d') as CanvasRenderingContext2D).putImageData(new ImageData(px as ImageDataArray, width, height), 0, 0);
      let canvas = flat;
      if (type === 'image/jpeg' && raw.alpha) {
        canvas = makeCanvas(width, height);
        const g = canvas.getContext('2d') as CanvasRenderingContext2D;
        g.fillStyle = '#fff';
        g.fillRect(0, 0, width, height);
        g.drawImage(flat as CanvasImageSource, 0, 0);
      }
      const out = await encode(canvas, type, quality, file, stripIt);
      const run: Run = { alpha: raw.alpha, ms: raw.ms, tiles: raw.tiles, threads: raw.threads };
      return { output: { blob: out.blob, name: outName(file.name, suffix(factor), extOf(out.type), names) }, width, height, run };
    },
  );

  function cancel() {
    stopAll = true;
    halted = true;
  }

  function goOn() {
    stopAll = false;
    halted = false;
  }

  const outputs = $derived(adding || halted ? null : (jobs.values?.map((d) => d.output) ?? null));
  const nextItems = $derived(outputs?.length ? outputs.map((x) => ({ file: new File([x.blob], x.name, { type: x.blob.type }) })) : null);

  const shown = $derived(entries.find((e) => e.file === shownFile) ?? entries.find((e) => jobs.get(e.file)?.value) ?? entries[0]);
  const shownDone = $derived(shown ? jobs.get(shown.file)?.value : undefined);
  const shownFailed = $derived.by(() => {
    const error = shown ? jobs.get(shown.file)?.error : undefined;
    return !!error && !(error instanceof Stopped);
  });
  let resultUrl = $state<string | null>(null);
  $effect(() => {
    const blob = shownDone?.output.blob;
    if (!blob) {
      resultUrl = null;
      return;
    }
    const p = preview(blob);
    resultUrl = p.url;
    return p.revoke;
  });

  /** For the lightbox: each photo as the model saw it and as it came out, so a step compares them;
   *  it opens on the one shown, Before or After as the plate shows it. */
  function pieces(): { pieces: Piece[]; index: number } {
    const list: Piece[] = [];
    let index = 0;
    for (const e of entries) {
      const before = sources.get(e.file);
      const after = jobs.get(e.file)?.value?.output.blob;
      if (e === shown) index = list.length + (before && after && view === 'after' ? 1 : 0);
      if (before) list.push({ source: before, label: `${w('before')} · ${e.file.name}` });
      if (after) list.push({ source: after, label: `${w('after')} · ${e.file.name}` });
    }
    return { pieces: list, index };
  }
  const enlargeable = $derived(entries.some((e) => sources.get(e.file)));

  const bigOnes = $derived(entries.filter((e) => e.over));
  const typeName = (t: string) => (t === 'image/png' ? 'PNG' : t === 'image/webp' ? 'WebP' : 'JPG');
  const savesLine = $derived.by(() => {
    const t = shown ? typeFor(shown.kind) : typeFor('jpeg');
    const parts = [typeName(t)];
    if (t !== 'image/png') parts.push(w('quality', { q: shared.quality }));
    parts.push(shared.stripLocation ? w('without') : w('with'));
    return parts.join(' · ');
  });
  const seconds = (ms: number) => formatNumber(ms / 1000, mark, { max: 1, min: 1 });
  const tookLine = (r: Run) => (r.threads === 1 ? w('tookOne', { tiles: r.tiles, s: seconds(r.ms) }) : w('took', { tiles: r.tiles, s: seconds(r.ms), threads: r.threads }));

  function meta(e: Entry): string {
    const size = `${e.width} × ${e.height}`;
    if (e.over && !copies) return `${size} · ${w('tooBig')}`;
    const done = jobs.get(e.file);
    if (done?.value) return `${size} → ${done.value.width} × ${done.value.height} · ${formatBytes(done.value.output.blob.size, mark)}`;
    if (done?.error && !(done.error instanceof Stopped)) return `${size} · ${w('failed', { name: e.file.name })}`;
    if (progress?.file === e.file) return `${size} · ${w('working')}`;
    return `${size} · ${halted ? w('cancelled') : w('waiting')}`;
  }

  // The inbox goes in last (learnings: never above a `let` the work uses).
  const given = untrack(() => filesOf(items));
  if (given.length) void add(given);
</script>

<Download tool="upscale" what={{ en: 'Your photos', de: 'Deine Fotos' }} onready={() => (ready = true)}>
  {#snippet children()}
    <div class="cols">
      <div class="stack">
        {#if entries.length}
          {#if shown}
            <figure class="plate">
              <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
              <div class="frame detail" class:zoom={enlargeable} onclick={() => enlargeable && show(pieces().pieces, pieces().index)}>
                {#if view === 'after' && resultUrl && shownDone}
                  <img class="at" src={resultUrl} alt={w('detail')} style:width="{shownDone.width}px" style:height="{shownDone.height}px" />
                {:else if view === 'before' && shownDone && sources.get(shown.file)}
                  <img class="at soft" src={sources.get(shown.file)} alt={w('detail')} style:width="{shownDone.width}px" style:height="{shownDone.height}px" />
                {:else}
                  <img class="whole" src={shown.thumb} alt={shown.file.name} />
                {/if}
                {#if enlargeable}<Enlarge of={pieces} />{/if}
              </div>
              <figcaption>
                {#if shownDone}<code>{shown.width} × {shown.height} → {shownDone.width} × {shownDone.height}</code>{:else}<code>{shown.width} × {shown.height}</code>{/if}
                <span>{w('detail')}</span>
                <span class="name">{shown.file.name}</span>
              </figcaption>
            </figure>
            {#if shownDone}
              <Seg
                label={w('detail')}
                value={view}
                options={[
                  { value: 'before', label: w('before') },
                  { value: 'after', label: w('after') },
                ] as { value: 'before' | 'after'; label: string }[]}
                onchange={(v) => (view = v)}
              />
            {/if}
          {/if}
          {#each entries as e, i (e.file)}
            <FileRow
              name={e.file.name}
              thumb={e.thumb}
              meta={meta(e)}
              onremove={() => remove(i)}
              onpick={entries.length > 1 ? () => (shownFile = e.file) : undefined}
              chosen={entries.length > 1 && e === shown}
              pickLabel={w('showName', { name: e.file.name })}
            />
          {/each}
          <DropWell accept="image/*,.heic,.heif" multiple compact title={w('add')} onfiles={add} />
        {:else}
          <DropWell accept="image/*,.heic,.heif" multiple title={w('drop')} hint={w('dropHint')} onfiles={add} />
        {/if}
        {#if adding}<p class="note" aria-live="polite">{w('reading')}</p>{/if}
        {#each errors as err (err)}<p class="note bad" role="alert">{err}</p>{/each}
      </div>

      <div class="stack">
        <dl class="spec">
          <div>
            <dt>{w('factor')}</dt>
            <dd>
              <Seg
                large
                label={w('factor')}
                value={o.factor}
                options={[
                  { value: 2, label: '2×' },
                  { value: 4, label: '4×' },
                ] as { value: Factor; label: string }[]}
                onchange={(v) => {
                  o.factor = v;
                  goOn();
                }}
              />
              <span class="note">{w('factorHint')}</span>
            </dd>
          </div>
          {#if bigOnes.length}
            <div>
              <dt>{CAP} px</dt>
              <dd>
                {#if copies}
                  <span class="note">{w('onCopy')}</span>
                {:else}
                  <span class="note">{bigOnes.length === 1 ? w('big', { name: bigOnes[0].file.name, size: `${bigOnes[0].width} × ${bigOnes[0].height}` }) : w('bigMany', { n: bigOnes.length })}</span>
                  <button type="button" class="btn small" onclick={() => (copies = true)}>{w('useCopy')}</button>
                {/if}
              </dd>
            </div>
          {/if}
          {#if shown && !(shown.over && !copies)}
            <div>
              <dt>{w('result')}</dt>
              <dd aria-live="polite">
                {#if shownDone}
                  <div class="big"><b>{shownDone.width} × {shownDone.height}</b><s>{shown.width} × {shown.height}</s></div>
                  <span class="note m took">{tookLine(shownDone.run)}{shownDone.run.alpha ? ` · ${w('transparent')}` : ''}</span>
                {:else if shownFailed}
                  <span class="note bad" role="alert">{w('failed', { name: shown.file.name })} {entries.length > 1 ? t('tool.removeToSave') : ''}</span>
                {:else if progress}
                  {@const p = progress}
                  <progress max={p.total} value={p.done}></progress>
                  <span class="note m">{w('tile', { done: p.done, total: p.total, name: p.file.name })}</span>
                {:else if starting}
                  <span class="note">{w('starting')}</span>
                {:else if halted}
                  <span class="note">{w('cancelled')}</span>
                {:else}
                  <span class="note">{w('working')}</span>
                {/if}
                {#if halted}
                  <button type="button" class="btn small" onclick={goOn}>{w('goOn')}</button>
                {:else if progress || starting}
                  <button type="button" class="btn small" onclick={cancel}>{w('cancel')}</button>
                {/if}
              </dd>
            </div>
          {/if}
          <div>
            <dt>{w('saves')}</dt>
            <dd>
              <span class="note">{savesLine} <button type="button" class="link change" onclick={() => openSettings('photos')}>{w('change')}</button></span>
              <SharedNote chip="photo" />
            </dd>
          </div>
        </dl>

        {#if entries.length}
          <SaveButton {outputs} busy={jobs.busy || adding > 0} zipName="photos-bigger" tool={tool.id} />
          <NextTools items={nextItems} from={tool.id} prefer={['shrink', 'cutout', 'topdf']} />
        {/if}
      </div>
    </div>
  {/snippet}
</Download>

<style>
  /* A detail at the result's full size: its middle, as big as the frame lets it be. */
  .detail {
    height: min(52vh, 420px);
  }

  .detail .at {
    position: absolute;
    left: 50%;
    top: 50%;
    max-width: none;
    max-height: none;
    translate: -50% -50%;
  }

  .zoom {
    cursor: zoom-in;
  }

  .detail .soft {
    image-rendering: auto;
  }

  .detail .whole {
    max-height: 100%;
  }

  .name {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  progress {
    width: 100%;
    height: 8px;
    accent-color: var(--ink);
  }

  .took {
    font-size: 12px;
  }

</style>
