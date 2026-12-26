<!--
  F-308 Trim a song: one song, its waveform large, cut on any moment, on a beat or on a bar (the tempo
  and the bar lines found in the song, by Pitcher's detection), with a fade at either end if wanted,
  saved as MP3 (LAME) or 16-bit WAV. Convert audio (F-301) trims too, to a tenth of a second, on the
  way to another format; this is the tool for the cut itself. An MP3 keeps the song's title, artist
  and cover. Nothing is made until something is cut or faded.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { SvelteMap } from 'svelte/reactivity';
  import { Music } from '@lucide/svelte';
  import DropWell from '../../components/kit/DropWell.svelte';
  import FileRow from '../../components/kit/FileRow.svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import NextTools from '../../components/kit/NextTools.svelte';
  import { t, words } from '../../lib/i18n.svelte.ts';
  import { setShared, shared } from '../../lib/settings.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { files as filesOf, type Item } from '../../lib/inbox.svelte.ts';
  import { perFile } from '../../lib/jobs.svelte.ts';
  import { formatBytes, outName } from '../../lib/files.ts';
  import type { Output } from '../../lib/save.ts';
  import { AUDIO_FILES, type Tool } from '../../lib/catalog.ts';
  import { BITRATES, RATE, type Format, type Kbps } from '../audio/audio.ts';
  import { Stale, channelsOf, toMp3, toWav } from '../audio/media.ts';
  import Cutter from './Cutter.svelte';
  import FadeRows from './FadeRows.svelte';
  import { SongDesk } from './desk.svelte.ts';
  import { withTags } from './tags.ts';
  import { formatLength, formatTime, samplesOf, spanKey, type Step } from './songcut.ts';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      drop: 'Drop a song here, or choose one',
      dropHint: 'MP3, M4A, WAV, FLAC or OGG.',
      another: 'Another song',
      reading: 'Reading {name}…',
      cancel: 'Cancel',
      format: 'Format',
      bitrate: 'Bitrate',
      pcm: '16-bit PCM, uncompressed',
      length: 'Length',
      of: 'of {whole}',
      result: 'Result',
      nothing: 'Nothing cut yet. Drag an edge, or type where the part starts and ends.',
      working: 'Cutting… {pct} %',
      stopped: 'Stopped.',
      restart: 'Cut it',
      failed: 'Couldn’t cut {name}.',
    },
    de: {
      drop: 'Song hier ablegen oder auswählen',
      dropHint: 'MP3, M4A, WAV, FLAC oder OGG.',
      another: 'Anderer Song',
      reading: '{name} wird gelesen…',
      cancel: 'Abbrechen',
      format: 'Format',
      bitrate: 'Bitrate',
      pcm: '16-Bit-PCM, unkomprimiert',
      length: 'Länge',
      of: 'von {whole}',
      result: 'Ergebnis',
      nothing: 'Noch nichts geschnitten. Zieh einen Rand oder tipp ein, wo der Teil anfängt und aufhört.',
      working: 'Wird geschnitten… {pct} %',
      stopped: 'Abgebrochen.',
      restart: 'Schneiden',
      failed: '{name} ließ sich nicht schneiden.',
    },
  });

  // How it's cut and saved is kept; the song is not.
  const o = remember('songcut', { step: 'time' as Step, format: 'mp3' as Format, kbps: 320 as Kbps, fadeIn: 0, fadeOut: 0 });
  const mark = $derived(shared.decimal);
  const format = $derived<Format>(o.format === 'wav' ? 'wav' : 'mp3');
  const kbps = $derived<Kbps>(BITRATES.includes(o.kbps) ? o.kbps : 320);
  const fades = $derived({ in: o.fadeIn, out: o.fadeOut });
  const desk = new SongDesk(() => o.step);
  const song = $derived(desk.song);

  function add(list: File[]) {
    if (list[0]) void desk.open(list[0]).then((ok) => ok && (stoppedAt = null));
  }

  $effect(() => () => untrack(() => desk.close()));

  // ── Cutting ───────────────────────────────────────────────────────────────────────────────

  const progress = new SvelteMap<File, number>();
  const jobKey = $derived(`${desk.generation}|${format}|${format === 'mp3' ? kbps : 16}|${spanKey(desk.kept)}|${fades.in}-${fades.out}|${shared.names}`);
  let stoppedAt = $state<string | null>(null);
  const stopped = $derived(stoppedAt === jobKey);
  const touched = $derived(desk.trimmed || fades.in > 0 || fades.out > 0);

  const jobs = perFile<Output>(
    () => (song && touched && !stopped ? [song.file] : []),
    () => jobKey,
    (file, stale) => untrack(() => make(file, stale)),
  );

  async function make(file: File, stale: () => boolean): Promise<Output> {
    const { buffer, tags } = song!;
    const [fmt, rate, names] = [format, kbps, shared.names];
    const parts = samplesOf(channelsOf(buffer), desk.kept, fades, RATE);
    progress.set(file, 0);
    try {
      const run = { stale, progress: (p: number) => progress.set(file, p) };
      const n = parts[0].length;
      const blob = fmt === 'mp3' ? await withTags(await toMp3(parts, 0, n, rate, run), tags) : await toWav(parts, 0, n, run);
      if (stale()) throw new Stale();
      return { blob, name: outName(file.name, 'trimmed', fmt, names) };
    } finally {
      progress.delete(file);
    }
  }

  const job = $derived(song ? jobs.get(song.file) : undefined);
  const done = $derived(touched ? job?.value : undefined);
  const outputs = $derived(done ? [done] : null);
  const nextItems = $derived(done ? [{ file: new File([done.blob], done.name, { type: done.blob.type }) }] : null);

  // The inbox (a song dropped on the home, or a result from another tool) goes straight in, once.
  const given = untrack(() => filesOf(items));
  if (given.length) add(given);
</script>

<div class="cols">
  <div class="stack">
    {#if song}
      <Cutter {desk} step={o.step} onstep={(s) => (o.step = s)} endBar={shared.endBar} onendbar={(v) => setShared('endBar', v, t(v ? 'set.endBar.nowOn' : 'set.endBar.nowOff'))} {fades} oncut={() => desk.playCut(fades)} />
      <FileRow name={song.file.name} meta={`${formatLength(song.duration, mark)} · ${formatBytes(song.file.size, mark)}`} icon={Music} onremove={() => desk.remove()} />
      <DropWell accept={AUDIO_FILES} compact title={w('another')} onfiles={add} />
    {:else}
      <DropWell accept={AUDIO_FILES} title={w('drop')} hint={w('dropHint')} onfiles={add} />
    {/if}
    {#if desk.reading}
      <p class="note reading" aria-live="polite">
        <span>{w('reading', { name: desk.reading })}</span>
        <button type="button" class="btn small" onclick={() => desk.stopReading()}>{w('cancel')}</button>
      </p>
    {/if}
    {#if desk.error}<p class="note bad" role="alert">{desk.error}</p>{/if}
  </div>

  <div class="stack">
    <dl class="spec">
      <FadeRows {fades} onchange={(f) => ((o.fadeIn = f.in), (o.fadeOut = f.out))} />
      <div>
        <dt>{w('format')}</dt>
        <dd>
          <Seg
            label={w('format')}
            value={format}
            options={[
              { value: 'mp3' as Format, label: 'MP3' },
              { value: 'wav' as Format, label: 'WAV' },
            ]}
            onchange={(v) => (o.format = v)}
          />
          {#if format === 'wav'}<span class="note">{w('pcm')}</span>{/if}
        </dd>
      </div>
      {#if format === 'mp3'}
        <div>
          <dt>{w('bitrate')}</dt>
          <dd><Seg label={w('bitrate')} value={kbps} options={BITRATES.map((k) => ({ value: k, label: `${k} kbps` }))} onchange={(v) => (o.kbps = v)} /></dd>
        </div>
      {/if}
      {#if song}
        <div>
          <dt>{w('length')}</dt>
          <dd class="fact">
            {#if desk.trimmed}<span><b>{formatTime(desk.kept.end - desk.kept.start, mark)}</b> {w('of', { whole: formatTime(song.duration, mark) })}</span>{:else}<span>{formatTime(song.duration, mark)}</span>{/if}
          </dd>
        </div>
        <div>
          <dt>{w('result')}</dt>
          <dd>
            {#if !touched}
              <span class="note">{w('nothing')}</span>
            {:else if done}
              <div class="big"><b>{formatBytes(done.blob.size, mark)}</b></div>
            {:else if job?.error !== undefined}
              <span class="note bad" role="alert">{w('failed', { name: song.file.name })}</span>
            {:else if stopped}
              <span class="note">{w('stopped')}</span>
              <button type="button" class="btn small" onclick={() => (stoppedAt = null)}>{w('restart')}</button>
            {:else}
              <span class="note" aria-live="polite">{w('working', { pct: Math.floor((progress.get(song.file) ?? 0) * 100) })}</span>
              <button type="button" class="btn small" onclick={() => (stoppedAt = jobKey)}>{w('cancel')}</button>
            {/if}
          </dd>
        </div>
      {/if}
    </dl>

    {#if song}
      <SaveButton {outputs} busy={jobs.busy} tool={tool.id} />
      <NextTools items={nextItems} from={tool.id} prefer={['songvideo', 'loudness', 'audio']} />
    {/if}
  </div>
</div>

<style>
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

  .fact {
    font-variant-numeric: tabular-nums;
  }

  .fact b {
    font-weight: 700;
  }
</style>
