<!--
  F-111 Remove background: ormbg (shared/models.mjs) in ONNX Runtime's worker finds the subject in
  the photo squeezed to 1024 × 1024 (about 1.6 s on four threads); its mask, scaled up smoothly, is
  the cut-out's alpha. A brush fixes what the model got wrong, painted on the mask at the photo's own
  size (Brush.svelte; undo per stroke). Three results: a PNG with transparency, the subject on a
  colour (saved in the shared Photo format), or a sticker (a white edge around it, cropped,
  transparent). Several photos go one after the other, a tap on a row showing that one in the editor;
  Cancel stops the model (Go on picks up), keeping the photos. Photos over 4096 px are cut out at 4096.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Undo2, RotateCcw } from '@lucide/svelte';
  import DropWell from '../../components/kit/DropWell.svelte';
  import FileRow from '../../components/kit/FileRow.svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import SharedNote from '../../components/kit/SharedNote.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import NextTools from '../../components/kit/NextTools.svelte';
  import Download from '../../components/kit/Download.svelte';
  import ColourIn from '../../components/kit/ColourIn.svelte';
  import Enlarge from '../../components/kit/Enlarge.svelte';
  import Brush from './Brush.svelte';
  import { words, t } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { openSettings } from '../../components/settings/sections.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { files as filesOf, type Item } from '../../lib/inbox.svelte.ts';
  import { decode, draw, encode, canEncode, preview, isPhoto, extOf, fit, makeCanvas, targetType } from '../../lib/images.ts';
  import { formatBytes, kindOf, outName, type Kind } from '../../lib/files.ts';
  import { formatNumber } from '../../lib/numbers.ts';
  import { openModel, planar, type Model } from '../../lib/onnx.ts';
  import type { Output } from '../../lib/save.ts';
  import { show, type Piece } from '../../lib/lightbox.svelte.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import { eachFile } from './each.svelte.ts';
  import { SIDE, CAP, BRUSH, GROUNDS, SUFFIX, workSize, levels, bbox, hex, type BrushMode, type Result, type Stroke } from './cutout.ts';
  import { alphaCanvas, maskAt, cut, onColour, sticker, release, type AnyCanvas } from './render.ts';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const MODEL = '/models/ormbg-fp16-06e4236d.onnx';

  const w = words({
    en: {
      drop: 'Drop photos here, or choose them',
      dropHint: 'JPG, HEIC, PNG, WebP. Several at once, one after the other.',
      add: 'Add photos',
      result: 'Result',
      make: 'Make',
      transparent: 'Transparent',
      colour: 'On a colour',
      sticker: 'Sticker',
      transparentHint: 'A PNG: see-through where the background was.',
      colourHint: 'The subject on a colour, in your photo format.',
      stickerHint: 'A white edge around the subject, cropped, on transparency.',
      ground: 'Colour',
      own: 'Own',
      ownLabel: 'Your own colour',
      white: 'White',
      paper: 'Light grey',
      black: 'Black',
      brush: 'Brush',
      remove: 'Remove',
      keep: 'Keep',
      size: 'Size',
      undo: 'Undo',
      startOver: 'Start over',
      strokes: '{n} strokes',
      oneStroke: '1 stroke',
      noStrokes: 'No strokes yet',
      editor: 'The cut-out of {name}, with a brush to fix it',
      saves: 'Saves',
      png: 'PNG with transparency',
      quality: 'quality {q}',
      without: 'without place, camera, time',
      with: 'with place, camera, time',
      change: 'Change',
      starting: 'Starting the model…',
      finding: 'Finding the subject in {name}… about 2 s',
      making: 'Cutting it out…',
      findingShort: 'Finding the subject…',
      reading: 'Reading the photo…',
      waiting: 'Waiting',
      found: 'Found in {s} s on {threads} threads',
      foundOne: 'Found in {s} s on 1 thread',
      capped: 'Over {cap} px: cut out at {size}.',
      nothing: 'No subject found: paint it in with Keep.',
      noSticker: 'No subject to put an edge around: paint it in with Keep.',
      notPhoto: '{name} isn’t a photo this browser can open.',
      failed: 'Couldn’t cut out {name}.',
      showName: 'Show {name}',
      cancel: 'Cancel',
      stopped: 'Stopped.',
      goOn: 'Go on',
      noWebp: 'This browser can’t write WebP (Safari): it saves JPG.',
      before: 'Before · {name}',
      after: 'After · {name}',
    },
    de: {
      drop: 'Fotos hier ablegen oder auswählen',
      dropHint: 'JPG, HEIC, PNG, WebP. Mehrere auf einmal, eins nach dem anderen.',
      add: 'Fotos dazu',
      result: 'Ergebnis',
      make: 'Machen',
      transparent: 'Transparent',
      colour: 'Auf einer Farbe',
      sticker: 'Sticker',
      transparentHint: 'Ein PNG: durchsichtig, wo der Hintergrund war.',
      colourHint: 'Das Motiv auf einer Farbe, in deinem Foto-Format.',
      stickerHint: 'Ein weißer Rand um das Motiv, zugeschnitten, auf Transparenz.',
      ground: 'Farbe',
      own: 'Eigene',
      ownLabel: 'Deine eigene Farbe',
      white: 'Weiß',
      paper: 'Hellgrau',
      black: 'Schwarz',
      brush: 'Pinsel',
      remove: 'Entfernen',
      keep: 'Behalten',
      size: 'Größe',
      undo: 'Rückgängig',
      startOver: 'Von vorn',
      strokes: '{n} Striche',
      oneStroke: '1 Strich',
      noStrokes: 'Noch keine Striche',
      editor: 'Das Freigestellte von {name}, mit einem Pinsel zum Korrigieren',
      saves: 'Speichert',
      png: 'PNG mit Transparenz',
      quality: 'Qualität {q}',
      without: 'ohne Ort, Kamera, Zeit',
      with: 'mit Ort, Kamera, Zeit',
      change: 'Ändern',
      starting: 'Das Modell startet…',
      finding: 'Sucht das Motiv in {name}… etwa 2 s',
      making: 'Wird freigestellt…',
      findingShort: 'Sucht das Motiv…',
      reading: 'Das Foto wird gelesen…',
      waiting: 'Wartet',
      found: 'Gefunden in {s} s auf {threads} Threads',
      foundOne: 'Gefunden in {s} s auf 1 Thread',
      capped: 'Über {cap} px: freigestellt mit {size}.',
      nothing: 'Kein Motiv gefunden: mal es mit Behalten hinein.',
      noSticker: 'Kein Motiv für einen Rand: mal es mit Behalten hinein.',
      notPhoto: '{name} ist kein Foto, das dieser Browser öffnen kann.',
      failed: '{name} ließ sich nicht freistellen.',
      showName: '{name} zeigen',
      cancel: 'Abbrechen',
      stopped: 'Abgebrochen.',
      goOn: 'Weiter',
      noWebp: 'Dieser Browser kann kein WebP schreiben (Safari): er speichert JPG.',
      before: 'Vorher · {name}',
      after: 'Nachher · {name}',
    },
  });

  // The result, its colour (and your own colour beside the presets) and the brush are kept; the
  // photos and the strokes never are.
  const o = remember('cutout', { result: 'transparent' as Result, colour: '#ffffff', own: '#3b82f6', mode: 'remove' as BrushMode, size: BRUSH.initial });
  /** The colour in use isn't one of the presets: it's your own. */
  const isOwn = (c: string) => !GROUNDS.includes(hex(c) ?? '#ffffff');
  // A colour of your own kept from before `own` was is the own one now.
  if (isOwn(o.colour)) o.own = hex(o.colour)!;

  interface Entry {
    file: File;
    kind: Kind;
    thumb: string;
    width: number;
    height: number;
    /** The size it's worked at (the photo's own, or fitted into 4096 px). */
    work: { width: number; height: number; scaled: boolean };
  }

  /** What the model found in a photo. */
  interface Found {
    /** The mask, 1024 × 1024, in a canvas's alpha. */
    base: AnyCanvas;
    ms: number;
    threads: number;
    /** Nothing over half anywhere. */
    empty: boolean;
  }

  interface Made {
    output: Output;
    width: number;
    height: number;
    /** A sticker was asked for but there's no subject: this is the plain cut-out. */
    noSticker: boolean;
  }

  let entries = $state<Entry[]>([]);
  let adding = $state(0);
  let errors = $state<string[]>([]);
  let ready = $state(false);
  let chosen = $state<File | null>(null);
  /** Cancel was tapped: the model looks at nothing more until Go on. */
  let stopped = $state(false);
  /** Each photo's strokes, and a count of changes (for the result's key). */
  let edits = $state<Map<File, { strokes: Stroke[]; rev: number }>>(new Map());
  let webpOk = $state(true);
  void canEncode('image/webp').then((ok) => (webpOk = ok));

  const mark = $derived(shared.decimal);
  const strokesOf = (f: File) => edits.get(f)?.strokes ?? [];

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
        fresh.push({ file, kind, thumb, width: d.width, height: d.height, work: workSize(d.width, d.height) });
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
    results.forget(e.file);
    found.delete(e.file);
    const next = new Map(edits);
    next.delete(e.file);
    edits = next;
    if (pinned?.file === e.file) pinned = null;
    entries = entries.filter((_, k) => k !== i);
    if (chosen === e.file) chosen = null;
  }

  // The photo at its working size. The one in the editor is kept; others are decoded when needed.
  let pinned: { file: File; bitmap: Promise<ImageBitmap> } | null = null;

  async function decodeAtWork(file: File): Promise<ImageBitmap> {
    const e = untrack(() => entries).find((x) => x.file === file);
    const d = await decode(file);
    if (!e?.work.scaled) return d.bitmap;
    const c = draw(d.bitmap, e.work.width, e.work.height, 'image/png');
    d.bitmap.close();
    const b = await createImageBitmap(c as CanvasImageSource);
    release(c);
    return b;
  }

  function pin(file: File): Promise<ImageBitmap> {
    if (pinned?.file !== file) pinned = { file, bitmap: decodeAtWork(file) };
    return pinned.bitmap;
  }

  async function withPhoto<T>(file: File, fn: (photo: ImageBitmap) => Promise<T> | T): Promise<T> {
    if (pinned?.file === file) return fn(await pinned.bitmap);
    const b = await decodeAtWork(file);
    try {
      return await fn(b);
    } finally {
      if (pinned?.file !== file) b.close();
    }
  }

  // The model, opened once; what it found, once per photo.
  let model: Promise<Model> | null = null;
  let starting = $state(false);
  let finding = $state<File | null>(null);
  let making = $state<File | null>(null);
  const found = new Map<File, Promise<Found>>();
  let foundDone = $state<Map<File, Found>>(new Map());

  const getModel = () => (model ??= openModel(MODEL).catch((e) => ((model = null), Promise.reject(e))));

  function foundOf(file: File): Promise<Found> {
    let p = found.get(file);
    if (!p) {
      p = find(file);
      found.set(file, p);
      p.then(
        (f) => {
          if (found.get(file) === p) foundDone = new Map(foundDone).set(file, f);
        },
        () => {
          if (found.get(file) === p) found.delete(file);
        },
      );
    }
    return p;
  }

  async function find(file: File): Promise<Found> {
    const data = await withPhoto(file, (photo) => {
      const c = makeCanvas(SIDE, SIDE);
      const g = c.getContext('2d') as CanvasRenderingContext2D;
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.drawImage(photo, 0, 0, SIDE, SIDE);
      return g.getImageData(0, 0, SIDE, SIDE).data;
    });
    starting = !model;
    const m = await getModel().finally(() => (starting = false));
    try {
      const { out, ms } = await oneAtATime(async () => {
        finding = file;
        const t0 = performance.now();
        const out = await m.run({ [m.inputs[0]]: { type: 'float32', data: planar(data, SIDE, SIDE), dims: [1, 3, SIDE, SIDE] } });
        return { out, ms: performance.now() - t0 };
      });
      const alpha = levels(out[m.outputs[0]].data);
      return { base: alphaCanvas(alpha, SIDE, SIDE), ms, threads: m.threads, empty: !bbox(alpha, SIDE, SIDE) };
    } finally {
      if (finding === file) finding = null;
    }
  }

  // The model runs one photo at a time: one Cancel let go of may still be finishing in the worker.
  let queue: Promise<unknown> = Promise.resolve();
  function oneAtATime<T>(fn: () => Promise<T>): Promise<T> {
    const p = queue.then(fn, fn);
    queue = p.catch(() => {});
    return p;
  }

  /** Stops the model's work: what it's looking at now is let go of, what it found stays. */
  function cancel() {
    stopped = true;
    for (const f of [...found.keys()]) if (!foundDone.has(f)) found.delete(f);
    finding = null;
  }

  const colourType = (kind: Kind) => {
    const t = targetType(kind, shared.photoFormat);
    return t === 'image/webp' && !webpOk ? 'image/jpeg' : t;
  };

  // The results: one per photo, made again when the options or that photo's strokes change.
  const keyOf = (f: File) => {
    const e = entries.find((x) => x.file === f);
    const ground = o.result === 'colour' ? `${o.colour}|${e ? colourType(e.kind) : ''}|${shared.quality}|${shared.stripLocation}` : '';
    return `${o.result}|${ground}|${shared.names}|${edits.get(f)?.rev ?? 0}`;
  };

  const results = eachFile<Made>(
    () => (ready && !stopped ? entries.map((e) => e.file) : []),
    keyOf,
    async (file, stale) => {
      const e = untrack(() => entries).find((x) => x.file === file)!;
      const result = o.result;
      const colour = hex(o.colour) ?? '#ffffff';
      const type = result === 'colour' ? colourType(e.kind) : 'image/png';
      const quality = shared.quality;
      const stripIt = shared.stripLocation;
      const names = shared.names;
      const strokes = untrack(() => strokesOf(file));
      const f = await foundOf(file);
      if (stale()) throw new Error('stale');
      making = file;
      try {
        return await withPhoto(file, async (photo) => {
          const { width: W, height: H } = e.work;
          const mask = maskAt(f.base, strokes, W, H, 1);
          const c = cut(photo, mask, W, H);
          let canvas: AnyCanvas = c;
          let noSticker = false;
          if (result === 'colour') canvas = onColour(c, colour);
          else if (result === 'sticker') {
            const s = sticker(c, mask);
            if (s) canvas = s;
            else noSticker = true;
          }
          if (stale()) throw new Error('stale');
          const out = await encode(canvas, type, quality, file, stripIt);
          const size = { width: canvas.width, height: canvas.height };
          release(mask, c, canvas === c ? null : canvas);
          return { output: { blob: out.blob, name: outName(file.name, SUFFIX[result], extOf(out.type), names) }, ...size, noSticker };
        });
      } finally {
        if (making === file) making = null;
      }
    },
  );

  // The editor: the chosen photo (or the first), once the model has found its subject.
  const current = $derived(entries.find((e) => e.file === chosen) ?? entries[0]);
  let editing = $state.raw<{ file: File; photo: ImageBitmap; base: AnyCanvas } | null>(null);
  $effect(() => {
    const e = current;
    // Stopped, a photo the model hasn't looked at yet waits for Go on.
    if (!e || !ready || (stopped && !foundDone.has(e.file))) {
      editing = null;
      return;
    }
    let live = true;
    // `editing` is only written here, never read as a dependency: reading it would run this again
    // after each write, for ever, in microtasks (the page hangs).
    untrack(() => {
      if (editing && editing.file !== e.file) editing = null;
    });
    (async () => {
      const photo = await pin(e.file);
      const f = await foundOf(e.file);
      const was = untrack(() => editing);
      if (live && (was?.file !== e.file || was.photo !== photo || was.base !== f.base)) editing = { file: e.file, photo, base: f.base };
    })().catch(() => {});
    return () => (live = false);
  });

  function stroked(s: Stroke) {
    if (!editing) return;
    const f = editing.file;
    const was = edits.get(f) ?? { strokes: [], rev: 0 };
    edits = new Map(edits).set(f, { strokes: [...was.strokes, s], rev: was.rev + 1 });
  }

  function undo() {
    const f = editing?.file;
    const was = f ? edits.get(f) : undefined;
    if (!f || !was?.strokes.length) return;
    edits = new Map(edits).set(f, { strokes: was.strokes.slice(0, -1), rev: was.rev + 1 });
  }

  function startOver() {
    const f = editing?.file;
    const was = f ? edits.get(f) : undefined;
    if (!f || !was?.strokes.length) return;
    edits = new Map(edits).set(f, { strokes: [], rev: was.rev + 1 });
  }

  function keys(e: KeyboardEvent) {
    if (e.defaultPrevented || !(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || e.shiftKey) return;
    const t = e.target;
    if (t instanceof Element && t.closest('input, textarea, [contenteditable="true"]')) return;
    if (!strokesOf(editing?.file as File).length) return;
    e.preventDefault();
    undo();
  }

  const outputs = $derived(adding ? null : (results.values?.map((m) => m.output) ?? null));
  const nextItems = $derived(outputs?.length ? outputs.map((x) => ({ file: new File([x.blob], x.name, { type: x.blob.type }) })) : null);
  const currentMade = $derived(current ? results.get(current.file) : undefined);
  const currentFound = $derived(current ? foundDone.get(current.file) : undefined);
  const nStrokes = $derived(editing ? strokesOf(editing.file).length : 0);
  /** The model still has photos to look at: Cancel is offered. */
  const pending = $derived(ready && !stopped && entries.some((e) => !foundDone.has(e.file) && !results.get(e.file)?.error));

  let resultUrl = $state<string | null>(null);
  $effect(() => {
    const blob = currentMade?.value?.output.blob;
    if (!blob) {
      resultUrl = null;
      return;
    }
    const p = preview(blob);
    resultUrl = p.url;
    return p.revoke;
  });

  const seconds = (ms: number) => formatNumber(ms / 1000, mark, { max: 1, min: 1 });
  const foundLine = (f: Found) => (f.threads === 1 ? w('foundOne', { s: seconds(f.ms) }) : w('found', { s: seconds(f.ms), threads: f.threads }));
  const typeName = (t: string) => (t === 'image/png' ? 'PNG' : t === 'image/webp' ? 'WebP' : 'JPG');
  const savesLine = $derived.by(() => {
    if (o.result !== 'colour') return w('png');
    const t = colourType(current?.kind ?? 'jpeg');
    const parts = [typeName(t)];
    if (t !== 'image/png') parts.push(w('quality', { q: shared.quality }));
    parts.push(shared.stripLocation ? w('without') : w('with'));
    return parts.join(' · ');
  });

  function meta(e: Entry): string {
    const parts = [`${e.width} × ${e.height}`];
    const made = results.get(e.file);
    if (made?.value) {
      if (made.value.width !== e.width || made.value.height !== e.height) parts[0] += ` → ${made.value.width} × ${made.value.height}`;
      parts.push(formatBytes(made.value.output.blob.size, mark));
    }
    else if (made?.error) parts.push(w('failed', { name: e.file.name }));
    else if (stopped) parts.push(w('stopped'));
    else if (finding === e.file) parts.push(w('findingShort'));
    else if (making === e.file) parts.push(w('making'));
    else parts.push(w('waiting'));
    return parts.join(' · ');
  }

  const groundName: Record<string, string> = $derived({ '#ffffff': w('white'), '#f1efe9': w('paper'), '#000000': w('black') });

  // Large: the photo as it came (a HEIC drawn first, the browser can't show one) and the result.
  async function asPng(file: File): Promise<Blob> {
    const d = await decode(file);
    const c = draw(d.bitmap, d.width, d.height, 'image/png');
    d.bitmap.close();
    const out = await encode(c, 'image/png', 100, null, true);
    release(c);
    return out.blob;
  }
  function pair(index: number): { pieces: Piece[]; index: number } | null {
    const e = current;
    if (!e) return null;
    const name = e.file.name;
    const pieces: Piece[] = [{ source: e.kind === 'heic' ? () => asPng(e.file) : e.file, label: w('before', { name }) }];
    const after = currentMade?.value?.output.blob;
    if (after) pieces.push({ source: after, label: w('after', { name }) });
    return { pieces, index: Math.min(index, pieces.length - 1) };
  }
  const enlarge = (index: number) => {
    const p = pair(index);
    if (p) void show(p.pieces, p.index);
  };

  // The inbox goes in last (learnings: never above a `let` the work uses).
  const given = untrack(() => filesOf(items));
  if (given.length) void add(given);
</script>

<svelte:window onkeydown={keys} />

<Download tool="cutout" what={{ en: 'Your photos', de: 'Deine Fotos' }} onready={() => (ready = true)}>
  {#snippet children()}
    <div class="cols">
      <div class="stack">
        {#if entries.length}
          {#if editing && current && editing.file === current.file}
            <div class="work editor">
              <Brush
                photo={editing.photo}
                width={current.work.width}
                height={current.work.height}
                base={editing.base}
                strokes={strokesOf(editing.file)}
                mode={o.mode}
                size={o.size}
                ground={o.result === 'colour' ? (hex(o.colour) ?? '#ffffff') : null}
                label={w('editor', { name: current.file.name })}
                onstroke={stroked}
              >
                {#snippet aside()}<Enlarge inline of={() => pair(1)} />{/snippet}
              </Brush>
            </div>
          {:else if current}
            <figure class="plate">
              <div class="frame waiting"><img src={current.thumb} alt="" /><Enlarge of={() => pair(0)} /></div>
              <figcaption><span>{currentMade?.error ? w('failed', { name: current.file.name }) : stopped ? w('stopped') : finding === current.file ? w('finding', { name: current.file.name }) : starting ? w('starting') : w('reading')}</span></figcaption>
            </figure>
          {/if}
          {#if current?.work.scaled}<p class="note">{w('capped', { cap: CAP, size: `${current.work.width} × ${current.work.height}` })}</p>{/if}
          {#if currentFound?.empty && !nStrokes}<p class="note bad">{w('nothing')}</p>{/if}
          {#each entries as e, i (e.file)}
            <FileRow
              name={e.file.name}
              thumb={e.thumb}
              meta={meta(e)}
              onremove={() => remove(i)}
              onpick={entries.length > 1 ? () => (chosen = e.file) : undefined}
              chosen={entries.length > 1 && e === current}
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
            <dt>{w('make')}</dt>
            <dd>
              <Seg
                large
                label={w('make')}
                value={o.result}
                options={[
                  { value: 'transparent', label: w('transparent') },
                  { value: 'colour', label: w('colour') },
                  { value: 'sticker', label: w('sticker') },
                ] as { value: Result; label: string }[]}
                onchange={(v) => (o.result = v)}
              />
              <span class="note">{o.result === 'colour' ? w('colourHint') : o.result === 'sticker' ? w('stickerHint') : w('transparentHint')}</span>
            </dd>
          </div>
          {#if o.result === 'colour'}
            <div>
              <dt>{w('ground')}</dt>
              <dd>
                <div class="grounds">
                  <div class="presets" role="radiogroup" aria-label={w('ground')}>
                    {#each GROUNDS as g (g)}
                      <button type="button" class="swatch" role="radio" aria-checked={hex(o.colour) === g} aria-label={groundName[g]} title={groundName[g]} style:--c={g} onclick={() => (o.colour = g)}></button>
                    {/each}
                  </div>
                  <!-- The fourth choice: a colour of your own, picked in the panel it opens. -->
                  <ColourIn
                    bare
                    caption={w('own')}
                    chosen={isOwn(o.colour)}
                    value={o.own}
                    label={w('ownLabel')}
                    onopen={() => (o.colour = o.own)}
                    oninput={(v) => {
                      o.own = v;
                      o.colour = v;
                    }}
                  />
                </div>
              </dd>
            </div>
          {/if}
          {#if editing}
            <div>
              <dt>{w('brush')}</dt>
              <dd>
                <Seg
                  label={w('brush')}
                  value={o.mode}
                  options={[
                    { value: 'remove', label: w('remove') },
                    { value: 'keep', label: w('keep') },
                  ] as { value: BrushMode; label: string }[]}
                  onchange={(v) => (o.mode = v)}
                />
                <div class="size">
                  <label for="cutout-size" class="label">{w('size')}</label>
                  <input id="cutout-size" class="range" type="range" min={BRUSH.min} max={BRUSH.max} step="2" value={o.size} aria-valuetext={`${o.size} px`} oninput={(e) => (o.size = Number(e.currentTarget.value))} />
                  <span class="dot" aria-hidden="true"><i style:width="{Math.min(o.size, 40)}px" style:height="{Math.min(o.size, 40)}px"></i></span>
                </div>
                <div class="acts">
                  <button type="button" class="btn small" disabled={!nStrokes} onclick={undo}><Undo2 aria-hidden="true" />{w('undo')}</button>
                  <button type="button" class="btn small" disabled={!nStrokes} onclick={startOver}><RotateCcw aria-hidden="true" />{w('startOver')}</button>
                  <span class="note m">{nStrokes === 0 ? w('noStrokes') : nStrokes === 1 ? w('oneStroke') : w('strokes', { n: nStrokes })}</span>
                </div>
              </dd>
            </div>
          {/if}
          {#if current}
            <div>
              <dt>{w('result')}</dt>
              <dd aria-live="polite">
                {#if currentMade?.value}
                  {@const made = currentMade.value}
                  <div class="outcome">
                    {#if resultUrl}
                      <div class="peekbox">
                        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions: Enlarge is the button -->
                        <img class="peek" class:see-through={o.result !== 'colour'} src={resultUrl} alt="" onclick={() => enlarge(1)} />
                        <Enlarge of={() => pair(1)} />
                      </div>
                    {/if}
                    <div>
                      <div class="big"><b>{made.width} × {made.height}</b></div>
                      <span class="note">{typeName(made.output.blob.type)} · {formatBytes(made.output.blob.size, mark)}</span>
                      {#if currentFound}<span class="note m took">{foundLine(currentFound)}</span>{/if}
                    </div>
                  </div>
                  {#if made.noSticker}<span class="note bad">{w('noSticker')}</span>{/if}
                {:else if currentMade?.error}
                  <span class="note bad" role="alert">{w('failed', { name: current.file.name })} {entries.length > 1 ? t('tool.removeToSave') : ''}</span>
                {:else if stopped}
                  <!-- Said once, below. -->
                {:else if starting}
                  <span class="note">{w('starting')}</span>
                {:else if finding === current.file}
                  <span class="note">{w('finding', { name: current.file.name })}</span>
                {:else}
                  <span class="note">{w('making')}</span>
                {/if}
                {#if stopped}
                  <span class="note">{w('stopped')}</span>
                  <button type="button" class="btn small" onclick={() => (stopped = false)}>{w('goOn')}</button>
                {:else if pending}
                  <button type="button" class="btn small" onclick={cancel}>{w('cancel')}</button>
                {/if}
              </dd>
            </div>
          {/if}
          <div>
            <dt>{w('saves')}</dt>
            <dd>
              <span class="note">{savesLine}{#if o.result === 'colour'}{' '}<button type="button" class="link change" onclick={() => openSettings('photos')}>{w('change')}</button>{/if}</span>
              {#if o.result === 'colour'}
                <SharedNote chip="photo" />
                {#if shared.photoFormat === 'webp' && !webpOk}<span class="note">{w('noWebp')}</span>{/if}
              {/if}
            </dd>
          </div>
        </dl>

        {#if entries.length}
          <SaveButton {outputs} busy={results.busy || adding > 0} zipName="cutouts" tool={tool.id} />
          <NextTools items={nextItems} from={tool.id} prefer={['frame', 'shrink', 'resize']} />
        {/if}
      </div>
    </div>
  {/snippet}
</Download>

<style>
  .editor {
    display: grid;
    gap: 10px;
    padding: 18px;
    background: var(--sunk);
  }

  .waiting {
    min-height: 240px;
  }

  .waiting img {
    opacity: 0.55;
  }

  .grounds,
  .presets {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .grounds {
    gap: 8px 14px;
  }

  .swatch {
    width: 40px;
    height: 40px;
    border: 1.5px solid var(--ink);
    border-radius: 2px;
    background: var(--c);
    box-sizing: border-box;
  }

  .swatch[aria-checked='true'] {
    outline: 3px solid var(--mark);
    outline-offset: 2px;
  }

  .size {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) 44px;
    align-items: center;
    gap: 12px;
    margin-top: 6px;
  }

  .dot {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
  }

  .dot i {
    display: block;
    border: 1.5px solid var(--ink);
    border-radius: 50%;
  }

  .acts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-top: 4px;
  }

  .acts .btn {
    min-height: 40px;
  }

  .outcome {
    display: flex;
    gap: 14px;
    align-items: center;
    min-width: 0;
  }

  .outcome > div {
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  .peekbox {
    position: relative;
    flex: none;
  }

  .peek {
    display: block;
    width: 96px;
    height: 96px;
    object-fit: contain;
    border: 1px solid var(--rule);
    background: var(--card);
    cursor: zoom-in;
  }

  /* Its Enlarge a little in from the corner of a small picture. */
  .peekbox :global(.enlarge) {
    top: 4px;
    right: 4px;
  }

  .peek.see-through {
    background: repeating-conic-gradient(var(--sunk) 0 25%, var(--card) 0 50%) 0 0 / 12px 12px;
  }

  .took {
    font-size: 12px;
  }

</style>
