<!--
  F-207 Shrink a PDF: the photos inside scaled down to a resolution where they're drawn sharper than
  that, and saved again as JPEG at a quality; or, "To a size", the sharpest of a row of steps that
  lands under a size. Text, fonts, drawings and the rest stay as they are (write.ts). Pictures it can't
  write again (CMYK, palettes, 16 bits, JBIG2, JPEG 2000) are counted, not touched. A file that
  wouldn't get smaller is kept, and the tool says so. Before and after of each photo, side by side in
  time: one frame, a switch.
-->
<script lang="ts">
  import { untrack, onDestroy } from 'svelte';
  import { ChevronLeft, ChevronRight } from '@lucide/svelte';
  import type { PDFDocument as LibDoc } from 'pdf-lib';
  import DropWell from '../../components/kit/DropWell.svelte';
  import FileRow from '../../components/kit/FileRow.svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import NextTools from '../../components/kit/NextTools.svelte';
  import Enlarge from '../../components/kit/Enlarge.svelte';
  import { show, type Piece } from '../../lib/lightbox.svelte.ts';
  import { words } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { files as filesOf, type Item } from '../../lib/inbox.svelte.ts';
  import { formatBytes, outName } from '../../lib/files.ts';
  import { formatNumber } from '../../lib/numbers.ts';
  import { makeCanvas, toBlob } from '../../lib/images.ts';
  import type { Output } from '../../lib/save.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import { readPdf, problemOf, closePdf, breathe } from '../../lib/pdfpages.ts';
  import { DPIS, QUALITY, TARGETS, STEPS, pickStep, withoutExif, type Dpi, type Quality, type Step, type Reason } from './pdfshrink.ts';
  import { survey, sourceOf, writeAt, type Picture, type Written, type Codec, type Made, type Outcome } from './write.ts';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      drop: 'Drop a PDF here, or choose one',
      dropHint: 'Its photos are made smaller; its text stays as it is.',
      another: 'Open another PDF',
      notPdf: '{name} isn’t a PDF.',
      locked: '{name} is locked with a password. Open it, save a copy without one, and try that.',
      broken: '{name} is damaged: this PDF can’t be read.',
      noChanges: '{name} is protected against changes, so it can’t be written again smaller.',
      'count.one': '{n} page',
      'count.other': '{n} pages',
      way: 'Shrink',
      byDpi: 'By resolution',
      bySize: 'To a size',
      byDpiHint: 'Photos drawn sharper than this are scaled down.',
      bySizeHint: 'Under an upload form’s limit: the sharpest that fits.',
      resolution: 'Resolution',
      dpi300: 'For a print shop.',
      dpi200: 'Sharp on paper.',
      dpi150: 'An office printer and the screen.',
      dpi100: 'The screen.',
      dpi72: 'The smallest: soft when zoomed in.',
      quality: 'Quality',
      high: 'High',
      medium: 'Medium',
      low: 'Low',
      size: 'At most',
      result: 'Result',
      smaller: '{pct} smaller',
      atStep: 'At {dpi} dpi, quality {q}.',
      notReached: 'Can’t get it under {target}: this is the smallest, at {dpi} dpi.',
      under: 'Already under {target}: it stays as it is.',
      notSmaller: 'No smaller this way: the original is kept, there’s nothing to save.',
      compact: 'No photos in here: only written more compactly.',
      noPhotos: 'No photos in here, only text and drawings: the original is kept, there’s nothing to save.',
      working: 'Photo {n} of {total}…',
      trying: 'Trying {dpi} dpi, quality {q}: photo {n} of {total}…',
      starting: 'Reading the photos…',
      writeFailed: 'The PDF couldn’t be written.',
      photos: 'Photos',
      'made.one': '{n} made smaller',
      'made.other': '{n} made smaller',
      'enough.one': '{n} small enough already',
      'enough.other': '{n} small enough already',
      left: 'Left as they are:',
      cmyk: 'in print colours (CMYK)',
      indexed: 'with a palette',
      depth: 'not 8 bits per colour (16-bit, black and white)',
      jbig2: 'JBIG2 (black and white scans)',
      jpx: 'JPEG 2000',
      fax: 'fax-coded (CCITT)',
      mask: 'masks',
      other: 'in a form this tool doesn’t write again',
      small: 'too small to matter',
      broken_: 'couldn’t be read',
      measured: 'Measured',
      basisDrawn: 'By the size each is drawn at on its page.',
      basisPage: '{n} of them by its page’s size: where they’re drawn wasn’t found.',
      means: 'What it does',
      meansText: 'Photos drawn sharper than the resolution are scaled down, and every photo is saved again as a JPEG where that’s smaller. Text, fonts, drawings, links and form fields aren’t touched: the text stays sharp and searchable. Transparency is kept.',
      show: 'Show',
      before: 'Before',
      after: 'After',
      look: 'The photos',
      photoOf: 'Photo {n} of {total}',
      onPage: 'Page {n}',
      prev: 'Previous photo',
      next: 'Next photo',
      shownBefore: 'Photo {n} as it was',
      shownAfter: 'Photo {n} made smaller',
      opening: 'Opening {name}…',
      cancel: 'Cancel',
      stopped: 'Stopped.',
      restart: 'Shrink it',
    },
    de: {
      drop: 'PDF hier ablegen oder auswählen',
      dropHint: 'Seine Fotos werden kleiner, sein Text bleibt, wie er ist.',
      another: 'Anderes PDF öffnen',
      notPdf: '{name} ist kein PDF.',
      locked: '{name} ist mit einem Passwort geschützt. Öffne es, speichere eine Kopie ohne und nimm die.',
      broken: '{name} ist beschädigt: Dieses PDF lässt sich nicht lesen.',
      noChanges: '{name} ist gegen Änderungen geschützt, es lässt sich nicht kleiner neu schreiben.',
      'count.one': '{n} Seite',
      'count.other': '{n} Seiten',
      way: 'Verkleinern',
      byDpi: 'Nach Auflösung',
      bySize: 'Auf eine Größe',
      byDpiHint: 'Fotos, die schärfer gedruckt sind, werden verkleinert.',
      bySizeHint: 'Unter die Grenze eines Upload-Formulars: das Schärfste, das passt.',
      resolution: 'Auflösung',
      dpi300: 'Für die Druckerei.',
      dpi200: 'Scharf auf Papier.',
      dpi150: 'Bürodrucker und Bildschirm.',
      dpi100: 'Der Bildschirm.',
      dpi72: 'Am kleinsten: unscharf, wenn man hineinzoomt.',
      quality: 'Qualität',
      high: 'Hoch',
      medium: 'Mittel',
      low: 'Niedrig',
      size: 'Höchstens',
      result: 'Ergebnis',
      smaller: '{pct} kleiner',
      atStep: 'Bei {dpi} dpi, Qualität {q}.',
      notReached: 'Unter {target} geht es nicht: Das ist das Kleinste, bei {dpi} dpi.',
      under: 'Schon unter {target}: Es bleibt, wie es ist.',
      notSmaller: 'So wird es nicht kleiner: Das Original bleibt, es gibt nichts zu speichern.',
      compact: 'Keine Fotos darin: nur kompakter geschrieben.',
      noPhotos: 'Keine Fotos darin, nur Text und Zeichnungen: Das Original bleibt, es gibt nichts zu speichern.',
      working: 'Foto {n} von {total}…',
      trying: 'Versuche {dpi} dpi, Qualität {q}: Foto {n} von {total}…',
      starting: 'Die Fotos werden gelesen…',
      writeFailed: 'Das PDF ließ sich nicht schreiben.',
      photos: 'Fotos',
      'made.one': '{n} verkleinert',
      'made.other': '{n} verkleinert',
      'enough.one': '{n} schon klein genug',
      'enough.other': '{n} schon klein genug',
      left: 'So gelassen:',
      cmyk: 'in Druckfarben (CMYK)',
      indexed: 'mit Farbpalette',
      depth: 'nicht 8 Bit pro Farbe (16 Bit, Schwarzweiß)',
      jbig2: 'JBIG2 (Schwarzweiß-Scans)',
      jpx: 'JPEG 2000',
      fax: 'Fax-kodiert (CCITT)',
      mask: 'Masken',
      other: 'in einer Form, die dieses Werkzeug nicht neu schreibt',
      small: 'zu klein, um etwas auszumachen',
      broken_: 'ließen sich nicht lesen',
      measured: 'Gemessen',
      basisDrawn: 'An der Größe, in der jedes auf seiner Seite steht.',
      basisPage: '{n} davon an der Seitengröße: Wo sie stehen, war nicht zu finden.',
      means: 'Was es tut',
      meansText: 'Fotos, die schärfer als die Auflösung gedruckt sind, werden verkleinert, und jedes Foto wird neu als JPEG gespeichert, wo das kleiner ist. Text, Schriften, Zeichnungen, Links und Formularfelder bleiben unberührt: Der Text bleibt scharf und durchsuchbar. Transparenz bleibt erhalten.',
      show: 'Zeigen',
      before: 'Vorher',
      after: 'Nachher',
      look: 'Die Fotos',
      photoOf: 'Foto {n} von {total}',
      onPage: 'Seite {n}',
      prev: 'Voriges Foto',
      next: 'Nächstes Foto',
      shownBefore: 'Foto {n}, wie es war',
      shownAfter: 'Foto {n}, verkleinert',
      opening: '{name} wird geöffnet…',
      cancel: 'Abbrechen',
      stopped: 'Abgebrochen.',
      restart: 'Verkleinern',
    },
  });

  type Way = 'dpi' | 'size';
  // How it shrinks, the resolution, the quality and the size are kept; the PDF is not.
  const o = remember('pdfshrink', { way: 'dpi' as Way, dpi: 150 as Dpi, quality: 'medium' as Quality, target: 2_000_000 as number });

  let file = $state<File | null>(null);
  let lib = $state.raw<LibDoc | null>(null);
  let pages = $state(0);
  let pictures = $state.raw<Picture[]>([]);
  let problem = $state<string | null>(null);
  /** The busy line while a file is read ("Opening letter.pdf…"), gone with the photos or a failure. */
  let opening = $state('');
  let opens = 0;
  /** Each opened PDF gets its own number: a search Cancel stopped is for one file. */
  let generation = $state(0);
  /** JPEGs made for this file, by picture, size and quality: switching back costs nothing. */
  let made: Made = new Map();

  async function add(list: File[]) {
    const f = list[0];
    if (!f) return;
    problem = null;
    const mine = ++opens;
    opening = w('opening', { name: f.name });
    try {
      await read(f);
    } finally {
      if (mine === opens) opening = '';
    }
  }

  async function read(f: File) {
    let bytes: Uint8Array;
    try {
      // pdf.js tells a password from damage; this tool needs nothing else of it.
      const opened = await readPdf(f);
      bytes = opened.bytes;
      closePdf(opened.doc);
    } catch (error) {
      problem = w(problemOf(error), { name: f.name });
      return;
    }
    const { PDFDocument } = await import('pdf-lib');
    let loaded: LibDoc | null = null;
    try {
      loaded = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    } catch {
      // Damaged in a way pdf.js forgives and pdf-lib doesn't.
    }
    if (!loaded || loaded.isEncrypted) {
      problem = w(loaded ? 'noChanges' : 'broken', { name: f.name });
      return;
    }
    let found: Awaited<ReturnType<typeof survey>>;
    try {
      found = await survey(loaded);
    } catch {
      problem = w('broken', { name: f.name });
      return;
    }
    close();
    generation++;
    file = f;
    lib = loaded;
    pages = loaded.getPageCount();
    pictures = found;
  }

  function close() {
    for (const url of urls.values()) URL.revokeObjectURL(url);
    urls.clear();
    made = new Map();
    file = null;
    lib = null;
    pages = 0;
    pictures = [];
    shown = 0;
  }

  onDestroy(() => {
    run++;
    for (const url of urls.values()) URL.revokeObjectURL(url);
  });

  // ── The JPEGs, made by a canvas ─────────────────────────────────────────────────────────────

  const codec: Codec = async (source, width, height, quality) => {
    const options: ImageBitmapOptions = { colorSpaceConversion: 'none' };
    const bitmap =
      source.kind === 'jpeg'
        ? await createImageBitmap(new Blob([withoutExif(source.bytes) as BlobPart], { type: 'image/jpeg' }), options)
        : await createImageBitmap(new ImageData(source.rgba as Uint8ClampedArray<ArrayBuffer>, source.width, source.height), options);
    try {
      const canvas = makeCanvas(width, height);
      const g = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, width, height);
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.drawImage(bitmap, 0, 0, width, height);
      const blob = await toBlob(canvas, 'image/jpeg', quality);
      if (blob.type !== 'image/jpeg') throw new Error('No JPEG');
      return new Uint8Array(await blob.arrayBuffer());
    } finally {
      bitmap.close();
      await breathe();
    }
  };

  // ── The file, written before Save is tapped ─────────────────────────────────────────────────

  interface Result {
    written: Written | null;
    step: Step | null;
    reached: boolean;
    /** The original was already under the size asked for. */
    under: boolean;
  }

  let result = $state.raw<Result | null>(null);
  let outputs = $state.raw<Output[] | null>(null);
  let working = $state<string | null>(null);
  let writeFailed = $state(false);
  /** The write that's wanted; older ones stop at their next photo. */
  let run = 0;
  /** Writes take turns: they share the document. */
  let queue: Promise<void> = Promise.resolve();

  class Stopped extends Error {}

  const q = (v: number) => formatNumber(Math.round(v * 100), shared.decimal);

  /** The search for a size Cancel stopped: it stays stopped until the file or the size changes, or
   *  Shrink it asks again. The photos made so far are kept for it. */
  const searchKey = $derived(o.way === 'size' ? `${generation}|${o.target}` : null);
  let stoppedAt = $state<string | null>(null);
  const stopped = $derived(searchKey !== null && stoppedAt === searchKey);

  function cancel() {
    stoppedAt = searchKey;
  }

  $effect(() => {
    const doc = lib;
    const pics = pictures;
    const way = o.way;
    const step: Step | null = way === 'dpi' ? { dpi: o.dpi, quality: QUALITY[o.quality] } : null;
    const target = o.target;
    const size = file?.size ?? 0;
    const name = file?.name ?? 'document.pdf';
    const names = shared.names;
    const halted = stopped;
    outputs = null;
    result = null;
    writeFailed = false;
    working = doc && !halted ? w('starting') : null;
    if (!doc || halted) return;
    const token = ++run;
    const alive = () => token === run;

    async function job() {
      if (!alive()) return;
      if (way === 'size' && size <= target) {
        result = { written: null, step: null, reached: true, under: true };
        working = null;
        return;
      }
      try {
        let written: Written | null;
        let used: Step;
        let reached = true;
        if (step) {
          written = await writeAt(doc!, pics, step, codec, made, (n, total) => alive() && (working = w('working', { n, total })), alive);
          used = step;
        } else {
          const tries = new Map<number, Written>();
          const pick = await pickStep(
            STEPS.length,
            async (i) => {
              const s = STEPS[i];
              const done = await writeAt(doc!, pics, s, codec, made, (n, total) => alive() && (working = w('trying', { dpi: s.dpi, q: q(s.quality), n, total })), alive);
              if (!done) throw new Stopped();
              tries.set(i, done);
              return done.bytes.length;
            },
            target,
          );
          written = tries.get(pick.index) ?? null;
          used = STEPS[pick.index];
          reached = pick.reached;
        }
        if (!written || !alive()) return;
        result = { written, step: used, reached, under: false };
        // Never bigger: a file that didn't get smaller stays as it came.
        if (written.bytes.length < size) outputs = [{ blob: new Blob([written.bytes as BlobPart], { type: 'application/pdf' }), name: outName(name, 'smaller', 'pdf', names) }];
      } catch (error) {
        if (!(error instanceof Stopped) && alive()) writeFailed = true;
      } finally {
        if (alive()) working = null;
      }
    }

    const timer = setTimeout(() => {
      queue = queue.then(job, job);
    }, 200);
    return () => {
      clearTimeout(timer);
      run++;
    };
  });

  // ── What became of the photos ───────────────────────────────────────────────────────────────

  const outcomes = $derived(result?.written?.outcomes ?? []);
  const shrunk = $derived(outcomes.filter((x) => x.jpg).sort((a, b) => b.picture.facts.bytes - b.jpg!.length - (a.picture.facts.bytes - a.jpg!.length)));
  const enough = $derived(outcomes.filter((x) => !x.jpg && !x.reason).length);
  const REASONS: Reason[] = ['cmyk', 'indexed', 'depth', 'jbig2', 'jpx', 'fax', 'mask', 'other', 'broken', 'small'];
  const left = $derived(REASONS.map((r) => ({ reason: r, n: outcomes.filter((x) => x.reason === r).length })).filter((x) => x.n));
  const byPage = $derived(outcomes.filter((x) => x.target?.basis === 'page').length);
  const saved = $derived(result?.written && file ? 1 - result.written.bytes.length / file.size : 0);

  // ── Before and after ────────────────────────────────────────────────────────────────────────

  let shown = $state(0);
  let side = $state<'before' | 'after'>('after');
  /** Object URLs by picture and side, revoked with the file. */
  const urls = new Map<string, string>();
  let url = $state<string | null>(null);
  const current = $derived<Outcome | null>(shrunk[Math.min(shown, shrunk.length - 1)] ?? null);

  $effect(() => {
    const x = current;
    const which = side;
    if (!x) {
      url = null;
      return;
    }
    const key = `${x.picture.ref.toString()}|${which}|${which === 'after' ? x.jpg!.length : ''}`;
    const known = urls.get(key);
    if (known) {
      url = known;
      return;
    }
    let gone = false;
    void picture(x, which).then((made) => {
      if (!made) return;
      urls.set(key, made);
      if (!gone) url = made;
    });
    return () => {
      gone = true;
    };
  });

  /** For the lightbox: every photo shrunk, as it was and as it's now, so a step compares them; drawn
   *  when it's shown (kept with the others, revoked with the file). It opens on the one shown. */
  function enlarged(): { pieces: Piece[]; index: number } | null {
    if (!shrunk.length) return null;
    const one = async (x: Outcome, which: 'before' | 'after') => {
      const key = `${x.picture.ref.toString()}|${which}|${which === 'after' ? x.jpg!.length : ''}`;
      const known = urls.get(key);
      if (known) return known;
      const made = await picture(x, which);
      if (!made) throw new Error('No picture');
      urls.set(key, made);
      return made;
    };
    const pieces = shrunk.flatMap((x, i) => {
      const which = w('photoOf', { n: i + 1, total: shrunk.length });
      return [
        { source: () => one(x, 'before'), label: `${w('before')} · ${which}` },
        { source: () => one(x, 'after'), label: `${w('after')} · ${which}` },
      ];
    });
    return { pieces, index: Math.min(shown, shrunk.length - 1) * 2 + (side === 'after' ? 1 : 0) };
  }
  function open() {
    const what = enlarged();
    if (what) void show(what.pieces, what.index);
  }

  /** A photo as it was (a JPEG as it is, the rest drawn into a PNG) or as it's now. */
  async function picture(x: Outcome, which: 'before' | 'after'): Promise<string | null> {
    if (which === 'after') return URL.createObjectURL(new Blob([x.jpg! as BlobPart], { type: 'image/jpeg' }));
    const source = sourceOf(x.picture);
    if (!source) return null;
    if (source.kind === 'jpeg') return URL.createObjectURL(new Blob([withoutExif(source.bytes) as BlobPart], { type: 'image/jpeg' }));
    const bitmap = await createImageBitmap(new ImageData(source.rgba as Uint8ClampedArray<ArrayBuffer>, source.width, source.height));
    const scale = Math.min(1, 1600 / Math.max(source.width, source.height));
    const canvas = makeCanvas(Math.round(source.width * scale), Math.round(source.height * scale));
    const g = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
    g.imageSmoothingQuality = 'high';
    g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return URL.createObjectURL(await toBlob(canvas, 'image/png', 1));
  }

  const mark = $derived(shared.decimal);
  const nextItems = $derived(outputs?.length === 1 ? [{ file: new File([outputs[0].blob], outputs[0].name, { type: 'application/pdf' }) }] : null);
  const pct = (v: number) => `${formatNumber(Math.round(v * 100), mark)} %`;
  const px = (a: number, b: number) => `${formatNumber(a, mark)} × ${formatNumber(b, mark)}`;

  // A PDF dropped on the home, or handed on from another tool, goes straight in.
  const given = untrack(() => filesOf(items));
  if (given.length) void add(given);
</script>

<div class="cols">
  <div class="stack">
    {#if file && lib}
      <FileRow name={file.name} meta={`${w('count', { n: pages })} · ${formatBytes(file.size, mark)}`} onremove={close} />
      {#if current}
        {@const p = current.picture}
        {@const t = current.target!}
        <section class="look" aria-label={w('look')}>
          <div class="bar">
            <Seg
              label={w('show')}
              value={side}
              options={[
                { value: 'before', label: w('before') },
                { value: 'after', label: w('after') },
              ] as { value: 'before' | 'after'; label: string }[]}
              onchange={(v) => (side = v)}
            />
            {#if shrunk.length > 1}
              <nav class="turn" aria-label={w('look')}>
                <button type="button" class="btn ic" disabled={shown === 0} onclick={() => (shown -= 1)} aria-label={w('prev')} title={w('prev')}><ChevronLeft aria-hidden="true" /></button>
                <span class="m">{w('photoOf', { n: shown + 1, total: shrunk.length })}</span>
                <button type="button" class="btn ic" disabled={shown >= shrunk.length - 1} onclick={() => (shown += 1)} aria-label={w('next')} title={w('next')}><ChevronRight aria-hidden="true" /></button>
              </nav>
            {/if}
          </div>
          <figure>
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
            <div class="frame" style:--ratio={p.facts.width / p.facts.height} onclick={open}>
              {#if url}<img src={url} alt={w(side === 'before' ? 'shownBefore' : 'shownAfter', { n: shown + 1 })} draggable="false" />{/if}
              <Enlarge of={enlarged} />
            </div>
            <figcaption>
              <span class="m">{w('onPage', { n: p.pages[0] + 1 })}</span>
              <dl class="nums">
                <div class:on={side === 'before'}><dt>{w('before')}</dt><dd>{[`${px(p.facts.width, p.facts.height)} px`, formatBytes(p.facts.bytes, mark), t.basis === 'drawn' ? `${formatNumber(t.before, mark)} dpi` : ''].filter(Boolean).join(' · ')}</dd></div>
                <div class:on={side === 'after'}><dt>{w('after')}</dt><dd>{[`${px(t.width, t.height)} px`, formatBytes(current.jpg!.length, mark), t.basis === 'drawn' ? `${formatNumber(t.after, mark)} dpi` : ''].filter(Boolean).join(' · ')}</dd></div>
              </dl>
            </figcaption>
          </figure>
        </section>
      {/if}
      <DropWell accept="application/pdf,.pdf" compact title={w('another')} onfiles={add} />
    {:else}
      <DropWell accept="application/pdf,.pdf" title={w('drop')} hint={w('dropHint')} onfiles={add} />
    {/if}
    {#if opening}<p class="note" aria-live="polite">{opening}</p>{/if}
    {#if problem}<p class="note bad" role="alert">{problem}</p>{/if}
  </div>

  <div class="stack">
    <dl class="spec">
      <div>
        <dt>{w('way')}</dt>
        <dd>
          <Seg
            large
            label={w('way')}
            value={o.way}
            options={[
              { value: 'dpi', label: w('byDpi') },
              { value: 'size', label: w('bySize') },
            ] as { value: Way; label: string }[]}
            onchange={(v) => (o.way = v)}
          />
          <span class="note">{w(o.way === 'dpi' ? 'byDpiHint' : 'bySizeHint')}</span>
        </dd>
      </div>
      {#if o.way === 'dpi'}
        <div>
          <dt>{w('resolution')}</dt>
          <dd>
            <Seg label={w('resolution')} value={o.dpi} options={DPIS.map((d) => ({ value: d as Dpi, label: `${d} dpi` }))} onchange={(v) => (o.dpi = v)} />
            <span class="note">{w(`dpi${o.dpi}`)}</span>
          </dd>
        </div>
        <div>
          <dt>{w('quality')}</dt>
          <dd>
            <Seg
              label={w('quality')}
              value={o.quality}
              options={(['high', 'medium', 'low'] as Quality[]).map((v) => ({ value: v, label: w(v) }))}
              onchange={(v) => (o.quality = v)}
            />
          </dd>
        </div>
      {:else}
        <div>
          <dt>{w('size')}</dt>
          <dd>
            <Seg label={w('size')} value={o.target} options={TARGETS.map((t) => ({ value: t as number, label: formatBytes(t, mark) }))} onchange={(v) => (o.target = v)} />
          </dd>
        </div>
      {/if}
      {#if lib && file}
        <div>
          <dt>{w('result')}</dt>
          <dd>
            {#if stopped}
              <span class="note">{w('stopped')}</span>
              <button type="button" class="btn small" onclick={() => (stoppedAt = null)}>{w('restart')}</button>
            {:else if working}
              <span class="note" aria-live="polite">{working}</span>
              {#if o.way === 'size'}<button type="button" class="btn small" onclick={cancel}>{w('cancel')}</button>{/if}
            {:else if writeFailed}
              <span class="note bad" role="alert">{w('writeFailed')}</span>
            {:else if result?.under}
              <span class="note">{w('under', { target: formatBytes(o.target, mark) })}</span>
            {:else if result?.written}
              {#if outputs}
                <div class="big"><b>{formatBytes(result.written.bytes.length, mark)}</b><s>{formatBytes(file.size, mark)}</s></div>
                <span class="note">{[w('smaller', { pct: pct(saved) }), o.way === 'size' && result.step && result.reached ? w('atStep', { dpi: result.step.dpi, q: q(result.step.quality) }) : ''].filter(Boolean).join(' · ')}</span>
                {#if !pictures.length}<span class="note">{w('compact')}</span>{/if}
              {:else}
                <span class="note">{w(pictures.length ? 'notSmaller' : 'noPhotos')}</span>
              {/if}
              {#if o.way === 'size' && !result.reached && result.step}
                <span class="note bad">{w('notReached', { target: formatBytes(o.target, mark), dpi: result.step.dpi })}</span>
              {/if}
            {/if}
          </dd>
        </div>
        {#if outcomes.length}
          <div>
            <dt>{w('photos')}</dt>
            <dd>
              <ul class="tally">
                {#if shrunk.length}<li>{w('made', { n: shrunk.length })}</li>{/if}
                {#if enough}<li>{w('enough', { n: enough })}</li>{/if}
              </ul>
              {#if left.length}
                <span class="note">{w('left')}</span>
                <ul class="tally why">
                  {#each left as l (l.reason)}<li><b>{l.n}</b> {w(l.reason === 'broken' ? 'broken_' : l.reason)}</li>{/each}
                </ul>
              {/if}
            </dd>
          </div>
          <div>
            <dt>{w('measured')}</dt>
            <dd>
              <span class="note">{w('basisDrawn')}</span>
              {#if byPage}<span class="note">{w('basisPage', { n: byPage })}</span>{/if}
            </dd>
          </div>
        {/if}
      {/if}
      <div>
        <dt>{w('means')}</dt>
        <dd><p class="note means">{w('meansText')}</p></dd>
      </div>
    </dl>

    {#if lib}
      <SaveButton {outputs} busy={!!working} tool={tool.id} />
      <NextTools items={nextItems} from={tool.id} prefer={['arrange', 'sign', 'pdfstamp']} />
    {/if}
  </div>
</div>

<style>
  .look {
    display: grid;
    gap: 12px;
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
  }

  .turn {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .ic {
    min-width: 40px;
    min-height: 40px;
    padding: 0;
  }

  figure {
    margin: 0;
    display: grid;
    gap: 10px;
  }

  /* The photo as big as the column takes, never taller than most of the screen. */
  .frame {
    position: relative;
    cursor: zoom-in;
    margin: 0 auto;
    width: min(100%, calc(min(64vh, 640px) * var(--ratio)));
    aspect-ratio: var(--ratio);
    background: var(--sunk);
    outline: 1px solid var(--ink);
  }

  .frame img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  figcaption {
    display: grid;
    gap: 6px;
  }

  .nums {
    margin: 0;
    display: grid;
    gap: 2px;
  }

  .nums div {
    display: grid;
    grid-template-columns: 6.5em minmax(0, 1fr);
    gap: 8px;
  }

  .nums dt {
    font-family: var(--mono);
    font-size: 11px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--ink-2);
    align-self: center;
  }

  .nums dd {
    margin: 0;
  }

  /* The side shown in ink, the other a step back. */
  .nums div:not(.on) dd {
    color: var(--ink-2);
  }

  .nums .on dt {
    color: var(--ink);
  }

  .tally {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    gap: 2px;
  }

  .why {
    font-size: 13px;
    color: var(--ink-2);
  }

  .why b {
    color: var(--ink);
    font-variant-numeric: tabular-nums;
  }

  .means {
    margin: 0;
  }
</style>
