<!--
  F-703 Video to GIF: a stretch of a video (up to 30 seconds, the first five to begin with; the edges
  and the playhead as in Trim a video) as a GIF or as a looping MP4, at 10, 15 or 20 frames a
  second, 320, 480 or 640 px wide (or the video's own width when that's smaller), half to twice as
  fast, whole or cropped to a centred square. An
  estimate shows before it's made; Make draws the frames one at a time (Cancel stops it), then the
  result plays here with its real size (a GIF opens large with a tap), ready to save.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Film } from '@lucide/svelte';
  import DropWell from '../../components/kit/DropWell.svelte';
  import FileRow from '../../components/kit/FileRow.svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import NextTools from '../../components/kit/NextTools.svelte';
  import Enlarge from '../../components/kit/Enlarge.svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { files as filesOf, type Item } from '../../lib/inbox.svelte.ts';
  import { formatBytes, isVideo, outName } from '../../lib/files.ts';
  import { clear } from '../../lib/leave.svelte.ts';
  import { formatNumber } from '../../lib/numbers.ts';
  import type { Output } from '../../lib/save.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import Cutter from '../trim/Cutter.svelte';
  import { codecName, formatLength, opening, spanKey, type Span } from '../trim/trim.ts';
  import { Problem, Stale, closeVideo, opener, thumbnails, type Opened } from '../trim/media.ts';
  import { GIF_MAX, GIF_OPENING, RATES, SPEEDS, estimate, frameTimes, gifFrame, playLength, widthsFor, type Crop, type GifFormat } from './gif.ts';
  import { makeGif, makeLoop, type Settings } from './make.ts';
  import { dock } from '../../lib/dock.ts';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      drop: 'Drop a video here, or choose one',
      dropHint: 'MP4, MOV (as phones record them) or WebM.',
      another: 'Another video',
      format: 'Format',
      gif: 'GIF',
      loop: 'MP4 loop',
      loopNote: 'Silent and far smaller; messengers play it on a loop.',
      rate: 'Frames',
      perSecond: '{n} a second',
      width: 'Width',
      speed: 'Speed',
      crop: 'Crop',
      none: 'None',
      square: 'Square',
      plays: 'Plays',
      playsFor: '{length} · {frames} frames',
      size: 'Size',
      about: 'About {size}',
      big: 'That’s a big GIF: fewer frames, a narrower width or an MP4 loop make it smaller.',
      make: 'Make the GIF',
      makeLoop: 'Make the MP4',
      working: 'Frame {i} of {n}…',
      cancel: 'Cancel',
      result: 'Result',
      made: '{w} × {h} · {frames} frames · {length}',
      reading: 'Reading {name}…',
      notVideo: '{name} isn’t a video.',
      unreadable: 'This browser can’t open {name}.',
      noVideo: '{name} has no picture.',
      cantDecode: 'This browser can’t decode {codec} video, so it can’t take frames from it.',
      cantEncode: 'This browser can’t encode video: make a GIF instead.',
      failed: 'Couldn’t make it from {name}.',
      noFrames: 'This browser can’t show its frames, so it can’t make a GIF of it.',
    },
    de: {
      drop: 'Video hier ablegen oder auswählen',
      dropHint: 'MP4, MOV (wie Handys filmen) oder WebM.',
      another: 'Anderes Video',
      format: 'Format',
      gif: 'GIF',
      loop: 'MP4-Schleife',
      loopNote: 'Ohne Ton und viel kleiner; Messenger spielen es in Schleife.',
      rate: 'Bilder',
      perSecond: '{n} pro Sekunde',
      width: 'Breite',
      speed: 'Tempo',
      crop: 'Zuschnitt',
      none: 'Keiner',
      square: 'Quadrat',
      plays: 'Läuft',
      playsFor: '{length} · {frames} Bilder',
      size: 'Größe',
      about: 'Etwa {size}',
      big: 'Ein großes GIF: weniger Bilder, eine kleinere Breite oder eine MP4-Schleife machen es kleiner.',
      make: 'GIF erstellen',
      makeLoop: 'MP4 erstellen',
      working: 'Bild {i} von {n}…',
      cancel: 'Abbrechen',
      result: 'Ergebnis',
      made: '{w} × {h} · {frames} Bilder · {length}',
      reading: '{name} wird gelesen…',
      notVideo: '{name} ist kein Video.',
      unreadable: 'Dieser Browser kann {name} nicht öffnen.',
      noVideo: '{name} hat kein Bild.',
      cantDecode: 'Dieser Browser kann {codec}-Video nicht dekodieren, also keine Bilder daraus nehmen.',
      cantEncode: 'Dieser Browser kann kein Video kodieren: Mach stattdessen ein GIF.',
      failed: 'Aus {name} ließ sich nichts erstellen.',
      noFrames: 'Dieser Browser kann die Bilder nicht zeigen, also kein GIF daraus machen.',
    },
  });

  // The choices are kept; the video is not.
  const o = remember('gif', { format: 'gif' as GifFormat, fps: 15, width: 480, speed: 1, crop: 'none' as Crop });
  const mark = $derived(shared.decimal);

  let opened = $state.raw<Opened | null>(null);
  let url = $state<string | null>(null);
  let thumbs = $state.raw<HTMLCanvasElement[]>([]);
  /** The video being read, by name. */
  let reading = $state<string | null>(null);
  let errors = $state<string[]>([]);
  let kept = $state<Span>({ start: 0, end: 0 });
  let generation = $state(0);

  function note(text: string) {
    if (!errors.includes(text)) errors = [...errors, text];
  }

  function problemText(file: File, error: unknown): string {
    if (error instanceof Problem) {
      if (error.code === 'noVideo') return w('noVideo', { name: file.name });
      if (error.code === 'cantDecode') return w('cantDecode', { codec: codecName(opened?.codec) || '?' });
      if (error.code === 'cantEncode') return w('cantEncode');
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
      kept = opening(next.duration, GIF_OPENING);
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
    const got = await thumbnails(v, 24, 120, () => opened !== v);
    if (opened === v) thumbs = got;
  }

  function release() {
    stopMaking();
    if (url) URL.revokeObjectURL(url);
    url = null;
    closeVideo(opened);
    opened = null;
    thumbs = [];
  }

  function remove() {
    stopReading();
    release();
    errors = [];
    // Nothing left to lose.
    clear();
  }

  $effect(() => () => untrack(release));

  // ── The settings and what they make ───────────────────────────────────────────────────

  /** How wide the picture is that the frames come from (the square's side when cropped). */
  const srcWidth = $derived(opened ? (o.crop === 'square' ? Math.min(opened.width, opened.height) : opened.width) : 640);
  const widths = $derived(widthsFor(srcWidth));
  /** The width asked for, or the nearest one this video offers. */
  const width = $derived(widths.includes(o.width) ? o.width : widths.reduce((best, x) => (Math.abs(x - o.width) < Math.abs(best - o.width) ? x : best), widths[0]));
  const settings = $derived<Settings>({ format: o.format, fps: RATES.includes(o.fps as never) ? o.fps : 15, width, speed: SPEEDS.includes(o.speed as never) ? o.speed : 1, crop: o.crop });
  const frame = $derived(opened ? gifFrame(opened.width, opened.height, settings.width, settings.crop) : null);
  const count = $derived(frameTimes(kept, settings.fps, settings.speed).length);
  const guess = $derived(frame ? estimate(settings.format, frame.width, frame.height, count, settings.fps) : 0);
  const key = $derived(`${generation}|${spanKey(kept)}|${JSON.stringify(settings)}|${shared.names}`);

  // ── Making it ─────────────────────────────────────────────────────────────────────────

  /** What making made, and for which settings: shown only while they still hold. */
  interface Made {
    key: string;
    output: Output;
    url: string;
    width: number;
    height: number;
    frames: number;
    length: number;
    format: GifFormat;
  }

  let made = $state.raw<Made | null>(null);
  let making = $state<{ key: string; i: number; n: number; bytes: number } | null>(null);
  let failure = $state<string | null>(null);
  let run = 0;

  const result = $derived(made && made.key === key ? made : null);

  async function make() {
    if (!opened || !frame) return;
    const v = opened;
    const k = key;
    const span = { ...kept };
    const s = { ...settings };
    const size = { ...frame };
    const names = shared.names;
    const mine = ++run;
    const stale = () => mine !== run || key !== k || opened !== v;
    failure = null;
    making = { key: k, i: 0, n: count, bytes: 0 };
    try {
      const steps = { stale, progress: (i: number, n: number, bytes: number) => !stale() && (making = { key: k, i, n, bytes }) };
      const blob = s.format === 'gif' ? await makeGif(v, span, s, steps) : await makeLoop(v, span, s, steps);
      if (stale()) return;
      const name = s.format === 'gif' ? outName(v.file.name, '', 'gif', names) : outName(v.file.name, 'loop', 'mp4', names);
      if (made) URL.revokeObjectURL(made.url);
      made = { key: k, output: { blob, name }, url: URL.createObjectURL(blob), width: size.width, height: size.height, frames: making?.n ?? count, length: playLength(span, s.speed), format: s.format };
    } catch (error) {
      if (!(error instanceof Stale) && !stale()) failure = problemText(v.file, error);
    } finally {
      if (mine === run) making = null;
    }
  }

  function stopMaking() {
    run++;
    making = null;
  }

  // A change of settings stops what's being made for the old ones.
  $effect(() => {
    const k = key;
    untrack(() => {
      if (making && making.key !== k) stopMaking();
      failure = null;
    });
  });

  $effect(() => () => untrack(() => made && URL.revokeObjectURL(made.url)));

  const outputs = $derived(result ? [result.output] : null);
  const nextItems = $derived(result ? [{ file: new File([result.output.blob], result.output.name, { type: result.output.blob.type }) }] : null);
  const sizeNow = $derived(making && making.i > 0 ? Math.round((making.bytes / making.i) * making.n) : guess);

  // The inbox (a video dropped on the home, or a result from another tool) goes straight in, once.
  const given = untrack(() => filesOf(items));
  if (given.length) void add(given);
</script>

<div class="cols">
  <div class="stack">
    {#if opened && url}
      {#key generation}
        <Cutter src={url} duration={opened.duration} fps={opened.fps} width={opened.width} height={opened.height} {thumbs} initial={kept} max={GIF_MAX} muted={true} oncommit={(s) => (kept = s)}>
          {#snippet caption()}
            <code>{opened!.width} × {opened!.height}</code>
            <span>{formatLength(opened!.duration, mark)}</span>
            <span>{opened!.format} · {codecName(opened!.codec)}</span>
          {/snippet}
        </Cutter>
      {/key}
      {#if !opened.decodes}<p class="note bad">{w('noFrames')}</p>{/if}
      {#if result}
        <figure class="plate made">
          <div class="frame">
            {#if result.format === 'gif'}
              <img src={result.url} alt={result.output.name} width={result.width} height={result.height} />
              <Enlarge of={() => (result ? { source: result.url, label: result.output.name } : null)} />
            {:else}
              <video src={result.url} width={result.width} height={result.height} loop muted playsinline autoplay></video>
            {/if}
          </div>
          <figcaption>
            <code>{result.output.name}</code>
            <span>{w('made', { w: result.width, h: result.height, frames: result.frames, length: formatLength(result.length, mark) })}</span>
          </figcaption>
        </figure>
      {/if}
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
        <dt>{w('format')}</dt>
        <dd>
          <Seg
            label={w('format')}
            value={o.format}
            options={[
              { value: 'gif' as GifFormat, label: w('gif') },
              { value: 'mp4' as GifFormat, label: w('loop') },
            ]}
            onchange={(v) => (o.format = v)}
          />
          {#if o.format === 'mp4'}<span class="note">{w('loopNote')}</span>{/if}
        </dd>
      </div>
      <div>
        <dt>{w('rate')}</dt>
        <dd>
          <Seg label={w('rate')} value={settings.fps} options={RATES.map((n) => ({ value: n as number, label: `${n} fps`, title: w('perSecond', { n }) }))} onchange={(v) => (o.fps = v)} />
        </dd>
      </div>
      <div>
        <dt>{w('width')}</dt>
        <dd>
          <Seg label={w('width')} value={width} options={widths.map((n) => ({ value: n, label: `${n} px` }))} onchange={(v) => (o.width = v)} />
        </dd>
      </div>
      <div>
        <dt>{w('speed')}</dt>
        <dd>
          <Seg label={w('speed')} value={settings.speed} options={SPEEDS.map((n) => ({ value: n as number, label: `${formatNumber(n, mark, { max: 1 })}×` }))} onchange={(v) => (o.speed = v)} />
        </dd>
      </div>
      <div>
        <dt>{w('crop')}</dt>
        <dd>
          <Seg
            label={w('crop')}
            value={o.crop}
            options={[
              { value: 'none' as Crop, label: w('none') },
              { value: 'square' as Crop, label: w('square') },
            ]}
            onchange={(v) => (o.crop = v)}
          />
        </dd>
      </div>
      {#if opened && frame}
        <div>
          <dt>{w('plays')}</dt>
          <dd class="fact">
            <span><b>{frame.width} × {frame.height}</b> · {w('playsFor', { length: formatLength(playLength(kept, settings.speed), mark), frames: count })}</span>
          </dd>
        </div>
        <div>
          <dt>{result || making ? w('result') : w('size')}</dt>
          <dd>
            {#if result}
              <div class="big"><b>{formatBytes(result.output.blob.size, mark)}</b></div>
            {:else if making}
              <span class="fact">{w('about', { size: formatBytes(sizeNow, mark) })}</span>
              <span class="note" aria-live="polite">{w('working', { i: making.i, n: making.n })}</span>
              <button type="button" class="btn small" onclick={stopMaking}>{w('cancel')}</button>
            {:else}
              <span class="fact">{w('about', { size: formatBytes(sizeNow, mark) })}</span>
              {#if settings.format === 'gif' && guess > 25e6}<span class="note">{w('big')}</span>{/if}
            {/if}
          </dd>
        </div>
      {/if}
    </dl>

    {#if opened}
      {#if failure}<p class="note bad" role="alert">{failure}</p>{/if}
      {#if result}
        <SaveButton {outputs} tool={tool.id} />
        <!-- A GIF would lose its motion in the photo tools; the MP4 goes on to the video ones (it has
             no sound for the sound tools). -->
        {#if result.format === 'mp4'}<NextTools items={nextItems} from={tool.id} prefer={['vshrink', 'trim']} max={2} />{/if}
      {:else if !making}
        <button type="button" class="btn ink make" use:dock onclick={make} disabled={!opened.decodes}>{settings.format === 'gif' ? w('make') : w('makeLoop')}</button>
      {/if}
    {/if}
  </div>
</div>

<style>
  .made img,
  .made video {
    display: block;
    max-width: 100%;
    height: auto;
    image-rendering: auto;
  }

  /* A long file name breaks rather than running off a phone. */
  .made figcaption code {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .fact {
    font-variant-numeric: tabular-nums;
  }

  .fact b {
    font-weight: 700;
  }

  /* Make sits where Save will, sticky at the thumb on a phone as Save is (on the way back's line,
     beside it where they meet: app.css). */
  .make {
    position: sticky;
    bottom: calc(16px + env(safe-area-inset-bottom));
    z-index: 2;
    width: 100%;
    min-height: 54px;
    font-size: 16px;
    font-weight: 700;
  }

  @media (min-width: 760px) {
    .make {
      position: static;
      min-height: 52px;
    }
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
</style>
