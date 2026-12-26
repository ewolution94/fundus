<!--
  F-202 Shrink a video: to a size someone names ("under 25 MB for an e-mail"). The target leaves
  so many bits a second for the picture once the sound has its 96 kb/s (none when it's left out);
  that bitrate picks the height (480p, 720p, 1080p) unless the person does. Encoded again as an
  H.264 and AAC MP4 that starts playing before it has fully loaded; once more a little lower if the
  first comes out over. A target out of reach for that length is said plainly, before any work, and
  a result is never bigger than the original. The frames a second can come down too (60 to 30, as long
  as it was; F-204 had that until 2026-12-26), and then a video under its target already is made
  again at its own size, for the rate alone. Cancel holds until the target, the size, the rate, the
  sound or the video changes.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Film } from '@lucide/svelte';
  import DropWell from '../../components/kit/DropWell.svelte';
  import FileRow from '../../components/kit/FileRow.svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import Check from '../../components/kit/Check.svelte';
  import NumIn from '../../components/kit/NumIn.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import NextTools from '../../components/kit/NextTools.svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { files as filesOf, type Item } from '../../lib/inbox.svelte.ts';
  import { perFile } from '../../lib/jobs.svelte.ts';
  import { formatBytes, isVideo, outName } from '../../lib/files.ts';
  import { formatNumber, parseNumber } from '../../lib/numbers.ts';
  import { clear } from '../../lib/leave.svelte.ts';
  import type { Output } from '../../lib/save.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import { codecName, formatLength, formatRate } from '../trim/trim.ts';
  import { Problem, Stale, closeVideo, opener, type Opened } from '../trim/media.ts';
  import { HEIGHTS, RATES, TARGETS, leastBytes, mb, plan as planFor, rateFor, thinned, type Height, type Rate } from './vshrink.ts';
  import { encoders, shrinkVideo, type Encoders, type Shrunk } from './encode.ts';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      drop: 'Drop a video here, or choose one',
      dropHint: 'MP4, MOV (as phones record them) or WebM.',
      another: 'Another video',
      target: 'Target',
      own: 'Own',
      ownLabel: 'Your own target in MB',
      size: 'Size',
      auto: 'Auto',
      autoNote: 'Auto picks {h}p for {rate}.',
      higher: 'The video is {h}p already.',
      rate: 'Frames a second',
      asIs: 'As it is',
      fewer: '{from} → {to} fps. It stays as long as it is.',
      notFewer: 'This video has {fps} fps.',
      sound: 'Sound',
      mute: 'Leave out the sound',
      muteHint: 'More room for the picture.',
      noSound: 'This video has no sound.',
      picture: 'Picture',
      length: 'Length',
      result: 'Result',
      reading: 'Reading {name}…',
      working: 'Shrinking… {pct} %',
      again: 'A little smaller… {pct} %',
      cancel: 'Cancel',
      stopped: 'Stopped.',
      restart: 'Shrink it',
      show: 'Show',
      original: 'Original',
      shrunk: 'Shrunk',
      already: 'It’s {size} already, under {target}: nothing to shrink. Pick a smaller target.',
      tooSmall: '{target} is too small for {length} of video: it takes at least {least}.',
      tooSmallMute: '{target} is too small for {length} of video: it takes at least {least}, or {mute} without the sound.',
      over: 'Even a little smaller it’s {size}, over {target}: try a bigger target, or leave out the sound.',
      notSmaller: 'It wouldn’t get smaller than the {size} it is now. Nothing to save.',
      notVideo: '{name} isn’t a video.',
      unreadable: 'This browser can’t open {name}.',
      noVideo: '{name} has no picture: Convert audio takes its sound.',
      cantDecode: 'This browser can’t decode {codec} video, so it can’t shrink {name}.',
      cantEncode: 'This browser can’t encode video, so it can’t shrink anything.',
      fallback: 'This browser can’t write H.264: it saves {codec}, which some players can’t play.',
      noAudioEncoder: 'This browser can’t encode sound: the video is saved without it.',
      failed: 'Couldn’t shrink {name}.',
      tooBig: 'A video of {size} is too big for this browser’s memory, and this window can’t write to the device (a private window can’t). Pick a smaller target.',
      noSpace: 'This device’s storage is full: there’s no room for a video of {size}. Pick a smaller target, or make room.',
      typeTarget: 'Type a size in MB, like {a} or {b}.',
    },
    de: {
      drop: 'Video hier ablegen oder auswählen',
      dropHint: 'MP4, MOV (wie Handys filmen) oder WebM.',
      another: 'Anderes Video',
      target: 'Ziel',
      own: 'Eigenes',
      ownLabel: 'Dein eigenes Ziel in MB',
      size: 'Größe',
      auto: 'Auto',
      autoNote: 'Auto nimmt {h}p für {rate}.',
      higher: 'Das Video hat schon {h}p.',
      rate: 'Bilder pro Sekunde',
      asIs: 'Wie es ist',
      fewer: '{from} → {to} fps. Es bleibt so lang, wie es ist.',
      notFewer: 'Dieses Video hat {fps} fps.',
      sound: 'Ton',
      mute: 'Ton weglassen',
      muteHint: 'Mehr Platz fürs Bild.',
      noSound: 'Dieses Video hat keinen Ton.',
      picture: 'Bild',
      length: 'Länge',
      result: 'Ergebnis',
      reading: '{name} wird gelesen…',
      working: 'Wird verkleinert… {pct} %',
      again: 'Noch etwas kleiner… {pct} %',
      cancel: 'Abbrechen',
      stopped: 'Abgebrochen.',
      restart: 'Verkleinern',
      show: 'Zeigen',
      original: 'Original',
      shrunk: 'Verkleinert',
      already: 'Es hat schon {size}, unter {target}: nichts zu verkleinern. Nimm ein kleineres Ziel.',
      tooSmall: '{target} ist zu klein für {length} Video: es braucht mindestens {least}.',
      tooSmallMute: '{target} ist zu klein für {length} Video: es braucht mindestens {least}, ohne Ton {mute}.',
      over: 'Auch etwas kleiner sind es {size}, über {target}: versuch ein größeres Ziel oder lass den Ton weg.',
      notSmaller: 'Kleiner als die {size}, die es jetzt hat, wird es nicht. Nichts zu speichern.',
      notVideo: '{name} ist kein Video.',
      unreadable: 'Dieser Browser kann {name} nicht öffnen.',
      noVideo: '{name} hat kein Bild: Audio umwandeln nimmt seinen Ton.',
      cantDecode: 'Dieser Browser kann {codec}-Video nicht dekodieren, also {name} nicht verkleinern.',
      cantEncode: 'Dieser Browser kann kein Video kodieren, also nichts verkleinern.',
      fallback: 'Dieser Browser kann kein H.264 schreiben: er speichert {codec}, das manche Player nicht abspielen.',
      noAudioEncoder: 'Dieser Browser kann keinen Ton kodieren: das Video wird ohne gespeichert.',
      failed: '{name} ließ sich nicht verkleinern.',
      tooBig: 'Ein Video von {size} ist zu viel für den Arbeitsspeicher dieses Browsers, und dieses Fenster darf nichts aufs Gerät schreiben (ein privates darf es nicht). Nimm ein kleineres Ziel.',
      noSpace: 'Der Speicherplatz dieses Geräts ist voll: kein Platz für ein Video von {size}. Nimm ein kleineres Ziel oder schaff Platz.',
      typeTarget: 'Gib eine Größe in MB ein, etwa {a} oder {b}.',
    },
  });

  type Choice = '10' | '25' | '50' | '100' | 'own';
  type Asked = 'auto' | '480' | '720' | '1080';
  type AskedRate = 'as' | '60' | '30' | '25' | '24';
  // The target, the size, the rate and the sound are kept; the video is not.
  const o = remember('vshrink', { target: '25' as Choice, own: '', height: 'auto' as Asked, rate: 'as' as AskedRate, mute: false });
  const mark = $derived(shared.decimal);
  const example = $derived({ a: formatNumber(8, mark), b: formatNumber(19.5, mark, { max: 1 }) });

  /** What shrinking made. */
  interface Made {
    output: Output;
    video: number;
    width: number;
    height: number;
    tries: number;
    over: boolean;
    drop: Shrunk['drop'];
  }

  /** Thrown when the result would be no smaller than the original. */
  class NotSmaller extends Error {}

  let opened = $state.raw<Opened | null>(null);
  let url = $state<string | null>(null);
  /** The video being read, by name. */
  let reading = $state<string | null>(null);
  let errors = $state<string[]>([]);
  let progress = $state<{ attempt: number; pct: number } | null>(null);
  let generation = $state(0);
  let codecs = $state<Encoders | null>(null);
  void encoders().then((c) => (codecs = c));

  function note(text: string) {
    if (!errors.includes(text)) errors = [...errors, text];
  }

  // ── The target ────────────────────────────────────────────────────────────────────────

  // A typed target counts once the typing pauses, so "19" doesn't start a shrink to 1 MB first.
  let ownSettled = $state(untrack(() => o.own));
  $effect(() => {
    const typed = o.own;
    const timer = setTimeout(() => (ownSettled = typed), 700);
    return () => clearTimeout(timer);
  });
  const ownMb = $derived(parseNumber(ownSettled));
  const targetMb = $derived(o.target === 'own' ? (Number.isFinite(ownMb) && ownMb > 0 ? ownMb : NaN) : Number(o.target));
  const target = $derived(Number.isFinite(targetMb) ? mb(targetMb) : NaN);
  const targetText = $derived(Number.isFinite(target) ? formatBytes(target, mark) : '');
  /** The rate it's brought down to; null where the video has no more than that, or as it is. */
  const rate = $derived(opened ? rateFor(o.rate === 'as' ? 'as' : (Number(o.rate) as Rate), opened.fps) : null);
  const under = $derived(!!opened && Number.isFinite(target) && opened.file.size <= target);
  const asked = $derived<Height | 'auto' | 'same'>(o.height !== 'auto' ? (Number(o.height) as Height) : under ? 'same' : 'auto');
  const picture = $derived(opened ? { width: opened.width, height: opened.height, bps: thinned(opened.videoBps, opened.fps, rate) } : null);
  const sound = $derived(!!opened?.audio && !o.mute && !!codecs?.audio);

  const plan = $derived(opened && picture && Number.isFinite(target) ? planFor(target, opened.duration, sound, picture, asked) : null);
  const autoPlan = $derived(opened && picture && !under && Number.isFinite(target) ? planFor(target, opened.duration, sound, picture, 'auto') : null);
  /** Small enough, and no fewer frames asked for: nothing to do. */
  const already = $derived(under && !rate);
  const short = $derived(opened ? Math.min(opened.width, opened.height) : 0);

  // ── The video in ──────────────────────────────────────────────────────────────────────

  function problemText(file: File, error: unknown): string {
    if (error instanceof Problem) {
      if (error.code === 'noVideo') return w('noVideo', { name: file.name });
      if (error.code === 'cantDecode') return w('cantDecode', { codec: codecName(opened?.codec) || '?', name: file.name });
      if (error.code === 'cantEncode') return w('cantEncode');
      if (error.code === 'tooBig') return w('tooBig', { size: targetText });
      if (error.code === 'noSpace') return w('noSpace', { size: targetText });
      return w('unreadable', { name: file.name });
    }
    if (error instanceof NotSmaller) return w('notSmaller', { size: formatBytes(file.size, mark) });
    return w('failed', { name: file.name });
  }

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
      stoppedAt = null;
      view = 'original';
      generation++;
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

  function release() {
    if (url) URL.revokeObjectURL(url);
    url = null;
    if (opened) jobs.forget(opened.file);
    closeVideo(opened);
    opened = null;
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

  // ── Shrinking ─────────────────────────────────────────────────────────────────────────

  const jobKey = $derived(`${generation}|${target}|${plan?.width}x${plan?.height}@${plan?.video}|${rate}|${sound}|${codecs?.video}|${shared.names}`);
  /** The shrink Cancel stopped: it stays stopped until the target, the size, the sound or the video
   *  changes, or Shrink it is tapped. */
  let stoppedAt = $state<string | null>(null);
  const stopped = $derived(stoppedAt === jobKey);
  const ready = $derived(!!opened && !!plan && !plan.tooSmall && !already && !!codecs?.video && !stopped);

  const jobs = perFile<Made>(
    () => (ready && opened ? [opened.file] : []),
    () => jobKey,
    (file, stale) => untrack(() => make(file, stale)),
    (made) => void made.drop(),
  );

  async function make(file: File, stale: () => boolean): Promise<Made> {
    const v = opened!;
    const p = plan!;
    const bytes = target;
    const to = rate;
    const suffix = under && to ? `${to}fps` : 'small';
    const names = shared.names;
    progress = { attempt: 1, pct: 0 };
    try {
      const done = await shrinkVideo(v, p, bytes, codecs!, sound, to, {
        stale,
        progress: (x) => !stale() && progress && (progress = { ...progress, pct: Math.floor(x * 100) }),
        attempt: (n) => !stale() && (progress = { attempt: n, pct: 0 }),
      });
      // Fewer frames were asked for by themselves: those are the result, whatever it weighs.
      if (!to && done.blob.size >= file.size) {
        await done.drop();
        throw new NotSmaller();
      }
      return { output: { blob: done.blob, name: outName(file.name, suffix, 'mp4', names) }, video: done.video, width: done.width, height: done.height, tries: done.tries, over: done.blob.size > bytes, drop: done.drop };
    } finally {
      if (!stale()) progress = null;
    }
  }

  function cancel() {
    stoppedAt = jobKey;
    progress = null;
  }

  const job = $derived(opened ? jobs.get(opened.file) : undefined);
  const done = $derived(job?.value);
  const failed = $derived(job && job.error !== undefined && !(job.error instanceof Stale) ? problemText(opened!.file, job.error) : null);
  const outputs = $derived(done ? [done.output] : null);
  const nextItems = $derived(done ? [{ file: new File([done.output.blob], done.output.name, { type: 'video/mp4' }) }] : null);
  const percent = (a: number, b: number) => `−${formatNumber(Math.max(0, (1 - b / a) * 100), mark, { max: 0 })} %`;

  /** What the target needs at least, for the words when it's out of reach. */
  const least = $derived(opened ? { with: leastBytes(opened.duration, true), without: leastBytes(opened.duration, false) } : null);
  const tooSmallText = $derived.by(() => {
    if (!opened || !plan?.tooSmall || !least) return '';
    const length = formatLength(opened.duration, mark);
    // Rounded up, so the size said is enough: to a tenth of a MB below 10 MB, whole MB above.
    const up = (n: number) => formatBytes(n < 1e7 ? Math.ceil(n / 1e5) * 1e5 : Math.ceil(n / 1e6) * 1e6, mark);
    return sound
      ? w('tooSmallMute', { target: targetText, length, least: up(least.with), mute: up(least.without) })
      : w('tooSmall', { target: targetText, length, least: up(least.without) });
  });

  // ── The preview: the original, or what it became ─────────────────────────────────────

  let view = $state<'original' | 'shrunk'>('original');
  let shrunkUrl = $state<string | null>(null);
  $effect(() => {
    const blob = done?.output.blob;
    const next = blob ? URL.createObjectURL(blob) : null;
    shrunkUrl = next;
    if (!next) view = 'original';
    return () => {
      if (next) URL.revokeObjectURL(next);
    };
  });

  // The inbox (a video dropped on the home, or a result from another tool) goes straight in, once.
  const given = untrack(() => filesOf(items));
  if (given.length) void add(given);
</script>

<div class="cols">
  <div class="stack">
    {#if opened && url}
      <figure class="plate">
        <div class="frame">
          <!-- svelte-ignore a11y_media_has_caption -->
          <video src={view === 'shrunk' && shrunkUrl ? shrunkUrl : url} controls playsinline preload="metadata"></video>
        </div>
        <figcaption>
          <code>{opened.width} × {opened.height}</code>
          <span>{formatLength(opened.duration, mark)}</span>
          <span>{opened.format} · {codecName(opened.codec)}{opened.audio ? ` · ${codecName(opened.audioCodec)}` : ''}</span>
          {#if opened.videoBps}<span>{formatRate(opened.videoBps, mark)}</span>{/if}
        </figcaption>
      </figure>
      {#if shrunkUrl}
        <Seg
          label={w('show')}
          value={view}
          options={[
            { value: 'original', label: w('original') },
            { value: 'shrunk', label: w('shrunk') },
          ]}
          onchange={(v) => (view = v)}
        />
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
        <dt>{w('target')}</dt>
        <dd>
          <Seg
            label={w('target')}
            value={o.target}
            options={[...TARGETS.map((n) => ({ value: String(n) as Choice, label: `${n} MB` })), { value: 'own' as Choice, label: w('own') }]}
            onchange={(v) => (o.target = v)}
          />
          {#if o.target === 'own'}
            <NumIn value={o.own} label={w('ownLabel')} unit="MB" size="mid" width="160px" oninput={(v) => (o.own = v)} />
            {#if o.own.trim() && !Number.isFinite(targetMb)}<span class="note bad" role="alert">{w('typeTarget', example)}</span>{/if}
          {/if}
        </dd>
      </div>
      <div>
        <dt>{w('size')}</dt>
        <dd>
          <Seg
            label={w('size')}
            value={o.height}
            options={[
              { value: 'auto' as Asked, label: w('auto') },
              ...HEIGHTS.map((h) => ({
                value: String(h) as Asked,
                label: `${h}p`,
                disabled: !!opened && h > short && h !== HEIGHTS[0],
                title: opened && h > short ? w('higher', { h: short }) : undefined,
              })),
            ]}
            onchange={(v) => (o.height = v)}
          />
          {#if autoPlan && o.height === 'auto' && !autoPlan.tooSmall}
            <span class="note">{w('autoNote', { h: Math.min(autoPlan.cap, short), rate: formatRate(autoPlan.video, mark) })}</span>
          {/if}
        </dd>
      </div>
      <div>
        <dt>{w('rate')}</dt>
        <dd>
          <Seg
            label={w('rate')}
            value={opened && !rate ? 'as' : o.rate}
            options={[
              { value: 'as' as AskedRate, label: w('asIs') },
              ...RATES.map((n) => ({
                value: String(n) as AskedRate,
                label: String(n),
                disabled: !!opened && !rateFor(n, opened.fps),
                title: opened && !rateFor(n, opened.fps) ? w('notFewer', { fps: formatNumber(opened.fps, mark, { max: 2 }) }) : undefined,
              })),
            ]}
            onchange={(v) => (o.rate = v)}
          />
          {#if opened && rate}<span class="note">{w('fewer', { from: formatNumber(opened.fps, mark, { max: 2 }), to: rate })}</span>{/if}
        </dd>
      </div>
      <div>
        <dt>{w('sound')}</dt>
        <dd>
          {#if opened && !opened.audio}
            <span class="note">{w('noSound')}</span>
          {:else}
            <Check checked={o.mute} label={w('mute')} hint={w('muteHint')} onchange={(v) => (o.mute = v)} />
            {#if codecs && !codecs.audio && !o.mute}<span class="note">{w('noAudioEncoder')}</span>{/if}
          {/if}
        </dd>
      </div>
      {#if opened}
        <div>
          <dt>{w('length')}</dt>
          <dd class="fact"><span>{formatLength(opened.duration, mark)}</span></dd>
        </div>
        {#if plan && !plan.tooSmall && !already}
          <div>
            <dt>{w('picture')}</dt>
            <dd class="fact">
              <span><b>{done?.width ?? plan.width} × {done?.height ?? plan.height}</b> · {formatRate(done?.video ?? plan.video, mark)} · {codecName(codecs?.video) || '…'}</span>
              {#if codecs?.video && codecs.video !== 'avc'}<span class="note">{w('fallback', { codec: codecName(codecs.video) })}</span>{/if}
            </dd>
          </div>
        {/if}
        <div>
          <dt>{w('result')}</dt>
          <dd>
            {#if !Number.isFinite(target)}
              <span class="note">{w('typeTarget', example)}</span>
            {:else if already}
              <span class="note">{w('already', { size: formatBytes(opened.file.size, mark), target: targetText })}</span>
            {:else if plan?.tooSmall}
              <span class="note bad" role="alert">{tooSmallText}</span>
            {:else if codecs && !codecs.video}
              <span class="note bad" role="alert">{w('cantEncode')}</span>
            {:else if done}
              <div class="big">
                <b>{formatBytes(done.output.blob.size, mark)}</b>
                <s>{formatBytes(opened.file.size, mark)}</s>
                {#if done.output.blob.size < opened.file.size}<em>{percent(opened.file.size, done.output.blob.size)}</em>{/if}
              </div>
              {#if done.over}<span class="note">{w('over', { size: formatBytes(done.output.blob.size, mark), target: targetText })}</span>{/if}
            {:else if failed}
              <span class="note bad" role="alert">{failed}</span>
            {:else if stopped}
              <span class="note">{w('stopped')}</span>
              <button type="button" class="btn small" onclick={() => (stoppedAt = null)}>{w('restart')}</button>
            {:else}
              <span class="note" aria-live="polite">{w(progress?.attempt === 2 ? 'again' : 'working', { pct: progress?.pct ?? 0 })}</span>
              <button type="button" class="btn small" onclick={cancel}>{w('cancel')}</button>
            {/if}
          </dd>
        </div>
      {/if}
    </dl>

    {#if opened}
      <SaveButton {outputs} busy={jobs.busy} tool={tool.id} />
      <!-- The sound tools only for a result with sound: accepts() reads its tracks. -->
      <NextTools items={nextItems} from={tool.id} prefer={['trim', 'gif', 'audio']} />
    {/if}
  </div>
</div>

<style>
  video {
    display: block;
    max-width: 100%;
    max-height: min(56vh, 520px);
    width: auto;
    height: auto;
  }

  .fact {
    font-variant-numeric: tabular-nums;
  }

  .fact b {
    font-weight: 700;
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
