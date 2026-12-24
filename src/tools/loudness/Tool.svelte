<!--
  F-304 Loudness: how loud a track or a video's sound is, by ITU-R BS.1770-4 and EBU R128 (integrated
  loudness, its range, the momentary and short-term maxima, sample and true peak), its short-term
  loudness over time, and the track brought to −14 (Spotify, YouTube), −16 (Apple Music, podcasts),
  −23 (broadcast) or a target of your own. Gain only, with the true peak kept under −1 dBTP: when the
  gain would push it over, the gain stops there and the tool says how far short it stays. Saved as
  WAV (16 or 24 bit) or MP3. Several files at once: a table, each normalised on its own.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { SvelteMap } from 'svelte/reactivity';
  import { AudioLines, X } from '@lucide/svelte';
  import DropWell from '../../components/kit/DropWell.svelte';
  import FileRow from '../../components/kit/FileRow.svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import NumIn from '../../components/kit/NumIn.svelte';
  import Receipt from '../../components/kit/Receipt.svelte';
  import Line from '../../components/kit/Line.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import NextTools from '../../components/kit/NextTools.svelte';
  import { words, t } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { files as filesOf, type Item } from '../../lib/inbox.svelte.ts';
  import { perFile } from '../../lib/jobs.svelte.ts';
  import { formatBytes, outName, isAudio, isVideo } from '../../lib/files.ts';
  import { formatNumber, parseNumber } from '../../lib/numbers.ts';
  import type { Output } from '../../lib/save.ts';
  import { AUDIO_FILES, VIDEO_FILES, type Tool } from '../../lib/catalog.ts';
  import { formatLength, formatName } from '../audio/audio.ts';
  import Graph from './Graph.svelte';
  import {
    BITRATES,
    CEILING,
    LIMIT,
    MAX_TARGET,
    MIN_TARGET,
    RATE,
    TARGETS,
    level,
    overLimit,
    plan,
    readTarget,
    signed,
    suffixFor,
    type Depth,
    type Format,
    type Kbps,
    type Loudness,
    type Plan,
  } from './loudness.ts';
  import { Problem, Stale, channelsOf, decode, isPhone, measure, probe, toMp3, toWav } from './media.ts';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      drop: 'Drop a track or a video here, or choose one',
      dropHint: 'MP3, WAV, FLAC, M4A, OGG, or a video’s sound. Several at once.',
      add: 'Add sound',
      measured: 'Measured',
      aside: 'EBU R128',
      integrated: 'Integrated',
      range: 'Loudness range',
      rangeShort: 'Range',
      momentary: 'Momentary max',
      shortTerm: 'Short-term max',
      samplePeak: 'Sample peak',
      truePeak: 'True peak',
      graph: 'Short-term loudness',
      target: 'Target',
      streaming: 'Spotify, YouTube, Tidal',
      podcast: 'Apple Music, podcasts',
      broadcast: 'Broadcast (EBU R128)',
      own: 'Own',
      ownLabel: 'Your target in LUFS',
      ownRange: 'A target between {min} and {max} LUFS.',
      gainOnly: 'Gain only, the true peak kept under {ceiling} dBTP. No limiter.',
      format: 'Format',
      depth: 'Bit depth',
      bitrate: 'Bitrate',
      dither: 'With dither',
      rate: '48 kHz',
      result: 'Result',
      gain: 'gain',
      peakAfter: 'True peak afterwards {peak} dBTP.',
      short: 'It stays {short} LU under {target}: louder would push its peaks over {ceiling} dBTP. Only a limiter gets it there, and Fundus doesn’t add one.',
      tooQuiet: '{name} is too quiet to measure (or under {min} s).',
      tooQuietShort: 'Too quiet to measure',
      reading: 'Reading the sound…',
      measuring: 'Measuring {name}… {pct} %',
      writing: 'Writing {name}… {pct} %',
      workingN: 'File {i} of {n}… {pct} %',
      files: '{n} files, each to its own gain',
      cancel: 'Cancel',
      stopped: 'Stopped.',
      restart: 'Start again',
      notSound: '{name} isn’t a sound or a video.',
      unreadable: 'This browser can’t read the sound in {name} ({format}).',
      unreadableBare: 'This browser can’t read the sound in {name}.',
      tooLong: '{name} runs {minutes} minutes, longer than Fundus measures at once on this device: up to {computer} minutes on a computer, {phone} on a phone.',
      failed: 'Couldn’t work on {name}.',
      mp3Stereo: '{name} has {n} channels and an MP3 holds two: it’s saved as WAV.',
      choose: 'Show {name}',
      mono: 'mono',
      stereo: 'stereo',
      channels: '{n} channels',
    },
    de: {
      drop: 'Track oder Video hier ablegen oder auswählen',
      dropHint: 'MP3, WAV, FLAC, M4A, OGG oder den Ton eines Videos. Mehrere auf einmal.',
      add: 'Ton dazu',
      measured: 'Gemessen',
      aside: 'EBU R128',
      integrated: 'Integriert',
      range: 'Lautheitsbereich',
      rangeShort: 'Bereich',
      momentary: 'Momentan max.',
      shortTerm: 'Kurzzeit max.',
      samplePeak: 'Sample Peak',
      truePeak: 'True Peak',
      graph: 'Kurzzeit-Lautheit',
      target: 'Ziel',
      streaming: 'Spotify, YouTube, Tidal',
      podcast: 'Apple Music, Podcasts',
      broadcast: 'Rundfunk (EBU R128)',
      own: 'Eigenes',
      ownLabel: 'Dein Ziel in LUFS',
      ownRange: 'Ein Ziel zwischen {min} und {max} LUFS.',
      gainOnly: 'Nur Verstärkung, der True Peak bleibt unter {ceiling} dBTP. Kein Limiter.',
      format: 'Format',
      depth: 'Bittiefe',
      bitrate: 'Bitrate',
      dither: 'Mit Dither',
      rate: '48 kHz',
      result: 'Ergebnis',
      gain: 'Verstärkung',
      peakAfter: 'True Peak danach {peak} dBTP.',
      short: 'Es bleibt {short} LU unter {target}: lauter würde seine Spitzen über {ceiling} dBTP schieben. Dahin bringt es nur ein Limiter, und Fundus setzt keinen ein.',
      tooQuiet: '{name} ist zu leise zum Messen (oder kürzer als {min} s).',
      tooQuietShort: 'Zu leise zum Messen',
      reading: 'Der Ton wird gelesen…',
      measuring: '{name} wird gemessen… {pct} %',
      writing: '{name} wird geschrieben… {pct} %',
      workingN: 'Datei {i} von {n}… {pct} %',
      files: '{n} Dateien, jede mit eigener Verstärkung',
      cancel: 'Abbrechen',
      stopped: 'Abgebrochen.',
      restart: 'Neu starten',
      notSound: '{name} ist kein Ton und kein Video.',
      unreadable: 'Dieser Browser kann den Ton in {name} ({format}) nicht lesen.',
      unreadableBare: 'Dieser Browser kann den Ton in {name} nicht lesen.',
      tooLong: '{name} dauert {minutes} Minuten, länger als Fundus auf diesem Gerät auf einmal misst: bis zu {computer} Minuten am Computer, {phone} am Handy.',
      failed: 'Mit {name} hat es nicht geklappt.',
      mp3Stereo: '{name} hat {n} Kanäle, und ein MP3 fasst zwei: es wird als WAV gespeichert.',
      choose: '{name} zeigen',
      mono: 'Mono',
      stereo: 'Stereo',
      channels: '{n} Kanäle',
    },
  });

  type Pick = (typeof TARGETS)[number]['id'] | 'own';
  // The target, the format and its depth or bitrate are kept; the sound is not.
  const o = remember('loudness', { pick: 'streaming' as Pick, own: '−18', format: 'wav' as Format, depth: 24 as Depth, kbps: 320 as Kbps });
  const mark = $derived(shared.decimal);
  const format = $derived<Format>(o.format === 'mp3' ? 'mp3' : 'wav');
  const depth = $derived<Depth>(o.depth === 16 ? 16 : 24);
  const kbps = $derived<Kbps>(BITRATES.includes(o.kbps) ? o.kbps : 320);
  const target = $derived(o.pick === 'own' ? readTarget(parseNumber(o.own)) : (TARGETS.find((x) => x.id === o.pick)?.value ?? -14));
  const ceiling = $derived(level(CEILING, mark));

  interface Entry {
    file: File;
    seconds: number;
  }

  /** What a job made: the file (none when the sound is too quiet to measure), the gain it took. */
  interface Made {
    output: Output | null;
    plan: Plan | null;
    /** Saved as WAV though MP3 was chosen (more than two channels). */
    asWav: boolean;
  }

  let entries = $state<Entry[]>([]);
  let adding = $state(0);
  let errors = $state<string[]>([]);
  let chosen = $state<File | null>(null);
  /** Cancel was tapped: nothing is measured or written until it's asked again (or more files come in). */
  let stopped = $state(false);
  /** Each file's measurement, once made: the target and the format don't change it. */
  const measured = new SvelteMap<File, Loudness>();
  const progress = new SvelteMap<File, { what: 'measuring' | 'writing'; p: number }>();

  // ── Words for what went wrong ─────────────────────────────────────────────────────────

  function note(text: string) {
    if (!errors.includes(text)) errors = [...errors, text];
  }

  function problemText(file: File, error: unknown): string {
    if (error instanceof Problem && error.code === 'tooLong') {
      return w('tooLong', { name: file.name, minutes: formatNumber(error.minutes, mark, { max: 1 }), computer: LIMIT.computer, phone: LIMIT.phone });
    }
    if (error instanceof Problem) {
      const name = formatName(file.name, file.type);
      return name ? w('unreadable', { name: file.name, format: name }) : w('unreadableBare', { name: file.name });
    }
    return w('failed', { name: file.name });
  }

  // ── Files in ──────────────────────────────────────────────────────────────────────────

  async function add(list: File[]) {
    errors = [];
    stopped = false;
    adding++;
    const fresh: Entry[] = [];
    const phone = isPhone();
    for (const file of list) {
      if (!isAudio(file) && !isVideo(file)) {
        note(w('notSound', { name: file.name }));
        continue;
      }
      try {
        // The length from the file's head first: one too long is refused before it's decoded.
        const seconds = await probe(file);
        const minutes = overLimit(seconds, phone);
        if (minutes) throw new Problem('tooLong', minutes);
        fresh.push({ file, seconds });
      } catch (error) {
        note(problemText(file, error));
      }
    }
    entries = [...entries, ...fresh];
    if (!chosen && entries.length) chosen = entries[0].file;
    adding--;
  }

  function drop(file: File, error: unknown) {
    if (!entries.some((e) => e.file === file)) return;
    note(problemText(file, error));
    remove(entries.findIndex((e) => e.file === file));
  }

  function remove(i: number) {
    const file = entries[i].file;
    jobs.forget(file);
    measured.delete(file);
    progress.delete(file);
    if (cache?.file === file) cache = null;
    entries = entries.filter((_, k) => k !== i);
    if (chosen === file) chosen = entries[0]?.file ?? null;
  }

  // ── The work: decoded once per job (the last one kept), measured once, written per option ───

  let cache: { file: File; buffer: AudioBuffer } | null = null;

  async function bufferOf(file: File): Promise<AudioBuffer> {
    if (cache?.file === file) return cache.buffer;
    const buffer = await decode(file);
    const minutes = overLimit(buffer.duration, isPhone());
    if (minutes) throw new Problem('tooLong', minutes);
    cache = { file, buffer };
    return buffer;
  }

  const jobKey = $derived(`${Number.isFinite(target) ? target : 'none'}|${format}|${format === 'wav' ? depth : kbps}|${shared.names}`);

  const jobs = perFile<Made>(
    () => (stopped ? [] : entries.map((e) => e.file)),
    () => jobKey,
    (file, stale) => untrack(() => work(file, stale)),
  );

  async function work(file: File, stale: () => boolean): Promise<Made> {
    const goal = target;
    const fmt = format;
    const bits = depth;
    const rate = kbps;
    const names = shared.names;
    try {
      const buffer = await bufferOf(file);
      if (stale()) throw new Stale();
      const channels = channelsOf(buffer);
      let stats = measured.get(file);
      if (!stats) {
        progress.set(file, { what: 'measuring', p: 0 });
        stats = await measure(channels, { stale, progress: (p) => progress.set(file, { what: 'measuring', p }) });
        measured.set(file, stats);
      }
      const p = plan(stats, goal);
      if (!p) return { output: null, plan: null, asWav: false };
      const asWav = fmt === 'mp3' && channels.length > 2;
      const run = { stale, progress: (q: number) => progress.set(file, { what: 'writing', p: q }) };
      progress.set(file, { what: 'writing', p: 0 });
      const blob = fmt === 'mp3' && !asWav ? await toMp3(channels, p.gain, rate, run) : await toWav(channels, p.gain, bits, run);
      const name = outName(file.name, suffixFor(goal), fmt === 'mp3' && !asWav ? 'mp3' : 'wav', names);
      return { output: { blob, name }, plan: p, asWav };
    } catch (error) {
      if (!(error instanceof Stale) && !stale()) queueMicrotask(() => drop(file, error));
      throw error;
    } finally {
      progress.delete(file);
    }
  }

  /** Stops the measuring or writing between slices; the files, their measurements and the options stay. */
  function cancel() {
    stopped = true;
  }

  const outputs = $derived.by(() => {
    if (adding || !entries.length || !jobs.ready) return null;
    const list = entries.map((e) => jobs.get(e.file)?.value?.output).filter((x): x is Output => !!x);
    const used = new Set<string>();
    const named = list.map((out) => {
      let name = out.name;
      for (let k = 2; used.has(name); k++) name = out.name.replace(/(\.[^.]+)?$/, `-${k}$1`);
      used.add(name);
      return name === out.name ? out : { ...out, name };
    });
    return named.length ? named : null;
  });
  const nextItems = $derived(outputs?.length === 1 ? [{ file: new File([outputs[0].blob], outputs[0].name, { type: outputs[0].blob.type }) }] : null);

  // ── What shows ────────────────────────────────────────────────────────────────────────

  const shown = $derived(entries.find((e) => e.file === chosen) ?? entries[0]);
  const stats = $derived(shown ? measured.get(shown.file) : undefined);
  const shownPlan = $derived(stats ? plan(stats, target) : null);
  const several = $derived(entries.length > 1);
  const working = $derived.by(() => {
    const i = entries.findIndex((e) => progress.has(e.file));
    if (i < 0) return null;
    const p = progress.get(entries[i].file)!;
    return { i, entry: entries[i], what: p.what, pct: Math.floor(p.p * 100) };
  });
  const wavNotes = $derived(entries.filter((e) => jobs.get(e.file)?.value?.asWav).map((e) => w('mp3Stereo', { name: e.file.name, n: measured.get(e.file)?.channels ?? 3 })));
  const quiet = $derived(entries.filter((e) => measured.has(e.file) && !Number.isFinite(measured.get(e.file)!.integrated)));
  const before = $derived(entries.reduce((sum, e) => sum + e.file.size, 0));
  const after = $derived(outputs ? outputs.reduce((sum, out) => sum + out.blob.size, 0) : 0);

  const channelWord = (n: number) => (n <= 1 ? w('mono') : n === 2 ? w('stereo') : w('channels', { n }));
  const plain = (v: number) => (Number.isFinite(v) ? formatNumber(Math.round(v * 10) / 10, mark, { min: 1, max: 1, group: false }) : null);

  function rowMeta(e: Entry): string {
    const s = measured.get(e.file);
    const done = jobs.get(e.file)?.value?.output;
    const bits = [formatLength(s?.seconds ?? e.seconds, mark)];
    if (s) bits.push(channelWord(s.channels));
    bits.push(done ? `${formatBytes(e.file.size, mark)} → ${formatBytes(done.blob.size, mark)}` : formatBytes(e.file.size, mark));
    const p = progress.get(e.file);
    if (p) bits.push(`${Math.floor(p.p * 100)} %`);
    return bits.join(' · ');
  }

  const targetOptions = $derived([
    ...TARGETS.map((x) => ({ value: x.id as Pick, label: `${level(x.value, mark).replace(/[.,]0$/, '')} LUFS` })),
    { value: 'own' as Pick, label: w('own') },
  ]);
  const targetNote = $derived(o.pick === 'own' ? null : w(o.pick));

  // The inbox (a sound dropped on the home, or a result from another tool) goes in once, last.
  const given = untrack(() => filesOf(items));
  if (given.length) void add(given);
</script>

<div class="cols">
  <div class="stack">
    {#if shown}
      <figure class="plate">
        {#if stats}
          <Graph curve={stats.shortTerm} seconds={stats.seconds} target={Number.isFinite(target) ? target : null} integrated={stats.integrated} />
        {:else}
          <div class="waiting"><span class="note" aria-live="polite">{stopped ? w('stopped') : working?.what === 'measuring' ? w('measuring', { name: working.entry.file.name, pct: working.pct }) : w('reading')}</span></div>
        {/if}
        <figcaption>
          <code>{w('graph')}</code>
          {#if several}<span>{shown.file.name}</span>{/if}
        </figcaption>
      </figure>
    {/if}

    {#if several}
      <div class="table" role="group" aria-label={w('measured')}>
        <div class="head" aria-hidden="true">
          <span class="cells">
            <span>{w('integrated')}<i>LUFS</i></span><span>{w('rangeShort')}<i>LU</i></span><span>{w('truePeak')}<i>dBTP</i></span><span>{w('gain')}<i>dB</i></span>
          </span>
        </div>
        {#each entries as e, i (e.file)}
          {@const s = measured.get(e.file)}
          {@const p = s ? plan(s, target) : null}
          {@const pr = progress.get(e.file)}
          <div class="row" class:on={e.file === shown?.file} data-row={e.file.name}>
            <button type="button" class="pick" aria-pressed={e.file === shown?.file} aria-label={w('choose', { name: e.file.name })} onclick={() => (chosen = e.file)}>
              <b class="name">{e.file.name}</b>
              {#if s && Number.isFinite(s.integrated)}
                <span class="fig" data-i={s.integrated.toFixed(2)}><span class="sr">{w('integrated')}</span>{level(s.integrated, mark)}</span>
                <span class="fig"><span class="sr">{w('range')}</span>{level(s.range, mark)}</span>
                <span class="fig"><span class="sr">{w('truePeak')}</span>{level(s.truePeak, mark)}</span>
                <span class="fig gain"><span class="sr">{w('gain')}</span>{p ? signed(p.gain, mark) : '–'}</span>
              {:else if s}
                <span class="wide note">{w('tooQuietShort')}</span>
              {:else}
                <span class="wide note">{pr ? `${Math.floor(pr.p * 100)} %` : '…'}</span>
              {/if}
            </button>
            <button type="button" class="x" onclick={() => remove(i)} aria-label={`${t('tool.remove')}: ${e.file.name}`} title={t('tool.remove')}><X aria-hidden="true" /></button>
          </div>
        {/each}
      </div>
    {:else if shown}
      <FileRow name={shown.file.name} meta={rowMeta(shown)} icon={AudioLines} onremove={() => remove(0)} />
    {/if}

    {#if entries.length}
      <DropWell accept="{AUDIO_FILES},{VIDEO_FILES}" multiple compact title={w('add')} onfiles={add} />
    {:else}
      <DropWell accept="{AUDIO_FILES},{VIDEO_FILES}" multiple title={w('drop')} hint={w('dropHint')} onfiles={add} />
    {/if}
    {#if adding}<p class="note" aria-live="polite">{w('reading')}</p>{/if}
    {#each errors as err (err)}<p class="note bad" role="alert">{err}</p>{/each}
    {#each quiet as q (q.file)}<p class="note">{w('tooQuiet', { name: q.file.name, min: formatNumber(0.4, mark, { max: 1 }) })}</p>{/each}

    {#if stats && Number.isFinite(stats.integrated)}
      <Receipt title={w('measured')} aside={several ? shown!.file.name : w('aside')}>
        <Line label={w('integrated')} value={`${level(stats.integrated, mark)} LUFS`} copy={plain(stats.integrated)} hl />
        <Line label={w('range')} value={`${level(stats.range, mark)} LU`} copy={plain(stats.range)} />
        <Line label={w('momentary')} value={`${level(stats.momentaryMax, mark)} LUFS`} copy={plain(stats.momentaryMax)} />
        <Line label={w('shortTerm')} value={`${level(stats.shortTermMax, mark)} LUFS`} copy={plain(stats.shortTermMax)} />
        <Line label={w('samplePeak')} value={`${level(stats.samplePeak, mark)} dBFS`} copy={plain(stats.samplePeak)} />
        <Line label={w('truePeak')} value={`${level(stats.truePeak, mark)} dBTP`} copy={plain(stats.truePeak)} />
      </Receipt>
    {/if}
  </div>

  <div class="stack">
    <dl class="spec">
      <div>
        <dt>{w('target')}</dt>
        <dd>
          <Seg label={w('target')} value={o.pick} options={targetOptions} onchange={(v) => (o.pick = v)} />
          {#if o.pick === 'own'}
            <NumIn label={w('ownLabel')} value={o.own} unit="LUFS" size="mid" width="180px" inputmode="text" oninput={(v) => (o.own = v)} />
            {#if !Number.isFinite(target)}<span class="note bad" role="alert">{w('ownRange', { min: level(MIN_TARGET, mark).replace(/[.,]0$/, ''), max: level(MAX_TARGET, mark).replace(/[.,]0$/, '') })}</span>{/if}
          {:else if targetNote}
            <span class="note">{targetNote}</span>
          {/if}
          <span class="note">{w('gainOnly', { ceiling })}</span>
        </dd>
      </div>
      <div>
        <dt>{w('format')}</dt>
        <dd>
          <Seg
            label={w('format')}
            value={format}
            options={[
              { value: 'wav', label: 'WAV' },
              { value: 'mp3', label: 'MP3' },
            ]}
            onchange={(v) => (o.format = v)}
          />
          <span class="note">{w('rate')}</span>
        </dd>
      </div>
      {#if format === 'wav'}
        <div>
          <dt>{w('depth')}</dt>
          <dd>
            <Seg
              label={w('depth')}
              value={depth}
              options={[
                { value: 16, label: '16-bit' },
                { value: 24, label: '24-bit' },
              ]}
              onchange={(v) => (o.depth = v)}
            />
            {#if depth === 16}<span class="note">{w('dither')}</span>{/if}
          </dd>
        </div>
      {:else}
        <div>
          <dt>{w('bitrate')}</dt>
          <dd>
            <Seg label={w('bitrate')} value={kbps} options={BITRATES.map((k) => ({ value: k, label: `${k} kbps` }))} onchange={(v) => (o.kbps = v)} />
          </dd>
        </div>
      {/if}
      {#if shown}
        <div>
          <dt>{w('result')}</dt>
          <dd>
            {#if stats && shownPlan}
              <div class="big" data-result={shownPlan.result.toFixed(2)} data-gain={shownPlan.gain.toFixed(2)}>
                <b>{level(shownPlan.result, mark)} LUFS</b>
                <s>{level(stats.integrated, mark)}</s>
                <em>{signed(shownPlan.gain, mark)} dB</em>
              </div>
              {#if shownPlan.short > 0}
                <span class="note short" data-short={shownPlan.short.toFixed(2)}>{w('short', { short: level(shownPlan.short, mark), target: level(target, mark), ceiling })}</span>
              {:else}
                <span class="note">{w('peakAfter', { peak: level(shownPlan.peak, mark) })}</span>
              {/if}
              {#if several && outputs}<span class="note">{w('files', { n: outputs.length })} · {formatBytes(after, mark)} <s>{formatBytes(before, mark)}</s></span>{/if}
            {:else if stats && !Number.isFinite(target)}
              <span class="note">–</span>
            {:else if stats}
              <span class="note">{w('tooQuietShort')}</span>
            {:else if stopped}
              <!-- Said once, below. -->
            {:else if working}
              <span class="note" aria-live="polite">
                {#if several}{w('workingN', { i: working.i + 1, n: entries.length, pct: working.pct })}{:else}{w(working.what, { name: working.entry.file.name, pct: working.pct })}{/if}
              </span>
            {:else}
              <span class="note" aria-live="polite">{w('reading')}</span>
            {/if}
            {#if stats && shownPlan && working && !several && !stopped}
              <span class="note" aria-live="polite">{w(working.what, { name: working.entry.file.name, pct: working.pct })}</span>
            {/if}
            {#if stopped}
              <span class="note">{w('stopped')}</span>
              <button type="button" class="btn small" onclick={() => (stopped = false)}>{w('restart')}</button>
            {:else if jobs.busy && !outputs}
              <button type="button" class="btn small" onclick={cancel}>{w('cancel')}</button>
            {/if}
          </dd>
        </div>
      {/if}
    </dl>
    {#each wavNotes as n (n)}<p class="note">{n}</p>{/each}

    {#if entries.length}
      <SaveButton {outputs} busy={jobs.busy || adding > 0} zipName="loudness" tool={tool.id} />
      <NextTools items={nextItems} from={tool.id} />
    {/if}
  </div>
</div>

<style>
  .waiting {
    display: grid;
    place-items: center;
    height: 150px;
    border: 1px solid var(--ink);
    background: var(--sunk);
  }

  @media (min-width: 760px) {
    .waiting {
      height: 200px;
    }
  }

  .table {
    display: grid;
    border-top: 1.5px solid var(--ink);
  }

  .head {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 40px;
    padding: 8px 0 6px;
    border-bottom: 1px solid var(--rule);
  }

  .cells {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0 10px;
    padding: 0 4px 0 10px;
  }

  .cells > span {
    display: grid;
    font-family: var(--mono);
    font-size: 9px;
    line-height: 1.35;
    text-transform: uppercase;
    color: var(--ink-2);
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .cells i {
    font-style: normal;
    text-transform: none;
  }

  .row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    border-bottom: 1px solid var(--rule);
  }

  .row.on {
    box-shadow: inset 3px 0 0 var(--ink);
  }

  .pick {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 2px 10px;
    padding: 9px 4px 9px 10px;
    text-align: left;
    min-width: 0;
    min-height: 44px;
  }

  .name {
    grid-column: 1 / -1;
    font-size: 15px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row.on .name {
    font-weight: 800;
  }

  .fig {
    display: grid;
    font-family: var(--mono);
    font-size: 14px;
    font-variant-numeric: tabular-nums;
    min-width: 0;
  }

  .wide {
    grid-column: 1 / -1;
  }

  .x {
    width: 40px;
    height: 40px;
    display: grid;
    place-items: center;
  }

  .x :global(svg) {
    width: 18px;
    height: 18px;
  }

  .short {
    color: var(--ink);
  }
</style>
