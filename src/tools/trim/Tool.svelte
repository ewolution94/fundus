<!--
  F-701 Trim a video: cut its start and end. Every saved file starts and ends on the frames chosen:
  copied as it is, in a moment, when the start is on a key frame (and no frame is reordered across
  an edge); otherwise the picture is encoded again from that very frame, and a button offers the
  nearest edges that copy. Mute leaves the sound out. MP4 and MOV come out as MP4, WebM as WebM. One
  video at a time: the preview plays inline from its own playhead, the strip shows its frames, the
  edges move by drag, keys, typed times or Set start and Set end at the playhead. Nothing is made
  until something is cut (or the sound left out); a big result goes to the device's disk, and Cancel
  holds until the cut or the sound changes.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Film, Magnet } from '@lucide/svelte';
  import DropWell from '../../components/kit/DropWell.svelte';
  import FileRow from '../../components/kit/FileRow.svelte';
  import Check from '../../components/kit/Check.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import NextTools from '../../components/kit/NextTools.svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { files as filesOf, type Item } from '../../lib/inbox.svelte.ts';
  import { perFile } from '../../lib/jobs.svelte.ts';
  import { clear } from '../../lib/leave.svelte.ts';
  import { formatBytes, isVideo, outName } from '../../lib/files.ts';
  import { formatNumber } from '../../lib/numbers.ts';
  import type { Output } from '../../lib/save.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import Cutter from './Cutter.svelte';
  import { codecName, formatLength, formatTime, spanKey, whole, isTrimmed, type CutPlan, type Span, type Container } from './trim.ts';
  import { MEMORY_MAX, Problem, Stale, closeVideo, cut, opener, planFor, thumbnails, type Cut, type Opened } from './media.ts';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      drop: 'Drop a video here, or choose one',
      dropHint: 'MP4, MOV (as phones record them) or WebM.',
      another: 'Another video',
      cut: 'Cut',
      copies: 'On a key frame: copied as it is, in a moment.',
      encodesStart: 'The start isn’t on a key frame: the picture is encoded again from that very frame, which takes a while.',
      encodesEnd: 'A frame near the end leans on one after it: the picture is encoded again to end on the very frame, which takes a while.',
      snapStart: 'Start at {start}, a key frame: saves in a moment',
      snapEnd: 'End at {end}: saves in a moment',
      snapBoth: 'Start at {start}, a key frame, and end at {end}: saves in a moment',
      noDecode: 'This browser can’t decode {codec} video, so it can only copy a cut that starts on a key frame.',
      sound: 'Sound',
      mute: 'Leave out the sound',
      noSound: 'This video has no sound.',
      length: 'Length',
      of: 'of {whole}',
      result: 'Result',
      reading: 'Reading {name}…',
      working: 'Cutting…',
      copyingAt: 'Cutting… {pct} %',
      workingAt: 'Encoding… {pct} %',
      cancel: 'Cancel',
      stopped: 'Stopped.',
      again: 'Cut it',
      notVideo: '{name} isn’t a video.',
      unreadable: 'This browser can’t open {name}.',
      noVideo: '{name} has no picture: Convert audio takes its sound.',
      cantDecode: 'This browser can’t decode {codec} video, so it can only copy a cut that starts on a key frame.',
      cantEncode: 'This browser can’t encode video here, so it can only copy a cut that starts on a key frame.',
      failed: 'Couldn’t cut {name}.',
      tooBig: 'This cut would be about {size}, too big for this browser’s memory, and this window can’t write to the device (a private window can’t). Keep at most {length}.',
      noSpace: 'This device’s storage is full: there’s no room for a cut of about {size}. Keep a shorter part, or make room.',
      fellBack: 'This browser can’t encode WebM video: this cut is saved as an MP4.',
      noFrames: 'This browser can’t show its frames; the cut works all the same.',
      tracks: '{video} · {audio}',
      silent: '{video}, no sound',
      whole: 'Nothing cut yet: drag an edge, or set one at the playhead.',
    },
    de: {
      drop: 'Video hier ablegen oder auswählen',
      dropHint: 'MP4, MOV (wie Handys filmen) oder WebM.',
      another: 'Anderes Video',
      cut: 'Schnitt',
      copies: 'Auf einem Schlüsselbild: wird kopiert, wie es ist, im Nu.',
      encodesStart: 'Der Anfang liegt nicht auf einem Schlüsselbild: das Bild wird ab genau diesem Bild neu kodiert, das dauert etwas.',
      encodesEnd: 'Ein Bild nahe dem Ende hängt an einem danach: das Bild wird neu kodiert, damit es genau auf dem Bild endet, das dauert etwas.',
      snapStart: 'Beim Schlüsselbild {start} anfangen: im Nu gespeichert',
      snapEnd: 'Bei {end} enden: im Nu gespeichert',
      snapBoth: 'Beim Schlüsselbild {start} anfangen, bei {end} enden: im Nu gespeichert',
      noDecode: 'Dieser Browser kann {codec}-Video nicht dekodieren, also nur einen Schnitt kopieren, der auf einem Schlüsselbild beginnt.',
      sound: 'Ton',
      mute: 'Ton weglassen',
      noSound: 'Dieses Video hat keinen Ton.',
      length: 'Länge',
      of: 'von {whole}',
      result: 'Ergebnis',
      reading: '{name} wird gelesen…',
      working: 'Wird geschnitten…',
      copyingAt: 'Wird geschnitten… {pct} %',
      workingAt: 'Wird kodiert… {pct} %',
      cancel: 'Abbrechen',
      stopped: 'Abgebrochen.',
      again: 'Schneiden',
      notVideo: '{name} ist kein Video.',
      unreadable: 'Dieser Browser kann {name} nicht öffnen.',
      noVideo: '{name} hat kein Bild: Audio umwandeln nimmt seinen Ton.',
      cantDecode: 'Dieser Browser kann {codec}-Video nicht dekodieren, also nur einen Schnitt kopieren, der auf einem Schlüsselbild beginnt.',
      cantEncode: 'Dieser Browser kann hier kein Video kodieren, also nur einen Schnitt kopieren, der auf einem Schlüsselbild beginnt.',
      failed: '{name} ließ sich nicht schneiden.',
      tooBig: 'Dieser Schnitt hätte etwa {size}, zu viel für den Arbeitsspeicher dieses Browsers, und dieses Fenster darf nichts aufs Gerät schreiben (ein privates darf es nicht). Behalte höchstens {length}.',
      noSpace: 'Der Speicherplatz dieses Geräts ist voll: kein Platz für einen Schnitt von etwa {size}. Behalte ein kürzeres Stück oder schaff Platz.',
      fellBack: 'Dieser Browser kann kein WebM-Video kodieren: dieser Schnitt wird als MP4 gespeichert.',
      noFrames: 'Dieser Browser kann die Bilder nicht zeigen; der Schnitt klappt trotzdem.',
      tracks: '{video} · {audio}',
      silent: '{video}, ohne Ton',
      whole: 'Noch nichts geschnitten: zieh einen Rand oder setz einen an der Abspielposition.',
    },
  });

  // Mute is kept; the video is not. (The Fast/Exact choice of before is gone: a remembered `mode`
  // is left unread.)
  const o = remember('trim', { mute: false });
  const mark = $derived(shared.decimal);

  /** What the cut made; `drop` lets go of its file on the device's disk. */
  interface Made {
    output: Output;
    span: Span;
    container: Container;
    fellBack: boolean;
    drop: Cut['drop'];
  }

  let opened = $state.raw<Opened | null>(null);
  let url = $state<string | null>(null);
  let thumbs = $state.raw<HTMLCanvasElement[]>([]);
  let framesTried = $state(false);
  /** The video being read, by name: a big one takes a moment. */
  let reading = $state<string | null>(null);
  let errors = $state<string[]>([]);
  /** The part kept, once a move ends: the result is made for this. */
  let kept = $state<Span>({ start: 0, end: 0 });
  let progress = $state<number | null>(null);
  /** Bumped for each video, so the cut starts over with it. */
  let generation = $state(0);

  function note(text: string) {
    if (!errors.includes(text)) errors = [...errors, text];
  }

  function problemText(file: File, error: unknown): string {
    if (error instanceof Problem) {
      if (error.code === 'noVideo') return w('noVideo', { name: file.name });
      if (error.code === 'cantDecode') return w('cantDecode', { codec: codecName(opened?.codec) || 'this' });
      if (error.code === 'cantEncode') return w('cantEncode');
      const size = formatBytes(expected, mark);
      // The longest part memory holds, rounded down to whole seconds.
      const most = Math.floor(MEMORY_MAX / Math.max(1, (file.size / Math.max(0.001, opened?.duration ?? 1)) * 1.05));
      if (error.code === 'tooBig') return w('tooBig', { size, length: formatTime(most, mark).replace(/[.,]00$/, '') });
      if (error.code === 'noSpace') return w('noSpace', { size });
      return w('unreadable', { name: file.name });
    }
    return w('failed', { name: file.name });
  }

  // ── The video in ──────────────────────────────────────────────────────────────────────

  // One video read at a time: a newer pick, Remove or Cancel drops what an older one still reads.
  const videos = opener();

  async function add(list: File[]) {
    const file = list[0];
    if (!file) return;
    errors = [];
    if (!isVideo(file)) return note(w('notVideo', { name: file.name }));
    reading = file.name;
    try {
      const next = await videos.open(file);
      if (!next) return;
      release();
      opened = next;
      url = URL.createObjectURL(file);
      kept = whole(next.duration);
      stoppedAt = null;
      generation++;
      void loadThumbs(next);
      reading = null;
    } catch (error) {
      note(problemText(file, error));
      reading = null;
    }
  }

  function stopReading() {
    videos.cancel();
    reading = null;
  }

  async function loadThumbs(v: Opened) {
    thumbs = [];
    framesTried = false;
    const got = await thumbnails(v, 24, 120, () => opened !== v);
    if (opened !== v) return;
    thumbs = got;
    framesTried = true;
  }

  function release() {
    if (url) URL.revokeObjectURL(url);
    url = null;
    if (opened) jobs.forget(opened.file);
    closeVideo(opened);
    opened = null;
    thumbs = [];
    progress = null;
  }

  function remove() {
    stopReading();
    release();
    errors = [];
    // Nothing left to lose.
    clear();
  }

  $effect(() => () => untrack(release));

  // ── The cut ───────────────────────────────────────────────────────────────────────────

  /** How the part kept is saved, read from the packets around its edges (for `planned`'s span). */
  let plan = $state.raw<CutPlan | null>(null);
  let planned = '';
  $effect(() => {
    const v = opened;
    const span = { ...kept };
    const k = `${generation}|${spanKey(span)}`;
    if (!v) return;
    let gone = false;
    void planFor(v, span).then((p) => {
      if (gone) return;
      planned = k;
      plan = p;
    });
    return () => {
      gone = true;
    };
  });
  const ready = $derived(plan && planned === `${generation}|${spanKey(kept)}` ? plan : null);
  /** The span the file holds; the part kept until the plan is read. */
  const real = $derived(ready?.span ?? kept);
  /** A cut between key frames needs the picture decoded: without that, only a copy is made. */
  const blocked = $derived(!!ready && !ready.copies && !!opened && !opened.decodes);
  /** The whole video with its sound is the video itself: nothing to make (a 1 GB phone video was
   *  copied whole into memory the moment it opened, the user's demo of 2026-11-28). */
  const something = $derived(!!opened && (o.mute || isTrimmed(kept, opened.duration)));
  // Everything the result depends on: a result for another cut is never offered.
  const jobKey = $derived(ready ? `${generation}|${ready.copies}|${o.mute}|${spanKey(ready.span)}|${shared.names}` : '');
  /** About how big the result is, for the words when it can't be made. */
  const expected = $derived(opened ? (opened.file.size * Math.max(0, real.end - real.start)) / Math.max(0.001, opened.duration) : 0);

  /** The cut Cancel stopped: it stays stopped until the cut, the sound or the video changes, or
   *  Cut it is tapped. */
  let stoppedAt = $state<string | null>(null);
  const stopped = $derived(!!jobKey && stoppedAt === jobKey);

  const jobs = perFile<Made>(
    () => (opened && ready && something && !blocked && !stopped ? [opened.file] : []),
    () => jobKey,
    (file, stale) => untrack(() => make(file, stale)),
    (made) => void made.drop(),
  );

  async function make(file: File, stale: () => boolean): Promise<Made> {
    const v = opened!;
    const p = ready!;
    const mute = o.mute;
    const names = shared.names;
    // A copy of a big video takes a while too: both say how far they are, both can be cancelled.
    progress = 0;
    try {
      const done = await cut(v, p, mute, { stale, progress: (x) => !stale() && (progress = x) });
      const ext = done.container === 'webm' ? 'webm' : 'mp4';
      return { output: { blob: done.blob, name: outName(file.name, 'trimmed', ext, names) }, span: done.span, container: done.container, fellBack: done.fellBack, drop: done.drop };
    } finally {
      if (!stale()) progress = null;
    }
  }

  /** The words on the snap button: which edges move, and to where. */
  const snapText = $derived.by(() => {
    const s = ready?.snap;
    if (!s || !ready) return '';
    const start = formatTime(s.start, mark);
    const end = formatTime(s.end, mark);
    if (ready.moves.start && ready.moves.end) return w('snapBoth', { start, end });
    return ready.moves.start ? w('snapStart', { start }) : w('snapEnd', { end });
  });

  let cutter = $state<{ cutTo: (span: Span) => void }>();

  function snapToKeys() {
    if (!ready?.snap) return;
    cutter?.cutTo(ready.snap);
  }

  function cancel() {
    stoppedAt = jobKey;
    progress = null;
  }

  const job = $derived(opened ? jobs.get(opened.file) : undefined);
  const done = $derived(job?.value);
  const failed = $derived(job && job.error !== undefined && !(job.error instanceof Stale) ? problemText(opened!.file, job.error) : null);
  const outputs = $derived(done ? [done.output] : null);
  const nextItems = $derived(done ? [{ file: new File([done.output.blob], done.output.name, { type: done.output.blob.type }) }] : null);
  const percent = (a: number, b: number) => `−${formatNumber(Math.max(0, (1 - b / a) * 100), mark, { max: 0 })} %`;
  const tracksLine = $derived.by(() => {
    if (!opened) return '';
    const video = codecName(opened.codec) || '?';
    return opened.audio && !o.mute ? w('tracks', { video, audio: codecName(opened.audioCodec) || '?' }) : w('silent', { video });
  });

  // The inbox (a video dropped on the home, or a result from another tool) goes straight in, once.
  const given = untrack(() => filesOf(items));
  if (given.length) void add(given);
</script>

<div class="cols">
  <div class="stack">
    {#if opened && url}
      {#key generation}
        <Cutter bind:this={cutter} src={url} duration={opened.duration} fps={opened.fps} width={opened.width} height={opened.height} {thumbs} initial={kept} muted={o.mute} oncommit={(s) => (kept = s)}>
          {#snippet caption()}
            <code>{opened!.width} × {opened!.height}</code>
            <span>{formatLength(opened!.duration, mark)}</span>
            <span>{opened!.format} · {codecName(opened!.codec)}{opened!.audio ? ` · ${codecName(opened!.audioCodec)}` : ''}</span>
          {/snippet}
        </Cutter>
      {/key}
      {#if framesTried && !thumbs.length}<p class="note">{w('noFrames')}</p>{/if}
      <FileRow name={opened.file.name} meta={formatBytes(opened.file.size, mark)} icon={Film} onremove={remove} />
      <DropWell accept="video/*,.mov,.mp4,.m4v,.webm,.mkv" compact title={w('another')} onfiles={add} />
    {:else}
      <DropWell accept="video/*,.mov,.mp4,.m4v,.webm,.mkv" title={w('drop')} hint={w('dropHint')} onfiles={add} />
    {/if}
    {#if reading}
      <p class="note reading" aria-live="polite">
        <span>{w('reading', { name: reading })}</span>
        <button type="button" class="btn small" onclick={stopReading}>{w('cancel')}</button>
      </p>
    {/if}
    {#each errors as err (err)}<p class="note bad" role="alert">{err}</p>{/each}
  </div>

  <div class="stack">
    <dl class="spec">
      <div>
        <dt>{w('sound')}</dt>
        <dd>
          {#if opened && !opened.audio}
            <span class="note">{w('noSound')}</span>
          {:else}
            <Check checked={o.mute} label={w('mute')} onchange={(v) => (o.mute = v)} />
          {/if}
        </dd>
      </div>
      {#if opened}
        <div>
          <dt>{w('cut')}</dt>
          <dd class="fact">
            <span><b>{formatTime(real.start, mark)} – {formatTime(real.end, mark)}</b></span>
            {#if ready}
              {#if ready.copies}
                <span class="note">{w('copies')}</span>
              {:else if blocked}
                <span class="note bad" role="alert">{w('noDecode', { codec: codecName(opened.codec) || '?' })}</span>
              {:else}
                <span class="note">{ready.moves.start ? w('encodesStart') : w('encodesEnd')}</span>
              {/if}
              {#if ready.snap}
                <button type="button" class="btn snap" onclick={snapToKeys}><Magnet aria-hidden="true" /><span>{snapText}</span></button>
              {/if}
            {/if}
          </dd>
        </div>
        <div>
          <dt>{w('length')}</dt>
          <dd class="fact">
            <span><b>{formatTime(real.end - real.start, mark)}</b> {w('of', { whole: formatTime(opened.duration, mark) })}</span>
          </dd>
        </div>
        <div>
          <dt>{w('result')}</dt>
          <dd>
            {#if !something}
              <span class="note">{w('whole')}</span>
            {:else if done}
              <div class="big">
                <b>{formatBytes(done.output.blob.size, mark)}</b>
                <s>{formatBytes(opened.file.size, mark)}</s>
                {#if done.output.blob.size < opened.file.size * 0.99}<em>{percent(opened.file.size, done.output.blob.size)}</em>{/if}
              </div>
              <span class="note">{done.container === 'webm' ? 'WebM' : 'MP4'} · {tracksLine}</span>
              {#if done.fellBack}<span class="note">{w('fellBack')}</span>{/if}
            {:else if failed}
              <span class="note bad" role="alert">{failed}</span>
            {:else if stopped}
              <span class="note">{w('stopped')}</span>
              <button type="button" class="btn small" onclick={() => (stoppedAt = null)}>{w('again')}</button>
            {:else if blocked}
              <!-- The cut row says why, with the edges that would copy. -->
            {:else if progress !== null && ready}
              <span class="note" aria-live="polite">{w(ready.copies ? 'copyingAt' : 'workingAt', { pct: Math.floor(progress * 100) })}</span>
              <button type="button" class="btn small" onclick={cancel}>{w('cancel')}</button>
            {:else}
              <span class="note" aria-live="polite">{w('working')}</span>
            {/if}
          </dd>
        </div>
      {/if}
    </dl>

    {#if opened}
      <SaveButton {outputs} busy={jobs.busy} tool={tool.id} />
      <!-- The sound tools only for a result with sound: accepts() reads its tracks. -->
      <NextTools items={nextItems} from={tool.id} prefer={['vshrink', 'gif', 'audio']} />
    {/if}
  </div>
</div>

<style>
  .fact {
    font-variant-numeric: tabular-nums;
  }

  .fact b {
    font-weight: 700;
    font-family: var(--mono);
    font-size: 14px;
  }

  /* The offer to move the edges where the frames copy: a sentence, so it wraps. */
  .btn.snap {
    justify-content: flex-start;
    min-height: 40px;
    max-width: 100%;
    white-space: normal;
    text-align: left;
  }

  .btn.snap span {
    min-width: 0;
  }

  .btn.snap :global(svg) {
    flex: none;
  }

  /* The line while a video is read, with its Cancel beside it. */
  .note.reading {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    overflow-wrap: anywhere;
  }

  .note.reading span {
    min-width: 0;
  }

  /* Figures line up; the words beside them keep their own spacing. */
  .fact .note,
  .btn.snap {
    font-variant-numeric: normal;
  }
</style>
