<!--
  F-206 Booklet: a PDF's pages put on sheets for printing. A booklet (saddle stitch: padded with
  blanks to a multiple of four, two to a side of a landscape sheet, printed on both sides and flipped
  on the short edge, folded and stapled), or 2 or 4 to a sheet in reading order. A4 or Letter (the
  shared Page size). Every page goes in as itself (pdf-lib embeds it, its text stays text). The sheets
  are shown with the pages on them, and written before Save is tapped.
-->
<script lang="ts">
  import { untrack, onDestroy } from 'svelte';
  import DropWell from '../../components/kit/DropWell.svelte';
  import FileRow from '../../components/kit/FileRow.svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import Check from '../../components/kit/Check.svelte';
  import SharedNote from '../../components/kit/SharedNote.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import NextTools from '../../components/kit/NextTools.svelte';
  import Enlarge from '../../components/kit/Enlarge.svelte';
  import { show } from '../../lib/lightbox.svelte.ts';
  import { resultPieces } from '../pdfimg/large.ts';
  import type { PDFDocument as LibDoc } from 'pdf-lib';
  import { words } from '../../lib/i18n.svelte.ts';
  import { shared, setShared } from '../../lib/settings.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { files as filesOf, type Item } from '../../lib/inbox.svelte.ts';
  import { formatBytes, outName } from '../../lib/files.ts';
  import type { Output } from '../../lib/save.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import { readPdf, problemOf, closePdf, pageInfos, Thumbs, nearView, type Opened, type PageInfo } from '../../lib/pdfpages.ts';
  import { sidesFor, sheetSize, counts, SUFFIX, type Mode, type Paper } from './booklet.ts';
  import { writeBooklet } from './write.ts';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      drop: 'Drop a PDF here, or choose one',
      dropHint: 'Its pages are put in order for printing.',
      another: 'Open another PDF',
      notPdf: '{name} isn’t a PDF.',
      locked: '{name} is locked with a password. Open it, save a copy without one, and try that.',
      broken: '{name} is damaged: this PDF can’t be read.',
      noChanges: '{name} is protected against changes, so its pages can’t go into a new PDF.',
      writeFailed: 'The sheets couldn’t be written.',
      'count.one': '{n} page',
      'count.other': '{n} pages',
      layout: 'Layout',
      booklet: 'Booklet',
      two: '2 per sheet',
      four: '4 per sheet',
      bookletHint: 'Folded in the middle: A5 from A4.',
      bookletHintLetter: 'Folded in the middle: half Letter.',
      upHint: 'In reading order, to cut apart or to save paper.',
      paper: 'Paper',
      nowPage: 'Every tool now makes {size} pages',
      cover: 'Back',
      lastOnBack: 'Keep the last page on the back',
      lastOnBackHint: 'The blank pages go in before it.',
      marks: 'Marks',
      foldMarks: 'Fold marks',
      cutMarks: 'Cut marks',
      foldHint: 'Short dashes at the edges, where to fold.',
      cutHint: 'Short lines at the edges, where to cut.',
      result: 'Result',
      'sheets.one': '{n} sheet',
      'sheets.other': '{n} sheets',
      'sides.one': '{n} side to print',
      'sides.other': '{n} sides to print',
      'blanks.one': '{n} blank page added',
      'blanks.other': '{n} blank pages added',
      print: 'Print',
      printBooklet: 'Double-sided, flip on the short edge, at actual size (100 %). Keep the sheets in order, fold them in the middle together and staple on the fold.',
      printUp: 'At actual size (100 %).',
      cutAlong: 'Then cut along the marks.',
      board: 'The sheets',
      front: 'Sheet {n}, front',
      back: 'Sheet {n}, back',
      side: 'Sheet {n}',
      blank: 'Blank',
      cell: 'Page {n}',
      writing: 'Writing the sheets…',
      opening: 'Opening {name}…',
    },
    de: {
      drop: 'PDF hier ablegen oder auswählen',
      dropHint: 'Seine Seiten werden zum Drucken sortiert.',
      another: 'Anderes PDF öffnen',
      notPdf: '{name} ist kein PDF.',
      locked: '{name} ist mit einem Passwort geschützt. Öffne es, speichere eine Kopie ohne und nimm die.',
      broken: '{name} ist beschädigt: Dieses PDF lässt sich nicht lesen.',
      noChanges: '{name} ist gegen Änderungen geschützt, seine Seiten können in kein neues PDF.',
      writeFailed: 'Die Blätter ließen sich nicht schreiben.',
      'count.one': '{n} Seite',
      'count.other': '{n} Seiten',
      layout: 'Anordnung',
      booklet: 'Broschüre',
      two: '2 pro Blatt',
      four: '4 pro Blatt',
      bookletHint: 'In der Mitte gefalzt: A5 aus A4.',
      bookletHintLetter: 'In der Mitte gefalzt: halbes Letter.',
      upHint: 'In Lesereihenfolge, zum Zerschneiden oder um Papier zu sparen.',
      paper: 'Papier',
      nowPage: 'Jedes Werkzeug macht jetzt {size}-Seiten',
      cover: 'Hinten',
      lastOnBack: 'Letzte Seite hinten lassen',
      lastOnBackHint: 'Die leeren Seiten kommen davor.',
      marks: 'Marken',
      foldMarks: 'Falzmarken',
      cutMarks: 'Schnittmarken',
      foldHint: 'Kurze Striche am Rand, wo gefalzt wird.',
      cutHint: 'Kurze Striche am Rand, wo geschnitten wird.',
      result: 'Ergebnis',
      'sheets.one': '{n} Blatt',
      'sheets.other': '{n} Blätter',
      'sides.one': '{n} Seite zu drucken',
      'sides.other': '{n} Seiten zu drucken',
      'blanks.one': '{n} leere Seite dazu',
      'blanks.other': '{n} leere Seiten dazu',
      print: 'Drucken',
      printBooklet: 'Beidseitig, an der kurzen Kante wenden, in Originalgröße (100 %). Die Blätter in ihrer Reihenfolge lassen, zusammen in der Mitte falzen und im Falz heften.',
      printUp: 'In Originalgröße (100 %).',
      cutAlong: 'Dann an den Marken schneiden.',
      board: 'Die Blätter',
      front: 'Blatt {n}, vorn',
      back: 'Blatt {n}, hinten',
      side: 'Blatt {n}',
      blank: 'Leer',
      cell: 'Seite {n}',
      writing: 'Die Blätter werden geschrieben…',
      opening: '{name} wird geöffnet…',
    },
  });

  // The layout, the back cover and the marks are kept; the PDF is not.
  const o = remember('booklet', { mode: 'booklet' as Mode, lastOnBack: false, marks: false });

  let file = $state<File | null>(null);
  let opened = $state.raw<Opened | null>(null);
  let lib = $state.raw<LibDoc | null>(null);
  let infos = $state.raw<PageInfo[]>([]);
  let problem = $state<string | null>(null);
  /** The busy line while a file is read ("Opening letter.pdf…"), gone with the sheets or a failure. */
  let opening = $state('');
  let opens = 0;
  const thumbs = new Thumbs(360);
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
    let loaded: LibDoc | null = null;
    try {
      loaded = await PDFDocument.load(next.bytes, { ignoreEncryption: true, updateMetadata: false });
    } catch {
      // Damaged in a way pdf.js forgives and pdf-lib doesn't.
    }
    if (!loaded || loaded.isEncrypted) {
      closePdf(next.doc);
      problem = w(loaded ? 'noChanges' : 'broken', { name: f.name });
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
    lib = loaded;
    infos = pages.slice(0, loaded.getPageCount());
  }

  function close() {
    thumbs.drop(`${generation}:`);
    closePdf(opened?.doc);
    file = null;
    opened = null;
    lib = null;
    infos = [];
  }

  onDestroy(() => {
    thumbs.destroy();
    closePdf(opened?.doc);
  });

  const paper = $derived<Paper>(shared.pageSize);
  const paperName = (p: Paper) => (p === 'a4' ? 'A4' : 'Letter');
  const sides = $derived(sidesFor(o.mode, infos.length, o.lastOnBack));
  const sheet = $derived(sheetSize(o.mode, paper));
  const tally = $derived(counts(o.mode, infos.length, o.lastOnBack));
  const thumbKey = (n: number) => `${generation}:${n}`;

  /** For the lightbox: the sides as they'll be printed, from the PDF written, each drawn large when
   *  it's shown; it opens on side `i`. */
  function enlarged(i = 0) {
    if (!outputs?.[0]) return null;
    return { pieces: resultPieces(outputs[0].blob, sides.length, sideLabel), index: i };
  }
  function open(i: number) {
    const what = enlarged(i);
    if (what) void show(what.pieces, what.index);
  }

  function sideLabel(i: number) {
    if (o.mode !== 'booklet') return w('side', { n: i + 1 });
    return w(i % 2 ? 'back' : 'front', { n: Math.floor(i / 2) + 1 });
  }

  // ── The sheets, written before Save is tapped ───────────────────────────────────────────────

  let outputs = $state.raw<Output[] | null>(null);
  let writing = $state(false);
  let writeFailed = $state(false);

  $effect(() => {
    const doc = lib;
    const options = { mode: o.mode, paper, lastOnBack: o.lastOnBack, marks: o.marks };
    const name = file?.name ?? 'pages.pdf';
    const names = shared.names;
    outputs = null;
    writeFailed = false;
    writing = !!doc;
    if (!doc) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const bytes = await writeBooklet(doc, options);
        if (cancelled) return;
        outputs = [{ blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }), name: outName(name, SUFFIX[options.mode], 'pdf', names) }];
      } catch {
        if (!cancelled) writeFailed = true;
      }
      if (!cancelled) writing = false;
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  });

  const mark = $derived(shared.decimal);
  const nextItems = $derived(outputs?.length === 1 ? [{ file: new File([outputs[0].blob], outputs[0].name, { type: 'application/pdf' }) }] : null);

  // A PDF dropped on the home, or handed on from another tool, goes straight in.
  const given = untrack(() => filesOf(items));
  if (given.length) void add(given);
</script>

<div class="cols">
  <div class="stack">
    {#if file && opened}
      <FileRow name={file.name} meta={`${w('count', { n: infos.length })} · ${formatBytes(file.size, mark)}`} onremove={close} />
      <div class="head">
        <h2 class="h">{w('board')}<em>{w('sheets', { n: tally.sheets })}</em></h2>
        {#if outputs}<Enlarge inline of={() => enlarged()} />{/if}
      </div>
      <ol class="sides" class:four={o.mode === 'four'}>
        {#each sides as side, i (`${o.mode}:${i}`)}
          <li>
            <figure>
              <!-- A side opens large with a click once the sheets are written (Enlarge above for the keyboard). -->
              <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
              <div class="side" class:zoom={!!outputs} class:up={o.mode === 'four'} class:fold={o.mode === 'booklet'} style:--ratio={sheet[0] / sheet[1]} onclick={() => open(i)}>
                {#each side as n, k (k)}
                  {@const url = n ? thumbs.url(thumbKey(n)) : undefined}
                  <div
                    class="cell"
                    use:nearView={() => {
                      if (n && opened) thumbs.want(thumbKey(n), opened.doc, n - 1);
                    }}
                  >
                    {#if n}
                      {#if url}<img src={url} alt={w('cell', { n })} draggable="false" />{:else}<span class="paper" style:--r={infos[n - 1] ? infos[n - 1].width / infos[n - 1].height : 0.7}></span>{/if}
                      <span class="m num" class:hl={n === 1}>{n}</span>
                    {:else}
                      <span class="m none">{w('blank')}</span>
                    {/if}
                  </div>
                {/each}
              </div>
              <figcaption class="m">{sideLabel(i)}</figcaption>
            </figure>
          </li>
        {/each}
      </ol>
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
        <dt>{w('layout')}</dt>
        <dd>
          <Seg
            large
            label={w('layout')}
            value={o.mode}
            options={[
              { value: 'booklet', label: w('booklet') },
              { value: 'two', label: w('two') },
              { value: 'four', label: w('four') },
            ] as { value: Mode; label: string }[]}
            onchange={(v) => (o.mode = v)}
          />
          <span class="note">{o.mode === 'booklet' ? w(paper === 'a4' ? 'bookletHint' : 'bookletHintLetter') : w('upHint')}</span>
        </dd>
      </div>
      <div>
        <dt>{w('paper')}</dt>
        <dd>
          <Seg
            label={w('paper')}
            value={paper}
            options={[
              { value: 'a4', label: 'A4' },
              { value: 'letter', label: 'Letter' },
            ] as { value: Paper; label: string }[]}
            onchange={(v) => setShared('pageSize', v, w('nowPage', { size: paperName(v) }))}
          />
          <SharedNote chip="pdf" />
        </dd>
      </div>
      {#if o.mode === 'booklet'}
        <div>
          <dt>{w('cover')}</dt>
          <dd><Check checked={o.lastOnBack} label={w('lastOnBack')} hint={w('lastOnBackHint')} onchange={(v) => (o.lastOnBack = v)} /></dd>
        </div>
      {/if}
      <div>
        <dt>{w('marks')}</dt>
        <dd>
          <Check
            checked={o.marks}
            label={o.mode === 'booklet' ? w('foldMarks') : w('cutMarks')}
            hint={o.mode === 'booklet' ? w('foldHint') : w('cutHint')}
            onchange={(v) => (o.marks = v)}
          />
        </dd>
      </div>
      {#if opened}
        <div>
          <dt>{w('result')}</dt>
          <dd>
            {#if outputs}
              <div class="big"><b>{w('sheets', { n: tally.sheets })}</b><span class="m">{formatBytes(outputs[0].blob.size, mark)}</span></div>
              <span class="note">{w('sides', { n: tally.sides })}{tally.blanks ? ` · ${w('blanks', { n: tally.blanks })}` : ''}</span>
            {:else if writeFailed}
              <span class="note bad" role="alert">{w('writeFailed')}</span>
            {:else if writing}
              <span class="note" aria-live="polite">{w('writing')}</span>
            {/if}
          </dd>
        </div>
      {/if}
      <div>
        <dt>{w('print')}</dt>
        <dd><p class="note print">{o.mode === 'booklet' ? w('printBooklet') : `${w('printUp')}${o.marks ? ` ${w('cutAlong')}` : ''}`}</p></dd>
      </div>
    </dl>

    {#if opened}
      <SaveButton {outputs} busy={writing} tool={tool.id} />
      <NextTools items={nextItems} from={tool.id} prefer={['pdfstamp', 'arrange']} />
    {/if}
  </div>
</div>

<style>
  .head {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .head .h {
    flex: 1;
    min-width: 0;
  }

  .zoom {
    cursor: zoom-in;
  }

  .sides {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    /* Two a row: a booklet's front and back side by side. */
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 18px 12px;
  }

  .sides.four {
    grid-template-columns: repeat(auto-fill, minmax(min(46%, 140px), 1fr));
  }

  figure {
    margin: 0;
    display: grid;
    gap: 6px;
    min-width: 0;
  }

  figcaption {
    color: var(--ink-2);
  }

  /* A side of a sheet, as paper: its cells side by side, or two by two. */
  .side {
    position: relative;
    aspect-ratio: var(--ratio);
    display: grid;
    grid-template-columns: 1fr 1fr;
    grid-template-rows: minmax(0, 1fr);
    background: var(--paper);
    outline: 1px solid var(--ink);
  }

  .side.up {
    grid-template-rows: minmax(0, 1fr) minmax(0, 1fr);
  }

  .side::after {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 50%;
    border-left: 1px solid var(--paper-rule);
  }

  .side.fold::after {
    border-left-style: dashed;
    border-left-color: var(--paper-mute);
  }

  .side.up::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 50%;
    border-top: 1px solid var(--paper-rule);
  }

  .cell {
    position: relative;
    display: grid;
    place-items: center;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }

  .cell img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    pointer-events: none;
  }

  .paper {
    width: 100%;
    max-height: 100%;
    aspect-ratio: var(--r);
    background: var(--paper-sunk);
  }

  .num {
    position: absolute;
    left: 4px;
    bottom: 4px;
    padding: 0 4px;
    background: var(--card);
    color: var(--ink);
    outline: 1px solid var(--rule);
  }

  .num.hl {
    background: var(--mark);
    color: var(--mark-ink);
    outline-color: var(--mark);
  }

  .none {
    color: var(--paper-mute);
    text-transform: uppercase;
  }

  .print {
    margin: 0;
  }
</style>
