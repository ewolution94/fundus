<!--
  F-112 Text from a photo: Tesseract (tesseract.js 7, its SIMD LSTM core, English and German best_int)
  in its own worker, every file from our /models/ (shared/models.mjs; the Download gate fetched them,
  Tesseract's own cache is off). Each photo is turned as asked, made grey, scaled up when small, and
  light text on a dark ground (dark mode, a title bar) turned dark on light (ocr.ts), then read; the
  picture shows the lines it found, marked. The text is put together from
  Tesseract's words, the unsure ones marked; several photos make one text, each after its name (a tap
  on a row shows that one), and opens large with its lines boxed (the lightbox steps through every
  photo read). Cancel lets the reader go, keeping the photos; Go on starts another. Copy, Save as
  .txt, or go on with the text (into Clean up text first, which then takes out the clutter). The
  languages are kept; photos and text never are.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { RotateCw } from '@lucide/svelte';
  import Tesseract from 'tesseract.js';
  import DropWell from '../../components/kit/DropWell.svelte';
  import FileRow from '../../components/kit/FileRow.svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import CopyButton from '../../components/kit/CopyButton.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import NextTools from '../../components/kit/NextTools.svelte';
  import Download from '../../components/kit/Download.svelte';
  import Enlarge from '../../components/kit/Enlarge.svelte';
  import { words, t } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { files as filesOf, type Item } from '../../lib/inbox.svelte.ts';
  import { perFile } from '../../lib/jobs.svelte.ts';
  import { decode, encode, preview, isPhoto, fit, makeCanvas, toBlob } from '../../lib/images.ts';
  import { formatBytes, outName } from '../../lib/files.ts';
  import { formatNumber } from '../../lib/numbers.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import { langs, prepScale, turn, turnedSize, greyscale, darkGrounds, paragraphsOf, pieces, plain, joined, unsureCount, type Lang, type Turn, type Paragraph, type Piece } from './ocr.ts';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const FILES = {
    workerPath: '/models/tesseract-7.0.0/worker.min.js',
    corePath: '/models/tesseract-7.0.0/tesseract-core-simd-lstm.wasm.js',
    langPath: '/models/tessdata-4.0.0-best-int',
  };

  const w = words({
    en: {
      drop: 'Drop photos or screenshots here, or choose them',
      dropHint: 'A letter, a receipt, a screenshot. JPG, HEIC, PNG, WebP. Several make one text.',
      add: 'Add photos',
      languages: 'Languages',
      german: 'German',
      english: 'English',
      both: 'Both',
      langHint: 'Both reads either, a little slower.',
      picture: 'The lines it found, boxed',
      enlarge: 'Show {name} large',
      text: 'Text',
      copy: 'Copy the text',
      unsure: 'Dotted: not sure, worth a look ({n} of {all} words).',
      allSure: 'Every word read with confidence ({all} words).',
      none: 'No text found. Turn the photo if it lies on its side.',
      turn: 'Turn a quarter',
      showName: 'Show {name}',
      cancel: 'Cancel',
      stopped: 'Stopped.',
      goOn: 'Go on',
      reading: 'Reading the photo…',
      starting: 'Getting the reader ready…',
      recognising: 'Reading the text… {p} %',
      waiting: 'Waiting',
      read: '{n} words',
      readUnsure: '{n} words · {u} unsure',
      notPhoto: '{name} isn’t a photo this browser can open.',
      failed: 'Couldn’t read {name}.',
      scaled: 'Read at {k}× its size: small text reads better bigger.',
    },
    de: {
      drop: 'Fotos oder Screenshots hier ablegen oder auswählen',
      dropHint: 'Ein Brief, ein Kassenbon, ein Screenshot. JPG, HEIC, PNG, WebP. Mehrere ergeben einen Text.',
      add: 'Fotos dazu',
      languages: 'Sprachen',
      german: 'Deutsch',
      english: 'Englisch',
      both: 'Beide',
      langHint: 'Beide liest beides, etwas langsamer.',
      picture: 'Die gefundenen Zeilen, eingerahmt',
      enlarge: '{name} groß zeigen',
      text: 'Text',
      copy: 'Text kopieren',
      unsure: 'Gepunktet: unsicher, lohnt einen Blick ({n} von {all} Wörtern).',
      allSure: 'Jedes Wort sicher gelesen ({all} Wörter).',
      none: 'Kein Text gefunden. Dreh das Foto, wenn es auf der Seite liegt.',
      turn: 'Eine Vierteldrehung',
      showName: '{name} zeigen',
      cancel: 'Abbrechen',
      stopped: 'Abgebrochen.',
      goOn: 'Weiter',
      reading: 'Das Foto wird gelesen…',
      starting: 'Die Texterkennung startet…',
      recognising: 'Liest den Text… {p} %',
      waiting: 'Wartet',
      read: '{n} Wörter',
      readUnsure: '{n} Wörter · {u} unsicher',
      notPhoto: '{name} ist kein Foto, das dieser Browser öffnen kann.',
      failed: '{name} ließ sich nicht lesen.',
      scaled: 'Mit {k}-facher Größe gelesen: kleine Schrift liest sich größer besser.',
    },
  });

  const o = remember('ocr', { lang: 'both' as Lang });

  interface Entry {
    file: File;
    thumb: string;
    width: number;
    height: number;
    turn: Turn;
  }

  interface Read {
    paragraphs: Paragraph[];
    pieces: Piece[];
    /** What Tesseract saw (grey, turned, scaled), for the picture. */
    seen: Blob;
    width: number;
    height: number;
    scale: number;
  }

  let entries = $state<Entry[]>([]);
  let adding = $state(0);
  let errors = $state<string[]>([]);
  let ready = $state(false);
  let shownFile = $state<File | null>(null);
  let status = $state<{ file: File | null; what: 'starting' | 'recognising'; p: number } | null>(null);
  /** Cancel was tapped: nothing more is read until Go on. */
  let stopped = $state(false);

  /** The photo turned a quarter at a time, at a scale, into a canvas. */
  function turned(bitmap: ImageBitmap, width: number, height: number, t: Turn) {
    const size = turnedSize(width, height, t);
    const c = makeCanvas(size.width, size.height);
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.fillStyle = '#fff';
    g.fillRect(0, 0, size.width, size.height);
    g.translate(size.width / 2, size.height / 2);
    g.rotate((t * Math.PI) / 180);
    g.drawImage(bitmap, -width / 2, -height / 2, width, height);
    return c;
  }

  async function thumbOf(file: File, t: Turn) {
    const d = await decode(file);
    const s = fit(d.width, d.height, 240, 240);
    const c = turned(d.bitmap, s.width, s.height, t);
    const url = preview((await encode(c, 'image/png', 100, null, true)).blob).url;
    const size = { width: d.width, height: d.height };
    d.bitmap.close();
    return { url, ...size };
  }

  async function add(list: File[]) {
    errors = [];
    adding++;
    const fresh: Entry[] = [];
    for (const file of list) {
      try {
        if (!(await isPhoto(file))) throw new Error();
        const t = await thumbOf(file, 0);
        fresh.push({ file, thumb: t.url, width: t.width, height: t.height, turn: 0 });
      } catch {
        errors = [...errors, w('notPhoto', { name: file.name })];
      }
    }
    entries = [...entries, ...fresh];
    // New photos start the work again, as a new file does in every tool that stops.
    if (fresh.length) stopped = false;
    adding--;
  }

  function remove(i: number) {
    const e = entries[i];
    URL.revokeObjectURL(e.thumb);
    jobs.forget(e.file);
    entries = entries.filter((_, k) => k !== i);
    if (shownFile === e.file) shownFile = null;
  }

  /** A quarter turn: the photo comes in again as a new file (so its reading starts over). */
  async function turnOne(i: number) {
    const e = entries[i];
    const next = turn(e.turn);
    const file = new File([e.file], e.file.name, { type: e.file.type, lastModified: e.file.lastModified });
    const t = await thumbOf(file, next);
    URL.revokeObjectURL(e.thumb);
    jobs.forget(e.file);
    const shown = shownFile === e.file;
    entries = entries.map((x) => (x.file === e.file ? { ...x, file, thumb: t.url, turn: next } : x));
    if (shown) shownFile = file;
  }

  // The reader: one Tesseract worker, for the languages chosen; another choice starts another.
  type Reader = Awaited<ReturnType<typeof Tesseract.createWorker>>;
  let reader: { lang: Lang; worker: Promise<Reader> } | null = null;
  let reading: File | null = null;

  function readerFor(lang: Lang): Promise<Reader> {
    if (reader?.lang === lang) return reader.worker;
    const old = reader;
    reader = {
      lang,
      worker: Tesseract.createWorker(langs(lang), 1, {
        ...FILES,
        gzip: true,
        workerBlobURL: false,
        cacheMethod: 'none',
        logger: (m) => {
          if (m.status === 'recognizing text' && reading) status = { file: reading, what: 'recognising', p: m.progress };
        },
      }),
    };
    const mine = reader;
    mine.worker.catch(() => {
      if (reader === mine) reader = null;
    });
    old?.worker.then((wk) => wk.terminate()).catch(() => {});
    return mine.worker;
  }

  $effect(() => () => {
    reader?.worker.then((wk) => wk.terminate()).catch(() => {});
    reader = null;
  });

  /** Stops the reading: the reader is let go of (a new one starts on Go on); the photos stay. */
  function cancel() {
    stopped = true;
    status = null;
    reading = null;
    const r = reader;
    reader = null;
    r?.worker.then((wk) => wk.terminate()).catch(() => {});
  }

  const jobs = perFile<Read>(
    () => (ready && !stopped ? entries.map((e) => e.file) : []),
    () => o.lang,
    async (file, stale) => {
      const e = untrack(() => entries).find((x) => x.file === file)!;
      const lang = o.lang;
      const d = await decode(file);
      const scale = prepScale(d.width, d.height);
      const c = turned(d.bitmap, Math.round(d.width * scale), Math.round(d.height * scale), e.turn);
      d.bitmap.close();
      const g = c.getContext('2d') as CanvasRenderingContext2D;
      const img = g.getImageData(0, 0, c.width, c.height);
      greyscale(img.data);
      g.putImageData(img, 0, 0);
      // The picture as shown; Tesseract gets light text on dark grounds turned dark on light.
      const seen = await toBlob(c, 'image/png', 1);
      let input = seen;
      if (darkGrounds(img.data, c.width, c.height)) {
        g.putImageData(img, 0, 0);
        input = await toBlob(c, 'image/png', 1);
      }
      if (stale()) throw new Error('stale');
      status = { file, what: 'starting', p: 0 };
      const worker = await readerFor(lang);
      if (stale()) throw new Error('stale');
      reading = file;
      status = { file, what: 'recognising', p: 0 };
      try {
        const r = await worker.recognize(input, {}, { text: true, blocks: true });
        const paragraphs = paragraphsOf(r.data.blocks as Parameters<typeof paragraphsOf>[0]);
        return { paragraphs, pieces: pieces(paragraphs), seen, width: c.width, height: c.height, scale };
      } finally {
        if (!stale()) {
          reading = null;
          status = null;
        }
      }
    },
  );

  // Nothing being worked on, no busy line left standing (a job let go of doesn't clear its own).
  $effect(() => {
    if (!jobs.busy) status = null;
  });

  const pages = $derived(jobs.values ? entries.map((e, i) => ({ name: e.file.name, pieces: jobs.values![i].pieces })) : null);
  const all = $derived(pages ? joined(pages) : null);
  const text = $derived(all ? plain(all) : '');
  const counts = $derived.by(() => {
    let u = 0;
    let n = 0;
    for (const v of jobs.values ?? []) {
      const c = unsureCount(v.paragraphs);
      u += c.unsure;
      n += c.words;
    }
    return { unsure: u, words: n };
  });
  const outputs = $derived(text.trim() && entries[0] ? [{ blob: new Blob([text], { type: 'text/plain;charset=utf-8' }), name: outName(entries[0].file.name, 'text', 'txt', shared.names) }] : null);
  // Marked as read from a photo: Clean up text then switches Remove clutter on for it.
  const nextItems = $derived(text.trim() ? [{ text, from: 'ocr' }] : null);

  const shown = $derived(entries.find((e) => e.file === shownFile) ?? entries[0]);
  const shownRead = $derived(shown ? jobs.get(shown.file)?.value : undefined);
  let seenUrl = $state<string | null>(null);
  $effect(() => {
    const blob = shownRead?.seen;
    if (!blob) {
      seenUrl = null;
      return;
    }
    const p = preview(blob);
    seenUrl = p.url;
    return p.revoke;
  });

  const mark = $derived(shared.decimal);
  const lines = (r: Read) => r.paragraphs.flatMap((p) => p.lines);
  /** A line's box on the picture, a little off the letters. */
  const boxOf = (l: ReturnType<typeof lines>[number]) => {
    const pad = (l.bbox.y1 - l.bbox.y0) * 0.25;
    return { x: l.bbox.x0 - pad, y: l.bbox.y0 - pad, width: l.bbox.x1 - l.bbox.x0 + 2 * pad, height: l.bbox.y1 - l.bbox.y0 + 2 * pad };
  };

  // Each photo read, with its lines boxed as the preview shows them, for the lightbox: drawn when it's
  // first shown there, then kept with its reading.
  const boxed = new WeakMap<Read, Promise<Blob>>();
  async function drawBoxed(r: Read): Promise<Blob> {
    const bitmap = await createImageBitmap(r.seen);
    const c = makeCanvas(r.width, r.height);
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.drawImage(bitmap, 0, 0);
    bitmap.close();
    // The preview's strokes at the size the lightbox fits the picture to (about 1,000 px).
    const k = Math.max(1, Math.max(r.width, r.height) / 1000);
    for (const l of lines(r)) {
      const b = boxOf(l);
      g.setLineDash([]);
      g.globalAlpha = 0.85;
      g.strokeStyle = '#ffffff';
      g.lineWidth = 3 * k;
      g.strokeRect(b.x, b.y, b.width, b.height);
      g.globalAlpha = 1;
      g.strokeStyle = '#121212';
      g.lineWidth = 1.25 * k;
      g.setLineDash([5 * k, 3 * k]);
      g.strokeRect(b.x, b.y, b.width, b.height);
    }
    return toBlob(c, 'image/jpeg', 0.9);
  }
  const boxedOf = (r: Read) => {
    let p = boxed.get(r);
    if (!p) {
      p = drawBoxed(r);
      boxed.set(r, p);
      p.catch(() => boxed.delete(r));
    }
    return p;
  };

  /** Every photo read, for the lightbox, starting at the one shown. */
  function gallery() {
    const read = entries.flatMap((e) => {
      const r = jobs.get(e.file)?.value;
      return r ? [{ e, r }] : [];
    });
    if (!read.length) return null;
    return { pieces: read.map(({ e, r }) => ({ source: () => boxedOf(r), label: e.file.name })), index: Math.max(0, read.findIndex((x) => x.e === shown)) };
  }

  function meta(e: Entry): string {
    const size = `${e.width} × ${e.height} · ${formatBytes(e.file.size, mark)}`;
    const done = jobs.get(e.file);
    if (done?.value) {
      const c = unsureCount(done.value.paragraphs);
      return `${size} · ${c.unsure ? w('readUnsure', { n: c.words, u: c.unsure }) : w('read', { n: c.words })}`;
    }
    if (done?.error) return `${size} · ${w('failed', { name: e.file.name })}`;
    if (stopped) return `${size} · ${w('stopped')}`;
    if (status?.file === e.file) return `${size} · ${status.what === 'starting' ? w('starting') : w('recognising', { p: Math.round(status.p * 100) })}`;
    return `${size} · ${w('waiting')}`;
  }

  // The inbox goes in last (learnings: never above a `let` the work uses).
  const given = untrack(() => filesOf(items));
  if (given.length) void add(given);
</script>

<Download tool="ocr" what={{ en: 'Your photos', de: 'Deine Fotos' }} onready={() => (ready = true)}>
  {#snippet children()}
    <div class="cols">
      <div class="stack">
        {#if entries.length}
          {#if shown}
            <figure class="plate">
              <div class="frame">
                {#if shownRead && seenUrl}
                  <div class="seen" role="img" aria-label={w('picture')} style:--ratio={shownRead.width / shownRead.height}>
                    <img src={seenUrl} alt="" />
                    <svg viewBox="0 0 {shownRead.width} {shownRead.height}" preserveAspectRatio="none" aria-hidden="true">
                      {#each lines(shownRead) as l, i (i)}
                        {@const r = boxOf(l)}
                        <rect class="halo" {...r} />
                        <rect class="line" {...r} />
                      {/each}
                    </svg>
                  </div>
                  <Enlarge of={gallery} label={w('enlarge', { name: shown.file.name })} />
                {:else}
                  <img class="waiting" src={shown.thumb} alt={shown.file.name} />
                {/if}
              </div>
              <figcaption>
                <code>{shown.width} × {shown.height}</code>
                <span>{w('picture')}</span>
                {#if shownRead && shownRead.scale > 1.01}<span>{w('scaled', { k: formatNumber(shownRead.scale, mark, { max: 1 }) })}</span>{/if}
              </figcaption>
            </figure>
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
            >
              {#snippet actions()}
                <button type="button" class="act" aria-label={`${w('turn')}: ${e.file.name}`} title={w('turn')} onclick={() => turnOne(i)}><RotateCw aria-hidden="true" /></button>
              {/snippet}
            </FileRow>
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
            <dt>{w('languages')}</dt>
            <dd>
              <Seg
                large
                label={w('languages')}
                value={o.lang}
                options={[
                  { value: 'deu', label: w('german') },
                  { value: 'eng', label: w('english') },
                  { value: 'both', label: w('both') },
                ] as { value: Lang; label: string }[]}
                onchange={(v) => {
                  o.lang = v;
                  stopped = false;
                }}
              />
              <span class="note">{w('langHint')}</span>
            </dd>
          </div>
          {#if entries.length}
            <div>
              <dt>{w('text')}</dt>
              <dd aria-live="polite">
                {#if all}
                  {#if counts.words === 0}
                    <span class="note bad">{w('none')}</span>
                  {:else}
                    <div class="big"><b>{counts.words}</b><em class="m">{counts.unsure ? `${counts.unsure} ?` : '✓'}</em></div>
                    <span class="note">{counts.unsure ? w('unsure', { n: counts.unsure, all: counts.words }) : w('allSure', { all: counts.words })}</span>
                  {/if}
                {:else if entries.some((e) => jobs.get(e.file)?.error)}
                  <span class="note bad" role="alert">{w('failed', { name: entries.find((e) => jobs.get(e.file)?.error)!.file.name })} {entries.length > 1 ? t('tool.removeToSave') : ''}</span>
                {:else if stopped}
                  <span class="note">{w('stopped')}</span>
                  <button type="button" class="btn small" onclick={() => (stopped = false)}>{w('goOn')}</button>
                {:else}
                  {#if status?.what === 'recognising'}
                    <progress max="1" value={status.p}></progress>
                    <span class="note m">{w('recognising', { p: Math.round(status.p * 100) })}</span>
                  {:else if status}
                    <span class="note">{w('starting')}</span>
                  {:else}
                    <span class="note">{w('reading')}</span>
                  {/if}
                  {#if jobs.busy}<button type="button" class="btn small" onclick={cancel}>{w('cancel')}</button>{/if}
                {/if}
              </dd>
            </div>
          {/if}
        </dl>
      </div>

      {#if all && text.trim()}
        <section class="wide stack" aria-label={w('text')}>
          <h2 class="h">{w('text')}</h2>
          <pre class="work mono-out out">{#each all as p, i (i)}{#if p.unsure}<span class="unsure">{p.text}</span>{:else}{p.text}{/if}{/each}</pre>
          <div class="acts">
            <CopyButton text={text} variant="button" label={w('copy')} />
          </div>
          <SaveButton {outputs} tool={tool.id} />
          <NextTools items={nextItems} from={tool.id} prefer={['clean', 'count', 'compare']} />
        </section>
      {/if}
    </div>
  {/snippet}
</Download>

<style>
  .seen {
    position: relative;
    width: min(100%, calc(min(62vh, 640px) * var(--ratio)));
    aspect-ratio: var(--ratio);
  }

  .frame .seen img {
    display: block;
    width: 100%;
    height: 100%;
    max-height: none;
  }

  .seen svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  /* Each line it found, boxed in dashes a little off the letters, light under dark so the box shows
     on a dark picture as on a light one (the picture keeps its colours whatever the theme). */
  .halo,
  .line {
    fill: none;
    vector-effect: non-scaling-stroke;
  }

  .halo {
    stroke: #ffffff;
    stroke-width: 3px;
    opacity: 0.85;
  }

  .line {
    stroke: var(--mark-ink);
    stroke-width: 1.25px;
    stroke-dasharray: 5 3;
  }

  .waiting {
    opacity: 0.55;
  }

  progress {
    width: 100%;
    height: 8px;
    accent-color: var(--ink);
  }

  .out {
    margin: 0;
    padding: 12px 14px;
    max-height: min(60dvh, 520px);
    overflow: auto;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .unsure {
    text-decoration: underline dotted var(--ink-2);
    text-decoration-thickness: 2px;
    text-underline-offset: 3px;
  }

  .acts {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .act {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    color: var(--ink-2);
  }

  .act :global(svg) {
    width: 18px;
    height: 18px;
  }

  @media (min-width: 760px) {
    .wide :global(.save) {
      justify-self: start;
      width: auto;
      min-width: 320px;
    }
  }
</style>
