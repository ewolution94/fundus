<!--
  F-404 Redact a PDF: the pages one after another; black boxes drawn by dragging (mouse, pen, or a
  finger once "Draw with a finger" is on), moved, resized and removed, or found: a word, a name, an
  IBAN searched in the text (pdf.js), a box over every place it stands, each one to turn off. The
  result rebuilds every page with a box as a picture with the boxes burned in (pdf.js draws it, 150,
  200 or 300 dpi), so nothing under them survives; pages without one are copied as they are. The new
  file carries none of the old one's details. Written before Save is tapped.
-->
<script lang="ts">
  import { untrack, onDestroy, onMount, tick } from 'svelte';
  import { X, Undo2, SquarePlus } from '@lucide/svelte';
  import type { PDFDocument as LibDoc } from 'pdf-lib';
  import DropWell from '../../components/kit/DropWell.svelte';
  import FileRow from '../../components/kit/FileRow.svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import Check from '../../components/kit/Check.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import NextTools from '../../components/kit/NextTools.svelte';
  import Enlarge from '../../components/kit/Enlarge.svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { files as filesOf, type Item } from '../../lib/inbox.svelte.ts';
  import { formatBytes, outName } from '../../lib/files.ts';
  import type { Output } from '../../lib/save.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import { readPdf, problemOf, closePdf, pageInfos, drawPage, canvasBlob, release, breathe, Thumbs, nearView, type Opened, type PageInfo } from '../../lib/pdfpages.ts';
  import { pixelSize } from '../pdfimg/pdfimg.ts';
  import { pagePieces, resultPieces } from '../pdfimg/large.ts';
  import { joinRuns, findAll, findBoxes, snippet, dragBox, moveBox, resizeBox, pixelBox, DPIS, type Box, type Run, type Joined, type Viewport, type Measure, type Dpi } from './redact.ts';
  import { assemble, type Part } from './write.ts';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      drop: 'Drop a PDF here, or choose one',
      dropHint: 'Black out names, numbers, anything: for real.',
      another: 'Open another PDF',
      notPdf: '{name} isn’t a PDF.',
      locked: '{name} is locked with a password. Open it, save a copy without one, and try that.',
      broken: '{name} is damaged: this PDF can’t be read.',
      noChanges: '{name} is protected against changes, so it can’t be redacted here.',
      writeFailed: 'The redacted PDF couldn’t be written.',
      'count.one': '{n} page',
      'count.other': '{n} pages',
      find: 'Find',
      findLabel: 'Find in the PDF',
      findPlaceholder: 'A name, an IBAN, a date of birth',
      findHint: 'Case, accents and spaces don’t matter: every place it stands gets a box.',
      whole: 'Whole words only',
      wholeHint: 'Mustermann, but not Mustermannweg.',
      'found.one': '{n} found',
      'found.other': '{n} found',
      'covered.one': '{on} of {n} blacked out',
      'covered.other': '{on} of {n} blacked out',
      notFound: '“{q}” isn’t in the text.',
      noText: 'This PDF has no text to search, a scan perhaps: draw the boxes.',
      searchFailed: 'The search stopped on a page it couldn’t read: draw the boxes there.',
      searching: 'Searching page {n} of {total}…',
      removeTerm: 'Remove “{q}” and its boxes',
      onPage: 'Page {n}',
      pages: 'The pages',
      'boxes.one': '{n} box',
      'boxes.other': '{n} boxes',
      noBoxes: 'No boxes yet',
      undo: 'Undo',
      finger: 'Draw with a finger',
      fingerHint: 'Off: a finger scrolls.',
      addBox: 'Add a box',
      enlarge: 'Enlarge page {n}',
      pageOf: 'Page {n} of {total}',
      box: 'Box on page {n}: drag to move it, the corner resizes it; arrow keys move it, Alt and arrow keys resize it, Delete removes it',
      found: 'Found on page {n}',
      remove: 'Remove the box',
      resize: 'Resize',
      draw: 'Draw',
      drawHint: 'Drag across a page to draw a box. Drag a box to move it, its corner to resize it.',
      drawHintTouch: 'Tap Add a box, or turn on Draw with a finger and drag across a page.',
      resolution: 'Pictures',
      dpiHint: 'Pages with a box are rebuilt as pictures at this resolution.',
      result: 'Result',
      rebuilt: '{n} of {total} pages rebuilt as pictures',
      rebuilding: 'Rebuilding page {n} of {total}…',
      nothing: 'Find a word or draw a box first.',
      means: 'What it does',
      meansText: 'A page with a box becomes a picture of itself with the boxes burned in: nothing under them survives, and its text can’t be selected or searched anymore. Pages without a box stay as they are. The file’s details (title, author, dates), bookmarks, attachments and form fields go.',
      opening: 'Opening {name}…',
      cancel: 'Cancel',
      stopped: 'Stopped.',
      restart: 'Redact it',
    },
    de: {
      drop: 'PDF hier ablegen oder auswählen',
      dropHint: 'Namen, Nummern, alles schwärzen: wirklich.',
      another: 'Anderes PDF öffnen',
      notPdf: '{name} ist kein PDF.',
      locked: '{name} ist mit einem Passwort geschützt. Öffne es, speichere eine Kopie ohne und nimm die.',
      broken: '{name} ist beschädigt: Dieses PDF lässt sich nicht lesen.',
      noChanges: '{name} ist gegen Änderungen geschützt und lässt sich hier nicht schwärzen.',
      writeFailed: 'Das geschwärzte PDF ließ sich nicht schreiben.',
      'count.one': '{n} Seite',
      'count.other': '{n} Seiten',
      find: 'Suchen',
      findLabel: 'Im PDF suchen',
      findPlaceholder: 'Ein Name, eine IBAN, ein Geburtsdatum',
      findHint: 'Groß und klein, Akzente und Leerzeichen sind egal: Jede Fundstelle bekommt einen Balken.',
      whole: 'Nur ganze Wörter',
      wholeHint: 'Mustermann, aber nicht Mustermannweg.',
      'found.one': '{n} gefunden',
      'found.other': '{n} gefunden',
      'covered.one': '{on} von {n} geschwärzt',
      'covered.other': '{on} von {n} geschwärzt',
      notFound: '„{q}“ steht nicht im Text.',
      noText: 'Dieses PDF hat keinen Text zum Suchen, vielleicht ein Scan: Zieh die Balken selbst.',
      searchFailed: 'Die Suche blieb an einer Seite hängen, die sie nicht lesen konnte: Zieh die Balken dort selbst.',
      searching: 'Seite {n} von {total} wird durchsucht…',
      removeTerm: '„{q}“ und seine Balken entfernen',
      onPage: 'Seite {n}',
      pages: 'Die Seiten',
      'boxes.one': '{n} Balken',
      'boxes.other': '{n} Balken',
      noBoxes: 'Noch keine Balken',
      undo: 'Zurück',
      finger: 'Mit dem Finger zeichnen',
      fingerHint: 'Aus: Der Finger scrollt.',
      addBox: 'Balken dazu',
      enlarge: 'Seite {n} vergrößern',
      pageOf: 'Seite {n} von {total}',
      box: 'Balken auf Seite {n}: Ziehen verschiebt ihn, die Ecke ändert die Größe; Pfeiltasten verschieben, Alt und Pfeiltasten ändern die Größe, Entf entfernt',
      found: 'Fundstelle auf Seite {n}',
      remove: 'Balken entfernen',
      resize: 'Größe ändern',
      draw: 'Zeichnen',
      drawHint: 'Zieh über eine Seite, um einen Balken zu zeichnen. Zieh einen Balken, um ihn zu verschieben, seine Ecke für die Größe.',
      drawHintTouch: 'Tippe auf Balken dazu, oder schalte Mit dem Finger zeichnen ein und zieh über eine Seite.',
      resolution: 'Bilder',
      dpiHint: 'Seiten mit Balken werden in dieser Auflösung als Bild neu gebaut.',
      result: 'Ergebnis',
      rebuilt: '{n} von {total} Seiten als Bild neu gebaut',
      rebuilding: 'Seite {n} von {total} wird neu gebaut…',
      nothing: 'Such zuerst ein Wort oder zieh einen Balken.',
      means: 'Was passiert',
      meansText: 'Eine Seite mit Balken wird zum Bild ihrer selbst, die Balken eingebrannt: Nichts darunter bleibt, und ihr Text lässt sich nicht mehr markieren oder durchsuchen. Seiten ohne Balken bleiben, wie sie sind. Die Angaben der Datei (Titel, Autor, Daten), Lesezeichen, Anhänge und Formularfelder gehen.',
      opening: '{name} wird geöffnet…',
      cancel: 'Abbrechen',
      stopped: 'Abgebrochen.',
      restart: 'Schwärzen',
    },
  });

  // Whole words, the resolution and drawing with a finger are kept; the PDF, the words searched and
  // the boxes are not.
  const o = remember('redact', { whole: true, dpi: 200 as Dpi, finger: false });
  const touch = matchMedia('(hover: none)').matches;

  // ── The PDF ─────────────────────────────────────────────────────────────────────────────────

  let file = $state<File | null>(null);
  let opened = $state.raw<Opened | null>(null);
  let lib = $state.raw<LibDoc | null>(null);
  let infos = $state.raw<PageInfo[]>([]);
  let problem = $state<string | null>(null);
  /** The busy line while a file is read ("Opening letter.pdf…"), gone with the pages or a failure. */
  let opening = $state('');
  let opens = 0;
  let generation = $state(0);
  const thumbs = new Thumbs(1400);
  /** Each page's text, read once when a search needs it. */
  const texts = new Map<number, { runs: Run[]; joined: Joined; vp: Viewport }>();
  /** Rebuilt pages, by page, boxes and resolution: moving one box redraws one page. */
  const rendered = new Map<string, Part>();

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
    texts.clear();
    rendered.clear();
    file = null;
    opened = null;
    lib = null;
    infos = [];
    drawn = [];
    history = [];
    terms = [];
    active = null;
    notes = [];
  }

  let headHeight = $state(0);
  onMount(() => {
    headHeight = document.querySelector('header')?.getBoundingClientRect().height ?? 0;
  });

  // ── Finding ─────────────────────────────────────────────────────────────────────────────────

  interface Found {
    id: number;
    page: number;
    boxes: Box[];
    snippet: string;
    on: boolean;
  }
  interface Term {
    id: number;
    query: string;
    found: Found[];
  }

  let query = $state('');
  let terms = $state.raw<Term[]>([]);
  let searching = $state<string | null>(null);
  let notes = $state<string[]>([]);
  let nextId = 1;

  // Each run's share of its width, measured in the font pdf.js names (a generic family at worst).
  const measuring = document.createElement('canvas').getContext('2d')!;
  const measure: Measure = (text, run) => {
    measuring.font = `100px ${run.fontFamily || 'sans-serif'}`;
    return measuring.measureText(text).width;
  };

  async function textOf(index: number) {
    const known = texts.get(index);
    if (known) return known;
    const page = await opened!.doc.getPage(index + 1);
    const content = await page.getTextContent();
    const vp = page.getViewport({ scale: 1 });
    const runs: Run[] = [];
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const style = content.styles[item.fontName];
      runs.push({ str: item.str, transform: item.transform, width: item.width, height: item.height, hasEOL: item.hasEOL, ascent: style?.ascent, descent: style?.descent, fontFamily: style?.fontFamily });
    }
    const made = { runs, joined: joinRuns(runs), vp: { transform: vp.transform, width: vp.width, height: vp.height } };
    page.cleanup();
    texts.set(index, made);
    return made;
  }

  async function search(q: string, whole: boolean): Promise<Found[]> {
    const found: Found[] = [];
    for (let p = 0; p < infos.length; p++) {
      searching = w('searching', { n: p + 1, total: infos.length });
      const t = await textOf(p);
      for (const m of findAll(t.joined, q, whole)) {
        const boxes = findBoxes(t.runs, t.joined, m.from, m.to, t.vp, measure);
        if (boxes.length) found.push({ id: nextId++, page: p, boxes, snippet: snippet(t.joined, m.from, m.to), on: true });
      }
      if (p % 4 === 3) await breathe();
    }
    return found;
  }

  async function find() {
    const q = query.trim();
    if (!q || !opened || searching) return;
    notes = [];
    const gen = generation;
    try {
      const found = await search(q, o.whole);
      if (gen !== generation) return;
      terms = [...terms.filter((t) => t.query !== q), { id: nextId++, query: q, found }];
      if (!found.length) {
        const any = [...texts.values()].some((t) => t.runs.some((r) => r.str.trim()));
        notes = [any ? w('notFound', { q }) : w('noText')];
      }
      query = '';
    } catch {
      if (gen === generation) notes = [w('searchFailed')];
    } finally {
      searching = null;
    }
  }

  /** Whole words on or off: every word searched again. */
  async function setWhole(v: boolean) {
    o.whole = v;
    if (!terms.length || searching) return;
    const gen = generation;
    const again: Term[] = [];
    try {
      for (const t of terms) again.push({ ...t, found: await search(t.query, v) });
    } catch {
      if (gen === generation) notes = [w('searchFailed')];
      return;
    } finally {
      searching = null;
    }
    if (gen === generation) terms = again;
  }

  function toggle(termId: number, foundId: number, on: boolean) {
    terms = terms.map((t) => (t.id !== termId ? t : { ...t, found: t.found.map((f) => (f.id === foundId ? { ...f, on } : f)) }));
  }

  const removeTerm = (id: number) => (terms = terms.filter((t) => t.id !== id));

  // ── Drawn boxes ─────────────────────────────────────────────────────────────────────────────

  interface Drawn {
    id: number;
    page: number;
    box: Box;
  }

  let drawn = $state.raw<Drawn[]>([]);
  let history = $state.raw<Drawn[][]>([]);
  let active = $state<number | null>(null);
  let draft = $state.raw<{ page: number; box: Box } | null>(null);
  let pagesEl = $state<HTMLDivElement>();

  function commit(next: Drawn[], before: Drawn[] = drawn) {
    history = [...history.slice(-49), before];
    drawn = next;
  }

  function undo() {
    const last = history.at(-1);
    if (!last) return;
    history = history.slice(0, -1);
    drawn = last;
    if (active && !last.some((d) => d.id === active)) active = null;
  }

  async function focusBox(id: number) {
    await tick();
    pagesEl?.querySelector<HTMLElement>(`[data-box="${id}"]`)?.focus({ preventScroll: true });
  }

  function addBox(page: number) {
    const id = nextId++;
    commit([...drawn, { id, page, box: { x: 0.3, y: 0.45, w: 0.4, h: 0.04 } }]);
    active = id;
    void focusBox(id);
  }

  function removeBox(id: number) {
    commit(drawn.filter((d) => d.id !== id));
    if (active === id) active = null;
  }

  const setBox = (id: number, box: Box) => (drawn = drawn.map((d) => (d.id === id ? { ...d, box } : d)));

  // A drag on a page draws; on a box it moves it; on its corner it resizes it. From where things
  // were when the pointer went down plus the whole way it went since (never step by step).
  interface Gesture {
    kind: 'draw' | 'move' | 'resize';
    page: number;
    id: number;
    pointerId: number;
    rect: DOMRect;
    u: number;
    v: number;
    start: Box;
    before: Drawn[];
  }
  let gesture: Gesture | null = null;

  const at = (e: PointerEvent, rect: DOMRect) => ({ u: (e.clientX - rect.left) / rect.width, v: (e.clientY - rect.top) / rect.height });

  function listen() {
    addEventListener('pointermove', moved);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  }

  function unlisten() {
    removeEventListener('pointermove', moved);
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', up);
  }

  function downOnPage(e: PointerEvent, page: number) {
    if (gesture || e.button !== 0 || (e.pointerType === 'touch' && !o.finger)) return;
    e.preventDefault();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const p = at(e, rect);
    active = null;
    gesture = { kind: 'draw', page, id: 0, pointerId: e.pointerId, rect, u: p.u, v: p.v, start: { x: p.u, y: p.v, w: 0, h: 0 }, before: drawn };
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      // A made-up pointer: the window still hears it.
    }
    listen();
  }

  function downOnBox(e: PointerEvent, d: Drawn, kind: 'move' | 'resize') {
    if (gesture || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const paper = (e.currentTarget as HTMLElement).closest<HTMLElement>('.paper')!;
    const rect = paper.getBoundingClientRect();
    const p = at(e, rect);
    active = d.id;
    gesture = { kind, page: d.page, id: d.id, pointerId: e.pointerId, rect, u: p.u, v: p.v, start: d.box, before: drawn };
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      // A made-up pointer: the window still hears it.
    }
    (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-box]')?.focus({ preventScroll: true });
    listen();
  }

  function moved(e: PointerEvent) {
    const g = gesture;
    if (!g || e.pointerId !== g.pointerId) return;
    const p = at(e, g.rect);
    if (g.kind === 'draw') draft = { page: g.page, box: dragBox(g.u, g.v, p.u, p.v) };
    else if (g.kind === 'move') setBox(g.id, moveBox(g.start, p.u - g.u, p.v - g.v));
    else setBox(g.id, resizeBox(g.start, p.u - g.u, p.v - g.v));
  }

  function up(e: PointerEvent) {
    const g = gesture;
    if (!g || e.pointerId !== g.pointerId) return;
    gesture = null;
    unlisten();
    if (g.kind === 'draw') {
      const made = draft;
      draft = null;
      // A click, or a sliver, draws nothing.
      if (!made || made.box.w < 0.01 || made.box.h < 0.005) return;
      const id = nextId++;
      commit([...drawn, { id, page: g.page, box: made.box }], g.before);
      active = id;
      void focusBox(id);
    } else if (drawn !== g.before) {
      history = [...history.slice(-49), g.before];
    }
  }

  onDestroy(() => {
    unlisten();
    thumbs.destroy();
    closePdf(opened?.doc);
  });

  function keys(e: KeyboardEvent, d: Drawn) {
    const step = e.shiftKey ? 0.05 : 0.005;
    const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
    const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
    if (dx || dy) commit(drawn.map((x) => (x.id === d.id ? { ...x, box: e.altKey ? resizeBox(x.box, dx, dy) : moveBox(x.box, dx, dy) } : x)));
    else if (e.key === 'Delete' || e.key === 'Backspace') removeBox(d.id);
    else if (e.key === 'Escape') {
      active = null;
      (e.currentTarget as HTMLElement).blur();
    } else if ((e.key === 'z' || e.key === 'Z') && (e.metaKey || e.ctrlKey)) undo();
    else return;
    e.preventDefault();
  }

  // ── Every box, by page ──────────────────────────────────────────────────────────────────────

  const foundOn = $derived.by(() => {
    const by = new Map<number, Box[]>();
    for (const t of terms) for (const f of t.found) if (f.on) by.set(f.page, [...(by.get(f.page) ?? []), ...f.boxes]);
    return by;
  });
  const boxesOn = $derived.by(() => {
    const by = new Map<number, Box[]>();
    for (const [p, list] of foundOn) by.set(p, [...list]);
    for (const d of drawn) by.set(d.page, [...(by.get(d.page) ?? []), d.box]);
    return by;
  });
  const boxCount = $derived([...boxesOn.values()].reduce((n, l) => n + l.length, 0));

  // ── The redacted PDF, written before Save is tapped ─────────────────────────────────────────

  let outputs = $state.raw<Output[] | null>(null);

  /** For the lightbox: the pages as they'll be saved, blacked out, once the PDF is rebuilt; as they
   *  came in until then. Each drawn large when it's shown; it opens on page `p`. */
  function enlarged(p: number) {
    if (!opened) return null;
    const label = (i: number) => w('pageOf', { n: i + 1, total: infos.length });
    const pieces = outputs?.[0] ? resultPieces(outputs[0].blob, infos.length, label) : pagePieces(opened.doc, infos.map((_, i) => ({ index: i, label: label(i) })));
    return { pieces, index: p };
  }
  let writing = $state(false);
  let writeFailed = $state(false);
  let progress = $state<string | null>(null);

  async function rebuild(index: number, boxes: Box[], dpi: number): Promise<Part> {
    const key = `${generation}|${index}|${dpi}|${JSON.stringify(boxes)}`;
    const known = rendered.get(key);
    if (known) return known;
    const info = infos[index];
    const px = pixelSize(info.width, info.height, dpi);
    const page = await opened!.doc.getPage(index + 1);
    const canvas = await drawPage(page, px.width, px.height);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#000';
    for (const b of boxes) {
      const r = pixelBox(b, px.width, px.height);
      ctx.fillRect(r.x, r.y, r.w, r.h);
    }
    const blob = await canvasBlob(canvas, 'image/jpeg', 0.9);
    release(canvas);
    page.cleanup();
    const part: Part = { jpg: new Uint8Array(await blob.arrayBuffer()), width: info.width, height: info.height };
    // Only the latest boxes of each page are worth keeping.
    for (const k of [...rendered.keys()]) if (k.startsWith(`${generation}|${index}|`)) rendered.delete(k);
    rendered.set(key, part);
    return part;
  }

  /** What the redacted PDF depends on: Cancel stops the rebuild for these, and any change (a box,
   *  the resolution, another PDF) starts it again. The pages rebuilt so far are kept for it. */
  const jobKey = $derived(`${generation}|${o.dpi}|${shared.names}|${JSON.stringify([...boxesOn])}`);
  let stoppedAt = $state<string | null>(null);
  const stopped = $derived(stoppedAt !== null && stoppedAt === jobKey);

  function cancel() {
    stoppedAt = jobKey;
  }

  $effect(() => {
    const source = lib;
    const by = boxesOn;
    const dpi = o.dpi;
    const count = infos.length;
    const name = file?.name ?? 'redacted.pdf';
    const names = shared.names;
    // Not while a box is being dragged: once it's let go.
    const go = !!source && by.size > 0 && !stopped;
    outputs = null;
    writeFailed = false;
    writing = go;
    progress = null;
    if (!go || !source) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const parts: Part[] = [];
        const todo = [...by.keys()].sort((a, b) => a - b);
        for (let i = 0; i < count; i++) {
          const boxes = by.get(i);
          if (!boxes) {
            parts.push({ keep: i });
            continue;
          }
          progress = w('rebuilding', { n: todo.indexOf(i) + 1, total: todo.length });
          parts.push(await rebuild(i, boxes, dpi));
          if (cancelled) return;
          await breathe();
          if (cancelled) return;
        }
        const bytes = await assemble(source, parts);
        if (cancelled) return;
        outputs = [{ blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }), name: outName(name, 'redacted', 'pdf', names) }];
      } catch {
        if (!cancelled) writeFailed = true;
      }
      if (!cancelled) {
        writing = false;
        progress = null;
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  });

  const mark = $derived(shared.decimal);
  const nextItems = $derived(outputs?.length === 1 ? [{ file: new File([outputs[0].blob], outputs[0].name, { type: 'application/pdf' }) }] : null);
  const pct = (v: number) => `${v * 100}%`;

  // A PDF dropped on the home, or handed on from another tool, goes straight in.
  const given = untrack(() => filesOf(items));
  if (given.length) void add(given);
</script>

<div class="cols">
  <div class="stack">
    {#if file && opened}
      <FileRow name={file.name} meta={`${w('count', { n: infos.length })} · ${formatBytes(file.size, mark)}`} onremove={close} />

      <form
        class="find"
        onsubmit={(e) => {
          e.preventDefault();
          void find();
        }}
      >
        <input class="field" type="search" enterkeyhint="search" spellcheck="false" autocomplete="off" aria-label={w('findLabel')} placeholder={w('findPlaceholder')} value={query} oninput={(e) => (query = e.currentTarget.value)} />
        <button type="submit" class="btn ink" disabled={!query.trim() || !!searching}>{w('find')}</button>
      </form>
      <div class="opts">
        <Check checked={o.whole} label={w('whole')} hint={w('wholeHint')} onchange={(v) => void setWhole(v)} />
      </div>
      {#if searching}<p class="note" aria-live="polite">{searching}</p>{:else if !terms.length}<p class="note">{w('findHint')}</p>{/if}
      {#each notes as n (n)}<p class="note bad" role="status">{n}</p>{/each}

      {#each terms as t (t.id)}
        {@const on = t.found.filter((f) => f.on).length}
        <details class="term" open={t.found.length <= 6}>
          <summary>
            <b>“{t.query}”</b>
            <span class="m">{t.found.length ? w('covered', { n: t.found.length, on }) : w('found', { n: 0 })}</span>
            <button type="button" class="x" aria-label={w('removeTerm', { q: t.query })} title={w('removeTerm', { q: t.query })} onclick={(e) => { e.preventDefault(); removeTerm(t.id); }}><X aria-hidden="true" /></button>
          </summary>
          <div class="hits">
            {#each t.found as f (f.id)}
              <Check checked={f.on} label={w('onPage', { n: f.page + 1 })} hint={f.snippet} onchange={(v) => toggle(t.id, f.id, v)} />
            {/each}
          </div>
        </details>
      {/each}

      <div class="tools" style:top={`${headHeight}px`}>
        <span class="m count" aria-live="polite">{boxCount ? w('boxes', { n: boxCount }) : w('noBoxes')}</span>
        {#if touch}<Check checked={o.finger} label={w('finger')} hint={w('fingerHint')} onchange={(v) => (o.finger = v)} />{/if}
        <button type="button" class="btn ic" disabled={!history.length} onclick={undo} aria-label={w('undo')} title={w('undo')}><Undo2 aria-hidden="true" /></button>
      </div>

      <div class="pages" bind:this={pagesEl} aria-label={w('pages')} role="group">
        {#each infos as info, p (`${generation}:${p}`)}
          {@const url = thumbs.url(`${generation}:${p}`)}
          <section class="pg">
            <div class="pghead">
              <span class="m">{w('pageOf', { n: p + 1, total: infos.length })}</span>
              <span class="pgacts">
                <button type="button" class="btn small" onclick={() => addBox(p)}><SquarePlus aria-hidden="true" />{w('addBox')}</button>
                <Enlarge inline label={w('enlarge', { n: p + 1 })} of={() => enlarged(p)} />
              </span>
            </div>
            <!-- Drawing is the pointer's; the keyboard adds a box with the button above. -->
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div
              class="paper"
              class:finger={o.finger}
              style:--ratio={info.width / info.height}
              use:nearView={() => {
                if (opened) thumbs.want(`${generation}:${p}`, opened.doc, p);
              }}
              onpointerdown={(e) => downOnPage(e, p)}
            >
              {#if url}<img src={url} alt="" draggable="false" />{/if}
              {#each foundOn.get(p) ?? [] as b, i (i)}
                <span class="bar found" title={w('found', { n: p + 1 })} style:left={pct(b.x)} style:top={pct(b.y)} style:width={pct(b.w)} style:height={pct(b.h)}></span>
              {/each}
              {#each drawn.filter((d) => d.page === p) as d (d.id)}
                <div
                  class="bar box"
                  class:on={active === d.id}
                  data-box={d.id}
                  role="button"
                  tabindex="0"
                  aria-label={w('box', { n: p + 1 })}
                  style:left={pct(d.box.x)}
                  style:top={pct(d.box.y)}
                  style:width={pct(d.box.w)}
                  style:height={pct(d.box.h)}
                  onpointerdown={(e) => downOnBox(e, d, 'move')}
                  onkeydown={(e) => keys(e, d)}
                  onfocus={() => (active = d.id)}
                >
                  {#if active === d.id}
                    <button type="button" class="del" aria-label={w('remove')} title={w('remove')} onpointerdown={(e) => e.stopPropagation()} onclick={() => removeBox(d.id)}><X aria-hidden="true" /></button>
                    <span class="corner" aria-hidden="true" title={w('resize')} onpointerdown={(e) => downOnBox(e, d, 'resize')}></span>
                  {/if}
                </div>
              {/each}
              {#if draft && draft.page === p}
                <span class="bar draft" style:left={pct(draft.box.x)} style:top={pct(draft.box.y)} style:width={pct(draft.box.w)} style:height={pct(draft.box.h)}></span>
              {/if}
            </div>
          </section>
        {/each}
      </div>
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
        <dt>{w('draw')}</dt>
        <dd><span class="note">{touch ? w('drawHintTouch') : w('drawHint')}</span></dd>
      </div>
      <div>
        <dt>{w('resolution')}</dt>
        <dd>
          <Seg label={w('resolution')} value={o.dpi} options={DPIS.map((d) => ({ value: d as Dpi, label: `${d} dpi` }))} onchange={(v) => (o.dpi = v)} />
          <span class="note">{w('dpiHint')}</span>
        </dd>
      </div>
      {#if opened}
        <div>
          <dt>{w('result')}</dt>
          <dd>
            {#if !boxesOn.size}
              <span class="note">{w('nothing')}</span>
            {:else if outputs}
              <div class="big"><b>{formatBytes(outputs[0].blob.size, mark)}</b><s>{formatBytes(file?.size ?? 0, mark)}</s></div>
              <span class="note">{w('rebuilt', { n: boxesOn.size, total: infos.length })}</span>
            {:else if writeFailed}
              <span class="note bad" role="alert">{w('writeFailed')}</span>
            {:else if stopped}
              <span class="note">{w('stopped')}</span>
              <button type="button" class="btn small" onclick={() => (stoppedAt = null)}>{w('restart')}</button>
            {:else if writing}
              <span class="note" aria-live="polite">{progress ?? w('rebuilding', { n: 1, total: boxesOn.size })}</span>
              <button type="button" class="btn small" onclick={cancel}>{w('cancel')}</button>
            {/if}
          </dd>
        </div>
      {/if}
      <div>
        <dt>{w('means')}</dt>
        <dd><p class="note means">{w('meansText')}</p></dd>
      </div>
    </dl>

    {#if opened}
      <SaveButton {outputs} busy={writing} tool={tool.id} />
      <NextTools items={nextItems} from={tool.id} prefer={['pdfstamp', 'pdfshrink', 'sign']} />
    {/if}
  </div>
</div>

<style>
  /* The focus scrolls clear of the sticky row too, not only of the app's header (app.css). */
  :global(html):has(.tools) {
    scroll-padding-top: calc(env(safe-area-inset-top, 0px) + 78px + 56px + 12px);
  }
  :global(html):has(.tools:focus-within) {
    scroll-padding-top: 0;
  }

  .find {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 8px;
  }

  .find .btn {
    min-height: 44px;
  }

  .opts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 18px;
  }

  .term {
    border-top: 1.5px solid var(--ink);
  }

  .term summary {
    display: flex;
    align-items: center;
    gap: 6px 10px;
    flex-wrap: wrap;
    min-height: 44px;
    cursor: pointer;
  }

  .term summary b {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .term summary .m {
    color: var(--ink-2);
  }

  .x {
    margin-left: auto;
    width: 40px;
    height: 40px;
    display: grid;
    place-items: center;
    border: 0;
    background: none;
    color: var(--ink-2);
  }

  .x :global(svg) {
    width: 18px;
    height: 18px;
  }

  .hits {
    display: grid;
    gap: 6px;
    padding: 2px 0 10px;
  }

  .hits :global(small) {
    overflow-wrap: anywhere;
  }

  /* The count, the finger switch and Undo stick under the app's header while the pages scroll past. */
  .tools {
    position: sticky;
    z-index: 3;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    padding: 8px 0;
    background: var(--bg);
    border-bottom: 1.5px solid var(--ink);
  }

  .count {
    flex: 1 1 auto;
    min-width: 0;
    color: var(--ink-2);
  }

  .ic {
    min-width: 40px;
    min-height: 40px;
    padding: 0;
  }

  /* The pages, one after another. A box's corner may reach past a page's edge: clipped sideways only. */
  .pages {
    display: grid;
    gap: 22px;
    overflow-x: clip;
  }

  .pg {
    display: grid;
    gap: 6px;
    min-width: 0;
  }

  .pghead {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .pgacts {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .pghead .m {
    color: var(--ink-2);
  }

  .pghead .btn {
    min-height: 40px;
  }

  /* The page as shown, as paper: boxes are placed on it in fractions of it. */
  .paper {
    position: relative;
    width: 100%;
    aspect-ratio: var(--ratio);
    background: var(--paper);
    outline: 1px solid var(--ink);
    cursor: crosshair;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }

  .paper.finger {
    touch-action: none;
  }

  .paper img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }

  /* The bars are ink on paper, whatever the theme. */
  .bar {
    position: absolute;
    background: #000;
  }

  .found {
    pointer-events: none;
  }

  .draft {
    background: rgb(0 0 0 / 0.6);
    outline: 1px dashed #000;
    pointer-events: none;
  }

  .box {
    cursor: move;
    touch-action: none;
    outline-offset: 2px;
  }

  /* The chosen box lets what's under it show, to line it up; the saved PDF has it solid. */
  .box.on {
    background: rgb(0 0 0 / 0.55);
    outline: 1.5px dashed var(--paper-ink);
  }

  .box:focus-visible {
    outline: 2px solid var(--paper-ink);
  }

  .del {
    position: absolute;
    right: 0;
    bottom: calc(100% + 6px);
    width: 32px;
    height: 32px;
    display: grid;
    place-items: center;
    background: var(--paper);
    color: var(--paper-ink);
    border: 1.5px solid var(--paper-ink);
  }

  .del :global(svg) {
    width: 16px;
    height: 16px;
  }

  .corner {
    position: absolute;
    right: -16px;
    bottom: -16px;
    width: 32px;
    height: 32px;
    touch-action: none;
    cursor: nwse-resize;
  }

  .corner::after {
    content: '';
    position: absolute;
    left: 11px;
    top: 11px;
    width: 10px;
    height: 10px;
    background: var(--paper);
    border: 1.5px solid var(--paper-ink);
  }

  .means {
    margin: 0;
  }
</style>
