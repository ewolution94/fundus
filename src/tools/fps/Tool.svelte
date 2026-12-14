<!--
  F-204 Change the frame rate: a video given another rate, either way without inventing a frame.
  "The length" lines the frames up on the new rate and lets the ones in the same slot go, so the
  clip runs as long as it did and the sound is copied untouched; "Every frame" keeps them all and
  re-times them, so the clip becomes slow motion (or hurries) and the sound is stretched with it,
  deeper. Going up is offered only where every frame is kept — up with the length would have to
  invent frames (the user, 2026-12-14). Cancel holds until the mode, the rate, the sound or the
  video changes.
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
  import { clear } from '../../lib/leave.svelte.ts';
  import type { Output } from '../../lib/save.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import { MIME, codecName, formatLength, formatRate } from '../trim/trim.ts';
  import { Problem, Stale, closeVideo, opener, type Opened } from '../trim/media.ts';
  import { CHOICES, allowed, firstAllowed, formatFps, fpsSuffix, plan as planFor, rateOf, type Choice, type Mode } from './fps.ts';
  import { reframe, targetFor, type Reframed, type Target } from './encode.ts';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      drop: 'Drop a video here, or choose one',
      dropHint: 'MP4, MOV (as phones record them) or WebM.',
      another: 'Another video',
      stays: 'What stays',
      theLength: 'The length',
      everyFrame: 'Every frame',
      lengthHint: 'Frames go, the clip runs as long as it did, the sound stays in sync.',
      framesHint: 'No frame is lost, so the clip runs {times} as long: slow motion.',
      framesHintFast: 'No frame is lost, so the clip runs in {times} of the time.',
      rate: 'Frames a second',
      half: 'Half',
      double: 'Double',
      already: 'The video has {fps} fps already.',
      wouldInvent: 'Up would have to invent frames: keep every frame instead.',
      tooFast: 'Past 240 fps nothing plays it back as filmed.',
      nothingUnder: 'At {fps} fps there’s nothing to go down to. Keep every frame instead.',
      becomes: '{from} → {to} fps',
      sound: 'Sound',
      mute: 'Leave out the sound',
      muteHint: 'The picture alone.',
      noSound: 'This video has no sound.',
      deeper: 'The sound is slowed with the picture: as long, and deeper.',
      higher: 'The sound hurries with the picture: shorter, and higher.',
      length: 'Length',
      frames: 'Frames',
      result: 'Result',
      about: 'about {size}',
      reading: 'Reading {name}…',
      working: 'Changing the rate… {pct} %',
      cancel: 'Cancel',
      stopped: 'Stopped.',
      restart: 'Change it',
      show: 'Show',
      original: 'Original',
      changed: 'New rate',
      notVideo: '{name} isn’t a video.',
      unreadable: 'This browser can’t open {name}.',
      noVideo: '{name} has no picture: Convert audio takes its sound.',
      cantDecode: 'This browser can’t decode {codec} video, so it can’t change {name}.',
      cantEncode: 'This browser can’t encode video, so it can’t change anything.',
      fallback: 'This browser can’t write {want}: it saves an MP4 with {codec}.',
      noAudioEncoder: 'This browser can’t encode sound, and keeping every frame needs it encoded again: the video is saved without it.',
      failed: 'Couldn’t change {name}.',
      tooBig: 'This video is too much for this browser’s memory, and this window can’t write to the device (a private window can’t).',
      noSpace: 'This device’s storage is full: there’s no room for the result. Make room, and try again.',
    },
    de: {
      drop: 'Video hier ablegen oder auswählen',
      dropHint: 'MP4, MOV (wie Handys filmen) oder WebM.',
      another: 'Anderes Video',
      stays: 'Was bleibt',
      theLength: 'Die Länge',
      everyFrame: 'Jedes Bild',
      lengthHint: 'Bilder fallen weg, das Video bleibt so lang wie vorher, der Ton bleibt synchron.',
      framesHint: 'Kein Bild geht verloren, also läuft es {times} so lang: Zeitlupe.',
      framesHintFast: 'Kein Bild geht verloren, also läuft es in {times} der Zeit.',
      rate: 'Bilder pro Sekunde',
      half: 'Halb',
      double: 'Doppelt',
      already: 'Das Video hat schon {fps} fps.',
      wouldInvent: 'Nach oben müsste es Bilder erfinden: behalt lieber jedes Bild.',
      tooFast: 'Über 240 fps spielt es keiner so ab, wie es gefilmt wurde.',
      nothingUnder: 'Bei {fps} fps geht es nicht tiefer. Behalt lieber jedes Bild.',
      becomes: '{from} → {to} fps',
      sound: 'Ton',
      mute: 'Ton weglassen',
      muteHint: 'Nur das Bild.',
      noSound: 'Dieses Video hat keinen Ton.',
      deeper: 'Der Ton wird mit dem Bild langsamer: genauso lang, und tiefer.',
      higher: 'Der Ton eilt mit dem Bild: kürzer, und höher.',
      length: 'Länge',
      frames: 'Bilder',
      result: 'Ergebnis',
      about: 'etwa {size}',
      reading: '{name} wird gelesen…',
      working: 'Bildrate wird geändert… {pct} %',
      cancel: 'Abbrechen',
      stopped: 'Abgebrochen.',
      restart: 'Ändern',
      show: 'Zeigen',
      original: 'Original',
      changed: 'Neue Bildrate',
      notVideo: '{name} ist kein Video.',
      unreadable: 'Dieser Browser kann {name} nicht öffnen.',
      noVideo: '{name} hat kein Bild: Audio umwandeln nimmt seinen Ton.',
      cantDecode: 'Dieser Browser kann {codec}-Video nicht dekodieren, also {name} nicht ändern.',
      cantEncode: 'Dieser Browser kann kein Video kodieren, also nichts ändern.',
      fallback: 'Dieser Browser kann kein {want} schreiben: er speichert ein MP4 mit {codec}.',
      noAudioEncoder: 'Dieser Browser kann keinen Ton kodieren, und für jedes Bild muss er neu kodiert werden: das Video wird ohne Ton gespeichert.',
      failed: '{name} ließ sich nicht ändern.',
      tooBig: 'Dieses Video ist zu viel für den Arbeitsspeicher dieses Browsers, und dieses Fenster darf nichts aufs Gerät schreiben (ein privates darf es nicht).',
      noSpace: 'Der Speicherplatz dieses Geräts ist voll: kein Platz für das Ergebnis. Schaff Platz und versuch es noch einmal.',
    },
  });

  // The mode, the rate wished for and the sound are kept; the video is not.
  const o = remember('fps', { mode: 'length' as Mode, rate: '30' as Choice, mute: false });
  const mark = $derived(shared.decimal);

  /** What the change made. */
  interface Made {
    output: Output;
    codec: string;
    lostSound: boolean;
    drop: Reframed['drop'];
  }

  let opened = $state.raw<Opened | null>(null);
  let url = $state<string | null>(null);
  /** The video being read, by name. */
  let reading = $state<string | null>(null);
  let errors = $state<string[]>([]);
  let pct = $state(0);
  let working = $state(false);
  let generation = $state(0);
  let target = $state.raw<Target | null>(null);

  function note(text: string) {
    if (!errors.includes(text)) errors = [...errors, text];
  }

  // ── The rate ──────────────────────────────────────────────────────────────────────────

  const fps = $derived(opened?.fps ?? 30);
  /** The button in force: the one wished for, or the nearest this video can have in this mode. */
  const choice = $derived(opened ? firstAllowed(fps, o.mode, o.rate) : o.rate);
  const to = $derived(choice ? rateOf(choice, fps) : NaN);
  const sound = $derived(!!opened?.audio && !o.mute);
  const plan = $derived(opened && choice ? planFor({ fps, duration: opened.duration, bps: opened.videoBps, sound }, o.mode, to) : null);
  /** How much longer it runs, for the words: "twice", "1.5 ×", "half". */
  const times = $derived.by(() => {
    if (!plan || plan.stretch === 1) return '';
    const k = plan.stretch > 1 ? plan.stretch : 1 / plan.stretch;
    const n = formatNumber(k, mark, { max: 2 });
    return plan.stretch > 1 ? `${n} ×` : `1 / ${n}`;
  });
  const options = $derived(
    CHOICES.map((c) => {
      const rate = rateOf(c, fps);
      const can = !opened || allowed(c, fps, o.mode);
      const label = c === 'half' ? w('half') : c === 'double' ? w('double') : String(rate);
      return {
        value: c,
        label: c === 'half' || c === 'double' ? `${label} (${formatFps(rate, mark)})` : label,
        disabled: !can,
        title: !can && opened ? (Math.abs(rate - fps) < 0.01 ? w('already', { fps: formatFps(fps, mark) }) : rate > fps ? w('wouldInvent') : w('tooFast')) : undefined,
      };
    }),
  );

  // ── The video in ──────────────────────────────────────────────────────────────────────

  function problemText(file: File, error: unknown): string {
    if (error instanceof Problem) {
      if (error.code === 'noVideo') return w('noVideo', { name: file.name });
      if (error.code === 'cantDecode') return w('cantDecode', { codec: codecName(opened?.codec) || '?', name: file.name });
      if (error.code === 'cantEncode') return w('cantEncode');
      if (error.code === 'tooBig') return w('tooBig');
      if (error.code === 'noSpace') return w('noSpace');
      return w('unreadable', { name: file.name });
    }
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
      target = null;
      const mine = generation;
      void targetFor(next).then((t) => {
        if (mine === generation) target = t;
      });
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
    target = null;
    working = false;
  }

  function remove() {
    stopReading();
    release();
    errors = [];
    // Nothing left to lose.
    clear();
  }

  $effect(() => () => untrack(release));

  // ── The change ────────────────────────────────────────────────────────────────────────

  const jobKey = $derived(`${generation}|${o.mode}|${to}|${sound}|${target?.video}|${target?.container}|${shared.names}`);
  /** The change Cancel stopped: it stays stopped until the mode, the rate, the sound or the video
   *  changes, or Change it is tapped. */
  let stoppedAt = $state<string | null>(null);
  const stopped = $derived(stoppedAt === jobKey);
  const ready = $derived(!!opened && !!plan && !!target?.video && !stopped);

  const jobs = perFile<Made>(
    () => (ready && opened ? [opened.file] : []),
    () => jobKey,
    (file, stale) => untrack(() => make(file, stale)),
    (made) => void made.drop(),
  );

  async function make(file: File, stale: () => boolean): Promise<Made> {
    const v = opened!;
    const p = plan!;
    const t = target!;
    const names = shared.names;
    working = true;
    pct = 0;
    try {
      const done = await reframe(v, t, p, o.mute, {
        stale,
        progress: (x) => !stale() && (pct = Math.floor(x * 100)),
      });
      const ext = done.container === 'webm' ? 'webm' : 'mp4';
      return {
        output: { blob: done.blob, name: outName(file.name, fpsSuffix(p.to), ext, names) },
        codec: done.codec,
        lostSound: done.lostSound,
        drop: done.drop,
      };
    } finally {
      if (!stale()) working = false;
    }
  }

  function cancel() {
    stoppedAt = jobKey;
    working = false;
  }

  const job = $derived(opened ? jobs.get(opened.file) : undefined);
  const done = $derived(job?.value);
  const failed = $derived(job && job.error !== undefined && !(job.error instanceof Stale) ? problemText(opened!.file, job.error) : null);
  const outputs = $derived(done ? [done.output] : null);
  const nextItems = $derived(done && target ? [{ file: new File([done.output.blob], done.output.name, { type: MIME[target.container] }) }] : null);

  // ── The preview: the original, or what it became ─────────────────────────────────────

  let view = $state<'original' | 'changed'>('original');
  let madeUrl = $state<string | null>(null);
  $effect(() => {
    const blob = done?.output.blob;
    const next = blob ? URL.createObjectURL(blob) : null;
    madeUrl = next;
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
          <video src={view === 'changed' && madeUrl ? madeUrl : url} controls playsinline preload="metadata"></video>
        </div>
        <figcaption>
          <code>{formatFps(opened.fps, mark)} fps</code>
          <span>{opened.width} × {opened.height}</span>
          <span>{formatLength(opened.duration, mark)}</span>
          <span>{opened.format} · {codecName(opened.codec)}{opened.audio ? ` · ${codecName(opened.audioCodec)}` : ''}</span>
          {#if opened.videoBps}<span>{formatRate(opened.videoBps, mark)}</span>{/if}
        </figcaption>
      </figure>
      {#if madeUrl}
        <Seg
          label={w('show')}
          value={view}
          options={[
            { value: 'original', label: w('original') },
            { value: 'changed', label: w('changed') },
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
        <dt>{w('stays')}</dt>
        <dd>
          <Seg
            label={w('stays')}
            large
            value={o.mode}
            options={[
              { value: 'length' as Mode, label: w('theLength') },
              { value: 'frames' as Mode, label: w('everyFrame') },
            ]}
            onchange={(v) => (o.mode = v)}
          />
          <span class="note">
            {#if o.mode === 'length'}{w('lengthHint')}{:else if plan && plan.stretch > 1}{w('framesHint', { times })}{:else if plan}{w('framesHintFast', { times })}{:else}{w('lengthHint')}{/if}
          </span>
        </dd>
      </div>
      <div>
        <dt>{w('rate')}</dt>
        <dd>
          {#if opened && !choice}
            <span class="note">{w('nothingUnder', { fps: formatFps(fps, mark) })}</span>
          {:else}
            <Seg label={w('rate')} value={choice ?? o.rate} {options} onchange={(v) => (o.rate = v)} />
            {#if opened && plan}<span class="note">{w('becomes', { from: formatFps(plan.from, mark), to: formatFps(plan.to, mark) })}</span>{/if}
          {/if}
        </dd>
      </div>
      <div>
        <dt>{w('sound')}</dt>
        <dd>
          {#if opened && !opened.audio}
            <span class="note">{w('noSound')}</span>
          {:else}
            <Check checked={o.mute} label={w('mute')} hint={w('muteHint')} onchange={(v) => (o.mute = v)} />
            {#if sound && o.mode === 'frames' && plan}
              {#if target && !target.audio}
                <span class="note">{w('noAudioEncoder')}</span>
              {:else}
                <span class="note">{w(plan.stretch > 1 ? 'deeper' : 'higher')}</span>
              {/if}
            {/if}
          {/if}
        </dd>
      </div>
      {#if opened && plan}
        <div>
          <dt>{w('length')}</dt>
          <dd class="fact">
            {#if plan.stretch === 1}
              <span>{formatLength(plan.duration, mark)}</span>
            {:else}
              <div class="big"><b>{formatLength(plan.duration, mark)}</b><s>{formatLength(opened.duration, mark)}</s></div>
            {/if}
          </dd>
        </div>
        <div>
          <dt>{w('frames')}</dt>
          <dd class="fact">
            {#if plan.frames === plan.fromFrames}
              <span>{formatNumber(plan.frames, mark)}</span>
            {:else}
              <div class="big"><b>{formatNumber(plan.frames, mark)}</b><s>{formatNumber(plan.fromFrames, mark)}</s></div>
            {/if}
          </dd>
        </div>
        <div>
          <dt>{w('result')}</dt>
          <dd>
            {#if target && !target.video}
              <span class="note bad" role="alert">{w('cantEncode')}</span>
            {:else if done}
              <div class="big">
                <b>{formatBytes(done.output.blob.size, mark)}</b>
                <s>{formatBytes(opened.file.size, mark)}</s>
              </div>
              {#if target?.fellBack}<span class="note">{w('fallback', { want: opened.format, codec: codecName(done.codec) })}</span>{/if}
            {:else if failed}
              <span class="note bad" role="alert">{failed}</span>
            {:else if stopped}
              <span class="note">{w('stopped')}</span>
              <button type="button" class="btn small" onclick={() => (stoppedAt = null)}>{w('restart')}</button>
            {:else if working || jobs.busy}
              <span class="note" aria-live="polite">{w('working', { pct })}</span>
              <button type="button" class="btn small" onclick={cancel}>{w('cancel')}</button>
            {:else}
              <span class="note">{w('about', { size: formatBytes(plan.bytes, mark) })}</span>
            {/if}
          </dd>
        </div>
      {/if}
    </dl>

    {#if opened}
      <SaveButton {outputs} busy={jobs.busy} tool={tool.id} />
      <NextTools items={nextItems} from={tool.id} prefer={['vshrink', 'trim', 'gif']} />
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
