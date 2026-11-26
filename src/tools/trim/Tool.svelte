<!--
  F-701 Trim a video: cut its start and end. Fast (the default) copies the frames as they are, in a
  moment, from the key frame before the start (shown on the strip and in the facts); Exact encodes
  the picture again from the very frame. Mute leaves the sound out. MP4 and MOV come out as MP4,
  WebM as WebM. One video at a time: the preview plays inline, the strip shows its frames, the
  edges move by drag, tap, keys or typed times.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Film } from '@lucide/svelte';
  import DropWell from '../../components/kit/DropWell.svelte';
  import FileRow from '../../components/kit/FileRow.svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import Check from '../../components/kit/Check.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import NextTools from '../../components/kit/NextTools.svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { files as filesOf, type Item } from '../../lib/inbox.svelte.ts';
  import { perFile } from '../../lib/jobs.svelte.ts';
  import { formatBytes, isVideo, outName } from '../../lib/files.ts';
  import { formatNumber } from '../../lib/numbers.ts';
  import type { Output } from '../../lib/save.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import Cutter from './Cutter.svelte';
  import { codecName, formatLength, formatTime, keyBefore, realSpan, spanKey, whole, isTrimmed, type Mode, type Span, type Container } from './trim.ts';
  import { Problem, Stale, closeVideo, cut, openVideo, thumbnails, type Opened } from './media.ts';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      drop: 'Drop a video here, or choose it',
      dropHint: 'MP4, MOV (as phones record them) or WebM.',
      another: 'Another video',
      cut: 'Cut',
      fast: 'Fast',
      exact: 'Exact',
      fastNote: 'Copies the frames as they are, in a moment. It starts on the key frame before your start.',
      exactNote: 'Encodes the picture again, from the very frame. Slower, and a little softer.',
      sound: 'Sound',
      mute: 'Leave out the sound',
      noSound: 'This video has no sound.',
      starts: 'Starts',
      keyAt: '{at}, the key frame before {start}',
      onKey: '{at}, on a key frame',
      length: 'Length',
      of: 'of {whole}',
      result: 'Result',
      reading: 'Reading the video…',
      working: 'Cutting…',
      workingAt: 'Encoding… {pct} %',
      cancel: 'Cancel',
      stopped: 'Stopped.',
      again: 'Cut it',
      notVideo: '{name} isn’t a video.',
      unreadable: 'This browser can’t open {name}.',
      noVideo: '{name} has no picture: Convert audio takes its sound.',
      cantDecode: 'This browser can’t decode {codec} video, so Exact can’t cut it. Fast can.',
      cantEncode: 'This browser can’t encode video here, so Exact can’t cut it. Fast can.',
      failed: 'Couldn’t cut {name}.',
      fellBack: 'This browser can’t write WebM: Exact saves an MP4.',
      noFrames: 'This browser can’t show its frames; the cut works all the same.',
      tracks: '{video} · {audio}',
      silent: '{video}, no sound',
      whole: 'Nothing cut yet: drag an edge, or type a time.',
    },
    de: {
      drop: 'Video hier ablegen oder auswählen',
      dropHint: 'MP4, MOV (wie Handys filmen) oder WebM.',
      another: 'Anderes Video',
      cut: 'Schnitt',
      fast: 'Schnell',
      exact: 'Genau',
      fastNote: 'Kopiert die Bilder, wie sie sind, im Nu. Es beginnt beim Schlüsselbild vor deinem Anfang.',
      exactNote: 'Kodiert das Bild neu, ab genau diesem Bild. Langsamer und etwas weicher.',
      sound: 'Ton',
      mute: 'Ton weglassen',
      noSound: 'Dieses Video hat keinen Ton.',
      starts: 'Beginnt',
      keyAt: '{at}, das Schlüsselbild vor {start}',
      onKey: '{at}, auf einem Schlüsselbild',
      length: 'Länge',
      of: 'von {whole}',
      result: 'Ergebnis',
      reading: 'Das Video wird gelesen…',
      working: 'Wird geschnitten…',
      workingAt: 'Wird kodiert… {pct} %',
      cancel: 'Abbrechen',
      stopped: 'Abgebrochen.',
      again: 'Schneiden',
      notVideo: '{name} ist kein Video.',
      unreadable: 'Dieser Browser kann {name} nicht öffnen.',
      noVideo: '{name} hat kein Bild: Audio umwandeln nimmt seinen Ton.',
      cantDecode: 'Dieser Browser kann {codec}-Video nicht dekodieren, Genau schneidet es also nicht. Schnell schon.',
      cantEncode: 'Dieser Browser kann hier kein Video kodieren, Genau schneidet es also nicht. Schnell schon.',
      failed: '{name} ließ sich nicht schneiden.',
      fellBack: 'Dieser Browser kann kein WebM schreiben: Genau speichert ein MP4.',
      noFrames: 'Dieser Browser kann die Bilder nicht zeigen; der Schnitt klappt trotzdem.',
      tracks: '{video} · {audio}',
      silent: '{video}, ohne Ton',
      whole: 'Noch nichts geschnitten: zieh einen Rand oder gib eine Zeit ein.',
    },
  });

  // The mode and Mute are kept; the video is not.
  const o = remember('trim', { mode: 'fast' as Mode, mute: false });
  const mode = $derived<Mode>(o.mode === 'exact' ? 'exact' : 'fast');
  const mark = $derived(shared.decimal);

  /** What the cut made. */
  interface Made {
    output: Output;
    span: Span;
    container: Container;
    fellBack: boolean;
  }

  let opened = $state.raw<Opened | null>(null);
  let url = $state<string | null>(null);
  let thumbs = $state.raw<HTMLCanvasElement[]>([]);
  let framesTried = $state(false);
  let reading = $state(false);
  let errors = $state<string[]>([]);
  /** The part kept, once a move ends: the result is made for this. */
  let kept = $state<Span>({ start: 0, end: 0 });
  let progress = $state<number | null>(null);
  let stopped = $state(false);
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
      return w('unreadable', { name: file.name });
    }
    return w('failed', { name: file.name });
  }

  // ── The video in ──────────────────────────────────────────────────────────────────────

  async function add(list: File[]) {
    const file = list[0];
    if (!file) return;
    errors = [];
    if (!isVideo(file)) return note(w('notVideo', { name: file.name }));
    reading = true;
    try {
      const next = await openVideo(file);
      release();
      opened = next;
      url = URL.createObjectURL(file);
      kept = whole(next.duration);
      stopped = false;
      generation++;
      void loadThumbs(next);
    } catch (error) {
      note(problemText(file, error));
    } finally {
      reading = false;
    }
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
    release();
    errors = [];
  }

  $effect(() => () => untrack(release));

  // ── The cut ───────────────────────────────────────────────────────────────────────────

  const real = $derived(opened ? realSpan(kept, opened.keys, mode) : kept);
  const lead = $derived(opened && mode === 'fast' ? keyBefore(opened.keys, kept.start) : null);
  // Everything the result depends on: a result for another cut is never offered.
  const jobKey = $derived(`${generation}|${mode}|${o.mute}|${spanKey(real)}|${shared.names}`);

  const jobs = perFile<Made>(
    () => (opened && !stopped ? [opened.file] : []),
    () => jobKey,
    (file, stale) => untrack(() => make(file, stale)),
  );

  async function make(file: File, stale: () => boolean): Promise<Made> {
    const v = opened!;
    const span = { ...kept };
    const m = mode;
    const mute = o.mute;
    const names = shared.names;
    progress = m === 'exact' ? 0 : null;
    try {
      const done = await cut(v, span, m, mute, { stale, progress: (p) => m === 'exact' && (progress = p) });
      const ext = done.container === 'webm' ? 'webm' : 'mp4';
      return { output: { blob: done.blob, name: outName(file.name, 'trimmed', ext, names) }, span: done.span, container: done.container, fellBack: done.fellBack };
    } finally {
      if (!stale()) progress = null;
    }
  }

  function cancel() {
    stopped = true;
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
        <Cutter src={url} duration={opened.duration} fps={opened.fps} {thumbs} initial={kept} leadOf={mode === 'fast' ? (s) => keyBefore(opened!.keys, s.start) : undefined} muted={o.mute} oncommit={(s) => (kept = s)}>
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
    {#if reading}<p class="note" aria-live="polite">{w('reading')}</p>{/if}
    {#each errors as err (err)}<p class="note bad" role="alert">{err}</p>{/each}
  </div>

  <div class="stack">
    <dl class="spec">
      <div>
        <dt>{w('cut')}</dt>
        <dd>
          <Seg
            label={w('cut')}
            value={mode}
            options={[
              { value: 'fast', label: w('fast') },
              { value: 'exact', label: w('exact') },
            ]}
            onchange={(v) => {
              o.mode = v;
              stopped = false;
            }}
          />
          <span class="note">{mode === 'fast' ? w('fastNote') : w('exactNote')}</span>
        </dd>
      </div>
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
          <dt>{w('starts')}</dt>
          <dd class="fact">
            <span>
              {#if mode === 'fast' && lead !== null && lead < kept.start - 0.005}
                {w('keyAt', { at: formatTime(lead, mark), start: formatTime(kept.start, mark) })}
              {:else if mode === 'fast'}
                {w('onKey', { at: formatTime(real.start, mark) })}
              {:else}
                {formatTime(real.start, mark)}
              {/if}
            </span>
          </dd>
        </div>
        <div>
          <dt>{w('length')}</dt>
          <dd class="fact">
            <span><b>{formatTime(real.end - real.start, mark)}</b> {w('of', { whole: formatTime(opened.duration, mark) })}</span>
            {#if !isTrimmed(kept, opened.duration)}<span class="note">{w('whole')}</span>{/if}
          </dd>
        </div>
        <div>
          <dt>{w('result')}</dt>
          <dd>
            {#if done}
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
              <button type="button" class="btn small" onclick={() => (stopped = false)}>{w('again')}</button>
            {:else if progress !== null}
              <span class="note" aria-live="polite">{w('workingAt', { pct: Math.floor(progress * 100) })}</span>
              <button type="button" class="btn small" onclick={cancel}>{w('cancel')}</button>
            {:else}
              <span class="note" aria-live="polite">{w('working')}</span>
            {/if}
          </dd>
        </div>
      {/if}
    </dl>

    {#if opened}
      <SaveButton {outputs} busy={jobs.busy} zipName="videos" tool={tool.id} />
      <!-- Without its sound, only the video tools: the sound ones would find nothing. -->
      <NextTools items={nextItems} from={tool.id} prefer={['vshrink', 'gif', 'audio']} max={o.mute || !opened.audio ? 2 : 4} />
    {/if}
  </div>
</div>

<style>
  .fact {
    font-variant-numeric: tabular-nums;
  }

  .fact b {
    font-weight: 700;
  }
</style>
