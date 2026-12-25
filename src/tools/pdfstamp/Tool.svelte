<!--
  F-405 Stamp a PDF: page numbers (six spots, three ways of writing them, a start, the first page left
  out), a stamp ("COPY", "DRAFT", "CONFIDENTIAL" or your own; across the page or in a corner frame;
  see-through; black, grey or red) and a line at the top or bottom (a text, today's date). Written in
  with pdf-lib's standard Helvetica, upright on turned pages too; everything else stays. The page is
  shown with what goes on it, and the stamped PDF is ready before Save is tapped.
-->
<script lang="ts">
  import { untrack, onDestroy } from 'svelte';
  import { ChevronLeft, ChevronRight } from '@lucide/svelte';
  import DropWell from '../../components/kit/DropWell.svelte';
  import FileRow from '../../components/kit/FileRow.svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import Check from '../../components/kit/Check.svelte';
  import NumIn from '../../components/kit/NumIn.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import NextTools from '../../components/kit/NextTools.svelte';
  import Enlarge from '../../components/kit/Enlarge.svelte';
  import { show } from '../../lib/lightbox.svelte.ts';
  import { words, locale } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { files as filesOf, type Item } from '../../lib/inbox.svelte.ts';
  import { formatBytes, outName } from '../../lib/files.ts';
  import { parseNumber } from '../../lib/numbers.ts';
  import type { Output } from '../../lib/save.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import { readPdf, problemOf, closePdf, pageInfos, drawPage, canvasBlob, release, type Opened, type PageInfo } from '../../lib/pdfpages.ts';
  import { formatDate } from '../sign/sign.ts';
  import { pagePieces, resultPieces } from '../pdfimg/large.ts';
  import { layoutPage, numberFor, writable, numberText, INKS, SPOTS, STAMPS, OPACITIES, type Spot, type NumberFormat, type StampKind, type StampPlace, type Ink, type Measure } from './pdfstamp.ts';
  import { stampPdf, helvetica, type Plan } from './write.ts';
  import Spots from './Spots.svelte';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      drawFailed: 'Page {n} couldn’t be drawn.',
      drop: 'Drop a PDF here, or choose one',
      dropHint: 'Page numbers, a stamp, a line on every page.',
      another: 'Open another PDF',
      notPdf: '{name} isn’t a PDF.',
      locked: '{name} is locked with a password. Open it, save a copy without one, and try that.',
      broken: '{name} is damaged: this PDF can’t be read.',
      noChanges: '{name} is protected against changes, so it can’t be stamped here.',
      writeFailed: 'The stamped PDF couldn’t be written.',
      'count.one': '{n} page',
      'count.other': '{n} pages',
      numbers: 'Numbers',
      pageNumbers: 'Page numbers',
      where: 'Where the numbers go',
      format: 'Format',
      pageWord: 'Page',
      ofWord: 'of',
      start: 'Start',
      startAt: 'The first page counts as',
      skipFirst: 'Not on the first page',
      skipHint: 'It still counts: the second page says {n}.',
      stamp: 'Stamp',
      aStamp: 'A stamp on every page',
      copy: 'COPY',
      draft: 'DRAFT',
      confidential: 'CONFIDENTIAL',
      own: 'Own',
      ownText: 'Your stamp',
      place: 'Placed',
      across: 'Across',
      corner: 'In a frame',
      ink: 'Colour',
      black: 'Black',
      grey: 'Grey',
      red: 'Red',
      opacity: 'Strength',
      line: 'Line',
      aLine: 'A line at the top or bottom',
      lineText: 'Text for the line',
      linePlaceholder: 'Contract, Version 2',
      date: 'With today’s date: {date}',
      lineWhere: 'Where the line goes',
      dropped: 'Left out: {chars}. The PDF’s standard font can’t write them.',
      result: 'Result',
      writing: 'Writing the PDF…',
      nothing: 'Turn on page numbers, a stamp or a line.',
      pageOf: 'Page {n} of {total}',
      prev: 'Previous page',
      next: 'Next page',
      page: 'Page',
      shownPage: 'Page {n} with what goes on it',
      onEvery: 'On {n} pages',
      opening: 'Opening {name}…',
    },
    de: {
      drawFailed: 'Seite {n} ließ sich nicht zeichnen.',
      drop: 'PDF hier ablegen oder auswählen',
      dropHint: 'Seitenzahlen, ein Stempel, eine Zeile auf jeder Seite.',
      another: 'Anderes PDF öffnen',
      notPdf: '{name} ist kein PDF.',
      locked: '{name} ist mit einem Passwort geschützt. Öffne es, speichere eine Kopie ohne und nimm die.',
      broken: '{name} ist beschädigt: Dieses PDF lässt sich nicht lesen.',
      noChanges: '{name} ist gegen Änderungen geschützt und lässt sich hier nicht stempeln.',
      writeFailed: 'Das gestempelte PDF ließ sich nicht schreiben.',
      'count.one': '{n} Seite',
      'count.other': '{n} Seiten',
      numbers: 'Zahlen',
      pageNumbers: 'Seitenzahlen',
      where: 'Wo die Zahlen stehen',
      format: 'Form',
      pageWord: 'Seite',
      ofWord: 'von',
      start: 'Start',
      startAt: 'Die erste Seite zählt als',
      skipFirst: 'Nicht auf der ersten Seite',
      skipHint: 'Die erste zählt trotzdem: Auf der zweiten steht {n}.',
      stamp: 'Stempel',
      aStamp: 'Ein Stempel auf jeder Seite',
      copy: 'KOPIE',
      draft: 'ENTWURF',
      confidential: 'VERTRAULICH',
      own: 'Eigener',
      ownText: 'Dein Stempel',
      place: 'Lage',
      across: 'Quer',
      corner: 'Im Rahmen',
      ink: 'Farbe',
      black: 'Schwarz',
      grey: 'Grau',
      red: 'Rot',
      opacity: 'Stärke',
      line: 'Zeile',
      aLine: 'Eine Zeile oben oder unten',
      lineText: 'Text der Zeile',
      linePlaceholder: 'Vertrag, Fassung 2',
      date: 'Mit dem heutigen Datum: {date}',
      lineWhere: 'Wo die Zeile steht',
      dropped: 'Weggelassen: {chars}. Die Standardschrift des PDFs kann sie nicht schreiben.',
      result: 'Ergebnis',
      writing: 'Das PDF wird geschrieben…',
      nothing: 'Schalte Seitenzahlen, einen Stempel oder eine Zeile ein.',
      pageOf: 'Seite {n} von {total}',
      prev: 'Vorige Seite',
      next: 'Nächste Seite',
      page: 'Seite',
      shownPage: 'Seite {n} mit dem, was daraufkommt',
      onEvery: 'Auf {n} Seiten',
      opening: '{name} wird geöffnet…',
    },
  });

  // The choices are kept; the PDF, the line's text and an own stamp's words are not.
  const o = remember('pdfstamp', {
    numbers: true,
    spot: 'bc' as Spot,
    format: 'of' as NumberFormat,
    start: '1',
    skipFirst: false,
    stamp: false,
    kind: 'copy' as StampKind,
    place: 'across' as StampPlace,
    opacity: 40 as number,
    ink: 'red' as Ink,
    line: false,
    lineSpot: 'tl' as Spot,
    date: true,
  }, { spot: SPOTS, lineSpot: SPOTS, format: ['n', 'of', 'page'], kind: ['copy', 'draft', 'confidential', 'own'], place: ['across', 'corner'], ink: ['black', 'grey', 'red'] });

  // ── The PDF ─────────────────────────────────────────────────────────────────────────────────

  let file = $state<File | null>(null);
  let opened = $state.raw<Opened | null>(null);
  let infos = $state.raw<PageInfo[]>([]);
  let problem = $state<string | null>(null);
  /** The busy line while a file is read ("Opening letter.pdf…"), gone with the page or a failure. */
  let opening = $state('');
  let opens = 0;
  let current = $state(0);
  const views = new Map<number, string>();
  let viewUrl = $state<string | null>(null);
  let generation = 0;

  async function add(list: File[]) {
    const f = list[0];
    if (!f) return;
    problem = null;
    const mine = ++opens;
    opening = w('opening', { name: f.name });
    try {
      await read(f);
    } catch {
      // pageInfos on a page pdf.js can't read.
      problem = w('broken', { name: f.name });
    } finally {
      if (mine === opens) opening = '';
    }
  }

  async function read(f: File) {
    let next: Opened;
    try {
      next = await readPdf(f);
    } catch (error) {
      problem = w(problemOf(error), { name: f.name });
      return;
    }
    const { PDFDocument } = await import('pdf-lib');
    let ok = false;
    let encrypted = false;
    try {
      const lib = await PDFDocument.load(next.bytes, { ignoreEncryption: true, updateMetadata: false });
      encrypted = lib.isEncrypted;
      ok = !encrypted;
    } catch {
      // Damaged in a way pdf.js forgives and pdf-lib doesn't.
    }
    if (!ok) {
      closePdf(next.doc);
      problem = w(encrypted ? 'noChanges' : 'broken', { name: f.name });
      return;
    }
    let pages: PageInfo[];
    try {
      pages = await pageInfos(next.doc);
    } catch (error) {
      closePdf(next.doc);
      throw error;
    }
    close();
    generation++;
    file = f;
    opened = next;
    infos = pages;
    current = 0;
  }

  function close() {
    for (const url of views.values()) URL.revokeObjectURL(url);
    views.clear();
    viewUrl = null;
    closePdf(opened?.doc);
    file = null;
    opened = null;
    infos = [];
  }

  /** The page that couldn't be drawn, if the one shown is. */
  let failedPage = $state(-1);

  // The page shown, drawn big enough for a phone's sharp screen, once per page.
  $effect(() => {
    const doc = opened?.doc;
    const n = current;
    const info = infos[n];
    const gen = generation;
    if (!doc || !info) return;
    if (views.has(n)) {
      viewUrl = views.get(n)!;
      return;
    }
    viewUrl = null;
    void (async () => {
      const page = await doc.getPage(n + 1);
      const scale = 1400 / Math.max(info.width, info.height);
      const canvas = await drawPage(page, Math.round(info.width * scale), Math.round(info.height * scale));
      const blob = await canvasBlob(canvas, 'image/jpeg', 0.88);
      release(canvas);
      page.cleanup();
      if (gen !== generation) return;
      views.set(n, URL.createObjectURL(blob));
      if (current === n) viewUrl = views.get(n)!;
    })().catch(() => {
      // Said on the sheet, rather than an empty page or the last one left standing.
      if (gen !== generation || current !== n) return;
      failedPage = n;
      viewUrl = '';
    });
  });

  onDestroy(close);

  // ── What goes on the pages ──────────────────────────────────────────────────────────────────

  let measure = $state.raw<Measure | null>(null);
  void helvetica().then((m) => (measure = m));

  let lineText = $state('');
  let ownText = $state('');
  const today = $derived(formatDate(new Date(), locale()));
  const word = $derived({ page: w('pageWord'), of: w('ofWord') });
  const start = $derived(Math.round(parseNumber(o.start) ?? 1));
  const stampWords = $derived(o.kind === 'own' ? writable(ownText) : { text: STAMPS[o.kind][locale()], dropped: [] as string[] });
  const lineWords = $derived(writable([lineText.trim(), o.date ? today : ''].filter(Boolean).join(' · ')));

  const plan = $derived<Plan>({
    numbers: { on: o.numbers, spot: o.spot, format: o.format, start: Number.isFinite(start) ? start : 1, skipFirst: o.skipFirst },
    stamp: { on: o.stamp, text: stampWords.text, place: o.place, opacity: o.opacity, ink: o.ink },
    line: { on: o.line, text: lineWords.text, spot: o.lineSpot },
    word,
  });
  const anything = $derived(plan.numbers.on || (plan.stamp.on && !!plan.stamp.text.trim()) || (plan.line.on && !!plan.line.text.trim()));

  const info = $derived(infos[current]);
  const shownOps = $derived(info && measure ? layoutPage(info.width, info.height, numberFor(current, infos.length, plan.numbers, plan.word), plan.stamp, plan.line, plan.numbers.spot, measure) : null);
  const css = (ink: Ink) => `rgb(${INKS[ink].map((v) => Math.round(v * 255)).join(' ')})`;

  // ── The stamped PDF, written before Save is tapped ──────────────────────────────────────────

  let outputs = $state.raw<Output[] | null>(null);

  /** For the lightbox: the pages as they'll be saved, stamped, once the PDF is written; as they came
   *  in until then. Each drawn large when it's shown; it opens on the page shown here. */
  function enlarged() {
    if (!opened) return null;
    const label = (i: number) => w('pageOf', { n: i + 1, total: infos.length });
    const pieces = outputs?.[0] ? resultPieces(outputs[0].blob, infos.length, label) : pagePieces(opened.doc, infos.map((_, i) => ({ index: i, label: label(i) })));
    return { pieces, index: current };
  }
  function open() {
    const what = enlarged();
    if (what) void show(what.pieces, what.index);
  }
  let writing = $state(false);
  let writeFailed = $state(false);

  $effect(() => {
    const bytes = opened?.bytes;
    const p = plan;
    const go = !!bytes && anything;
    const name = file?.name ?? 'stamped.pdf';
    const names = shared.names;
    outputs = null;
    writeFailed = false;
    writing = go;
    if (!go || !bytes) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const out = await stampPdf(bytes, p);
        if (cancelled) return;
        outputs = [{ blob: new Blob([out as BlobPart], { type: 'application/pdf' }), name: outName(name, 'stamped', 'pdf', names) }];
      } catch {
        if (!cancelled) writeFailed = true;
      }
      if (!cancelled) writing = false;
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  });

  const mark = $derived(shared.decimal);
  const nextItems = $derived(outputs?.length === 1 ? [{ file: new File([outputs[0].blob], outputs[0].name, { type: 'application/pdf' }) }] : null);
  const sample = $derived(numberText(3, 9, 'page', word));

  // A PDF dropped on the home, or handed on from another tool, goes straight in.
  const given = untrack(() => filesOf(items));
  if (given.length) void add(given);
</script>

<div class="cols">
  <div class="stack">
    {#if file && opened && info}
      <FileRow name={file.name} meta={`${w('count', { n: infos.length })} · ${formatBytes(file.size, mark)}`} onremove={close} />
      {#if infos.length > 1}
        <nav class="turn" aria-label={w('page')}>
          <button type="button" class="btn ic" disabled={current === 0} onclick={() => (current -= 1)} aria-label={w('prev')} title={w('prev')}><ChevronLeft aria-hidden="true" /></button>
          <select class="field" aria-label={w('page')} value={current} onchange={(e) => (current = Number(e.currentTarget.value))}>
            {#each infos as _, i (i)}<option value={i}>{w('pageOf', { n: i + 1, total: infos.length })}</option>{/each}
          </select>
          <button type="button" class="btn ic" disabled={current === infos.length - 1} onclick={() => (current += 1)} aria-label={w('next')} title={w('next')}><ChevronRight aria-hidden="true" /></button>
        </nav>
      {/if}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
      <figure class="page zoom" style:--ratio={info.width / info.height} aria-label={w('shownPage', { n: current + 1 })} onclick={open}>
        <Enlarge of={enlarged} />
        {#if viewUrl}<img src={viewUrl} alt="" draggable="false" />{:else if failedPage === current}<p class="note bad drawfail" role="alert">{w('drawFailed', { n: current + 1 })}</p>{/if}
        {#if shownOps}
          <svg viewBox={`0 0 ${info.width} ${info.height}`} aria-hidden="true">
            {#each shownOps.boxes as b, i (i)}
              <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="none" stroke={css(b.ink)} stroke-width={b.thickness} stroke-opacity={b.opacity} />
            {/each}
            {#each shownOps.texts as t, i (i)}
              <text
                x={t.x}
                y={t.y}
                font-size={t.size}
                font-weight={t.bold ? 700 : 400}
                fill={css(t.ink)}
                fill-opacity={t.opacity}
                transform={t.angle ? `rotate(${-t.angle} ${t.x} ${t.y})` : undefined}
                xml:space="preserve">{t.text}</text
              >
            {/each}
          </svg>
        {/if}
      </figure>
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
        <dt>{w('numbers')}</dt>
        <dd>
          <Check checked={o.numbers} label={w('pageNumbers')} onchange={(v) => (o.numbers = v)} />
          {#if o.numbers}<Spots value={o.spot} other={o.line ? o.lineSpot : null} label={w('where')} onchange={(v) => (o.spot = v)} />{/if}
        </dd>
      </div>
      {#if o.numbers}
        <div>
          <dt>{w('format')}</dt>
          <dd>
            <Seg
              label={w('format')}
              value={o.format}
              options={[
                { value: 'n', label: '3' },
                { value: 'of', label: '3 / 9' },
                { value: 'page', label: sample },
              ] as { value: NumberFormat; label: string }[]}
              onchange={(v) => (o.format = v)}
            />
          </dd>
        </div>
        <div>
          <dt>{w('start')}</dt>
          <dd>
            <NumIn value={o.start} label={w('startAt')} size="mid" width="120px" inputmode="numeric" oninput={(v) => (o.start = v)} />
            <Check checked={o.skipFirst} label={w('skipFirst')} hint={o.skipFirst ? w('skipHint', { n: start + 1 }) : undefined} onchange={(v) => (o.skipFirst = v)} />
          </dd>
        </div>
      {/if}
      <div>
        <dt>{w('stamp')}</dt>
        <dd>
          <Check checked={o.stamp} label={w('aStamp')} onchange={(v) => (o.stamp = v)} />
          {#if o.stamp}
            <Seg
              label={w('stamp')}
              value={o.kind}
              options={[
                { value: 'copy', label: w('copy') },
                { value: 'draft', label: w('draft') },
                { value: 'confidential', label: w('confidential') },
                { value: 'own', label: w('own') },
              ] as { value: StampKind; label: string }[]}
              onchange={(v) => (o.kind = v)}
            />
            {#if o.kind === 'own'}
              <input class="field" type="text" spellcheck="false" aria-label={w('ownText')} placeholder={w('ownText')} value={ownText} oninput={(e) => (ownText = e.currentTarget.value)} />
              {#if stampWords.dropped.length}<span class="note bad" role="status">{w('dropped', { chars: stampWords.dropped.join(' ') })}</span>{/if}
            {/if}
          {/if}
        </dd>
      </div>
      {#if o.stamp}
        <div>
          <dt>{w('place')}</dt>
          <dd>
            <Seg
              label={w('place')}
              value={o.place}
              options={[
                { value: 'across', label: w('across') },
                { value: 'corner', label: w('corner') },
              ] as { value: StampPlace; label: string }[]}
              onchange={(v) => (o.place = v)}
            />
          </dd>
        </div>
        <div>
          <dt>{w('ink')}</dt>
          <dd>
            <Seg
              label={w('ink')}
              value={o.ink}
              options={[
                { value: 'black', label: w('black') },
                { value: 'grey', label: w('grey') },
                { value: 'red', label: w('red') },
              ] as { value: Ink; label: string }[]}
              onchange={(v) => (o.ink = v)}
            />
          </dd>
        </div>
        <div>
          <dt>{w('opacity')}</dt>
          <dd>
            <Seg label={w('opacity')} value={o.opacity} options={OPACITIES.map((p) => ({ value: p as number, label: `${p} %` }))} onchange={(v) => (o.opacity = v)} />
          </dd>
        </div>
      {/if}
      <div>
        <dt>{w('line')}</dt>
        <dd>
          <Check checked={o.line} label={w('aLine')} onchange={(v) => (o.line = v)} />
          {#if o.line}
            <input class="field" type="text" spellcheck="false" aria-label={w('lineText')} placeholder={w('linePlaceholder')} value={lineText} oninput={(e) => (lineText = e.currentTarget.value)} />
            {#if lineWords.dropped.length}<span class="note bad" role="status">{w('dropped', { chars: lineWords.dropped.join(' ') })}</span>{/if}
            <Check checked={o.date} label={w('date', { date: today })} onchange={(v) => (o.date = v)} />
            <Spots value={o.lineSpot} other={o.numbers ? o.spot : null} label={w('lineWhere')} onchange={(v) => (o.lineSpot = v)} />
          {/if}
        </dd>
      </div>
      {#if opened}
        <div>
          <dt>{w('result')}</dt>
          <dd>
            {#if !anything}
              <span class="note">{w('nothing')}</span>
            {:else if outputs}
              <div class="big"><b>{formatBytes(outputs[0].blob.size, mark)}</b><span class="m">{w('onEvery', { n: infos.length })}</span></div>
              <span class="note">{outputs[0].name}</span>
            {:else if writeFailed}
              <span class="note bad" role="alert">{w('writeFailed')}</span>
            {:else if writing}
              <span class="note" aria-live="polite">{w('writing')}</span>
            {/if}
          </dd>
        </div>
      {/if}
    </dl>

    {#if opened}
      <SaveButton {outputs} busy={writing} tool={tool.id} />
      <NextTools items={nextItems} from={tool.id} prefer={['booklet', 'sign', 'arrange']} />
    {/if}
  </div>
</div>

<style>
  .drawfail {
    margin: 0;
    padding: 16px;
  }

  /* On the white page, so the paper's red, not the theme's (pale pink in dark mode). */
  .note.bad.drawfail {
    color: var(--paper-bad);
  }

  .turn {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 8px;
    align-items: center;
  }

  .turn select {
    min-height: 40px;
  }

  .ic {
    min-width: 40px;
    min-height: 40px;
    padding: 0;
  }

  /* The page as shown, as big as fits, with what goes on it drawn over it in points. */
  .page {
    position: relative;
    margin: 0 auto;
    width: min(100%, calc(min(72vh, 780px) * var(--ratio)));
    aspect-ratio: var(--ratio);
    background: var(--paper);
    outline: 1px solid var(--ink);
  }

  .zoom {
    cursor: zoom-in;
  }

  .page img,
  .page svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .page svg {
    overflow: hidden;
    font-family: Helvetica, Arial, sans-serif;
    pointer-events: none;
  }

  .field {
    width: 100%;
  }
</style>
