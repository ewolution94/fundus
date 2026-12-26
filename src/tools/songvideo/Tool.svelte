<!--
  F-309 Song to video: a song and a picture become an MP4 to post or upload: widescreen, square, 4:5
  or upright, the picture filling the frame, whole on a soft or plain ground, or as a turning
  record's label; it stands still, comes slowly closer, or the song's bars or waveform move under it.
  The song's own cover, title and artist come out of its file. The part of the song is cut with Trim a
  song's strip (on a bar if wanted). The preview is drawn by the code that draws the video
  (scene.ts). The picture can go through a photo tool first (Remove background, Resize & crop …): the
  song waits (lib/parked.svelte.ts) and the result comes back here. Made on a tap, as a GIF is: a
  whole song takes a while.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { ArrowRight, Image as ImageIcon, Music } from '@lucide/svelte';
  import DropWell from '../../components/kit/DropWell.svelte';
  import FileRow from '../../components/kit/FileRow.svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import ColourIn from '../../components/kit/ColourIn.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import NextTools from '../../components/kit/NextTools.svelte';
  import { pick, t, words } from '../../lib/i18n.svelte.ts';
  import { setShared, shared } from '../../lib/settings.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { files as filesOf, inbox, type Item } from '../../lib/inbox.svelte.ts';
  import { parked } from '../../lib/parked.svelte.ts';
  import { go } from '../../lib/router.svelte.ts';
  import { dock } from '../../lib/dock.ts';
  import { Awake } from '../../lib/awake.svelte.ts';
  import { formatBytes, isAudio, isVideo, outName } from '../../lib/files.ts';
  import { decode, isPhoto } from '../../lib/images.ts';
  import { AUDIO_FILES, href, toolById, type Tool } from '../../lib/catalog.ts';
  import type { Output } from '../../lib/save.ts';
  import { codecName } from '../trim/trim.ts';
  import { Problem, Stale } from '../trim/media.ts';
  import { encoders, type Encoders } from '../vshrink/encode.ts';
  import Cutter from '../songcut/Cutter.svelte';
  import FadeRows from '../songcut/FadeRows.svelte';
  import { SongDesk } from '../songcut/desk.svelte.ts';
  import { readSpectrum } from '../songcut/analyse.ts';
  import { barsAt, type Spectrum } from '../songcut/spectrum.ts';
  import { formatLength, spanKey, type Grid, type Span, type Step } from '../songcut/songcut.ts';
  import { drawScene, loadFace, pixelsOf, soften, type Scene } from './scene.ts';
  import { makeVideo } from './make.ts';
  import { CENTRE, QUALITIES, SHAPES, ZOOM_MAX, dragged, fpsOf, namesFrom, settled, sizeOf, videoBps, videoBytes, waveOf, type Fit, type Ground, type Lines, type Moves, type Place, type Shape } from './songvideo.ts';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      drop: 'Drop a song here, or choose one',
      dropHint: 'MP3, M4A, WAV, FLAC or OGG. A picture can come with it.',
      another: 'Another song',
      picture: 'Drop a picture here, or choose one',
      pictureHint: 'A cover, a photo, a drawing.',
      anotherPicture: 'Another picture',
      cover: 'Cover from the song',
      useCover: 'Use the song’s cover',
      first: 'Change it first',
      firstNote: 'The song waits here; the result comes back.',
      reading: 'Reading {name}…',
      cancel: 'Cancel',
      preview: 'Preview',
      dragHint: 'Drag the picture in the preview to place it.',
      place: 'Place the picture: drag it, or use the arrow keys',
      shape: 'Shape',
      wide: 'Widescreen, for YouTube',
      square: 'Square, for a feed',
      portrait: 'Upright 4:5, for a feed',
      story: 'Upright 9:16, for stories, Reels and TikTok',
      fit: 'Picture',
      fill: 'Fills it',
      whole: 'Whole',
      record: 'Record',
      closer: 'Closer',
      ground: 'Ground',
      blur: 'Soft picture',
      colour: 'Colour',
      moves: 'Moves',
      none: 'Nothing',
      zoom: 'Slow zoom',
      bars: 'Bars',
      wave: 'Waveform',
      title: 'Title',
      artist: 'Artist',
      empty: 'Leave a field empty and it isn’t shown.',
      size: 'Size',
      result: 'Result',
      about: 'About {size}',
      sizeLine: '{w} × {h} · {length}',
      make: 'Make the video',
      working: 'Making the video… {pct} %',
      open: 'Keep this page open until it’s done.',
      made: 'The finished video',
      notMedia: '{name} is neither a sound nor a picture.',
      badPicture: 'This browser can’t open {name}.',
      cantEncode: 'This browser can’t write a video with sound. A newer one can: Safari 26, Chrome or Edge.',
      fallback: 'This browser can’t write H.264: it saves {codec}, which some apps don’t take.',
      failed: 'Couldn’t make the video.',
      tooBig: 'A video of {size} is too big for this browser’s memory, and this window can’t write to the device (a private window can’t). Take a shorter part, or 720p.',
      noSpace: 'This device’s storage is full: there’s no room for a video of {size}. Take a shorter part, or make room.',
    },
    de: {
      drop: 'Song hier ablegen oder auswählen',
      dropHint: 'MP3, M4A, WAV, FLAC oder OGG. Ein Bild kann gleich mit.',
      another: 'Anderer Song',
      picture: 'Bild hier ablegen oder auswählen',
      pictureHint: 'Ein Cover, ein Foto, eine Zeichnung.',
      anotherPicture: 'Anderes Bild',
      cover: 'Cover aus dem Song',
      useCover: 'Cover des Songs nehmen',
      first: 'Vorher ändern',
      firstNote: 'Der Song wartet hier, das Ergebnis kommt zurück.',
      reading: '{name} wird gelesen…',
      cancel: 'Abbrechen',
      preview: 'Vorschau',
      dragHint: 'Zieh das Bild in der Vorschau zurecht.',
      place: 'Bild zurechtrücken: ziehen oder Pfeiltasten',
      shape: 'Form',
      wide: 'Breitbild, für YouTube',
      square: 'Quadratisch, für einen Feed',
      portrait: 'Hochkant 4:5, für einen Feed',
      story: 'Hochkant 9:16, für Stories, Reels und TikTok',
      fit: 'Bild',
      fill: 'Füllt alles',
      whole: 'Ganz',
      record: 'Platte',
      closer: 'Näher',
      ground: 'Grund',
      blur: 'Bild, weich',
      colour: 'Farbe',
      moves: 'Bewegung',
      none: 'Keine',
      zoom: 'Zoom',
      bars: 'Balken',
      wave: 'Wellenform',
      title: 'Titel',
      artist: 'Interpret',
      empty: 'Ein leeres Feld wird nicht gezeigt.',
      size: 'Größe',
      result: 'Ergebnis',
      about: 'Etwa {size}',
      sizeLine: '{w} × {h} · {length}',
      make: 'Video machen',
      working: 'Das Video entsteht… {pct} %',
      open: 'Lass die Seite offen, bis es fertig ist.',
      made: 'Das fertige Video',
      notMedia: '{name} ist weder ein Ton noch ein Bild.',
      badPicture: 'Dieser Browser kann {name} nicht öffnen.',
      cantEncode: 'Dieser Browser kann kein Video mit Ton schreiben. Ein neuerer kann es: Safari 26, Chrome oder Edge.',
      fallback: 'Dieser Browser kann kein H.264 schreiben: er speichert {codec}, das manche Apps nicht nehmen.',
      failed: 'Das Video ließ sich nicht machen.',
      tooBig: 'Ein Video von {size} ist zu viel für den Arbeitsspeicher dieses Browsers, und dieses Fenster darf nichts aufs Gerät schreiben (ein privates darf es nicht). Nimm einen kürzeren Teil oder 720p.',
      noSpace: 'Der Speicherplatz dieses Geräts ist voll: kein Platz für ein Video von {size}. Nimm einen kürzeren Teil oder schaff Platz.',
    },
  });

  // How the video looks is kept; the song, the picture and the words are not.
  const o = remember('songvideo', { shape: 'wide' as Shape, fit: 'whole' as Fit, ground: 'blur' as Ground, colour: '#1f2a44', moves: 'bars' as Moves, lines: 1080 as Lines, step: 'time' as Step, fadeIn: 0, fadeOut: 0 });
  const mark = $derived(shared.decimal);
  const fades = $derived({ in: o.fadeIn, out: o.fadeOut });
  const desk = new SongDesk(() => o.step);
  const song = $derived(desk.song);

  let title = $state('');
  let artist = $state('');
  let errors = $state<string[]>([]);
  let codecs = $state<Encoders | null>(null);
  void encoders().then((c) => (codecs = c));

  // ── The picture ───────────────────────────────────────────────────────────────────────────

  interface Picture {
    file: File;
    /** The song's own cover, not one that was chosen. */
    own: boolean;
    pixels: HTMLCanvasElement;
    soft: HTMLCanvasElement;
    url: string;
  }
  let picture = $state.raw<Picture | null>(null);
  let place = $state<Place>({ ...CENTRE });
  let pictureRun = 0;

  async function takePicture(file: File, own = false) {
    const me = ++pictureRun;
    try {
      const { bitmap } = await decode(file);
      const pixels = pixelsOf(bitmap);
      bitmap.close();
      if (me !== pictureRun) return;
      dropPicture();
      picture = { file, own, pixels, soft: soften(pixels), url: URL.createObjectURL(file) };
      place = { ...CENTRE };
    } catch {
      if (me === pictureRun && !own) errors = [w('badPicture', { name: file.name })];
    }
  }

  function dropPicture() {
    pictureRun++;
    if (picture) URL.revokeObjectURL(picture.url);
    picture = null;
  }

  const coverFile = (cover: Blob) => new File([cover], `cover.${cover.type.split('/')[1]?.replace('jpeg', 'jpg') ?? 'jpg'}`, { type: cover.type });

  // ── Files in ──────────────────────────────────────────────────────────────────────────────

  interface Waiting {
    file: File;
    span: Span;
    grid: Grid | null;
    title: string;
    artist: string;
    picture: File;
    own: boolean;
  }

  /** The chosen picture on its way in: a song waits for it before it offers its own cover. */
  let choosing: Promise<void> | null = null;

  async function openSong(file: File, back?: Waiting) {
    if (!(await desk.open(file, back?.span, back?.grid ?? undefined))) return;
    await choosing;
    const { tags, cover } = desk.song!;
    const named = namesFrom(file.name);
    title = back ? back.title : (tags.title?.trim() || named.title);
    artist = back ? back.artist : tags.artist?.trim() || (tags.title ? '' : named.artist);
    // The song's cover, unless a picture was chosen.
    if (!back && cover && (!picture || picture.own)) await takePicture(coverFile(cover), true);
    else if (!back && picture?.own) dropPicture();
  }

  async function add(list: File[], back?: Waiting) {
    errors = [];
    let [sound, photo]: (File | null)[] = [null, null];
    for (const file of list) {
      if (isAudio(file) || isVideo(file)) sound = file;
      else if (await isPhoto(file)) photo = file;
      else errors = [...errors, w('notMedia', { name: file.name })];
    }
    // A new song starts afresh; a picture alone joins the song that waited for it.
    const waited = sound ? undefined : back;
    if (photo) choosing = takePicture(photo);
    else if (waited) choosing = takePicture(waited.picture, waited.own);
    if (sound) void openSong(sound);
    else if (waited) void openSong(waited.file, waited);
  }

  // ── Through another tool first ────────────────────────────────────────────────────────────

  const FIRST = ['cutout', 'resize', 'meme', 'upscale'];

  function changeFirst(id: string) {
    const next = toolById(id);
    if (!next || !picture) return;
    if (song) parked.park(tool.id, { file: song.file, span: { ...desk.kept }, grid: desk.grid && { ...desk.grid }, title, artist, picture: picture.file, own: picture.own } satisfies Waiting);
    inbox.put([{ file: picture.file }], { for: next.id, from: tool.id });
    go(href(next), { force: true });
  }

  // ── The scene ─────────────────────────────────────────────────────────────────────────────

  const size = $derived(sizeOf(o.shape, o.lines));
  const length = $derived(Math.max(0, desk.kept.end - desk.kept.start));
  const moving = $derived(o.moves !== 'none' || o.fit === 'record');

  let heard = $state.raw<{ generation: number; bars: Spectrum } | null>(null);
  $effect(() => {
    const [s, g] = [song, desk.generation];
    if (!s || o.moves !== 'bars' || untrack(() => heard?.generation === g)) return;
    void readSpectrum(s.buffer)
      .then((bars) => desk.generation === g && (heard = { generation: g, bars }))
      .catch(() => {});
  });
  const bars = $derived(heard && heard.generation === desk.generation ? heard.bars : null);
  const wave = $derived(song && length > 0 ? waveOf(song.peaks, song.duration, desk.kept, o.shape === 'wide' ? 96 : 56) : new Float32Array(56));

  /** One more once the page's face is in: the words are drawn once a scene. */
  let faces = $state(0);
  void loadFace().then(() => faces++);

  const scene = $derived.by((): Scene => {
    void faces;
    const from = desk.kept.start;
    const heardBars = bars;
    return {
      picture: picture?.pixels ?? null,
      soft: picture?.soft ?? null,
      fit: o.fit,
      ground: o.ground,
      colour: o.colour,
      place,
      moves: o.moves,
      title: title.trim(),
      artist: artist.trim(),
      length,
      bars: (t) => barsAt(heardBars, from + t),
      wave,
    };
  });

  // ── The preview ───────────────────────────────────────────────────────────────────────────

  let canvas = $state<HTMLCanvasElement>();

  const at = $derived(Math.min(length, Math.max(0, desk.player.head - desk.kept.start)));
  $effect(() => {
    const c = canvas;
    if (!c) return;
    // Sharp on the screen, and no larger: about 900 px across is all the preview is shown at.
    const k = Math.min(1, (900 * Math.min(2, devicePixelRatio || 1)) / Math.max(size.width, size.height));
    const [cw, ch] = [Math.round(size.width * k), Math.round(size.height * k)];
    if (c.width !== cw || c.height !== ch) {
      c.width = cw;
      c.height = ch;
    }
    const ctx = c.getContext('2d', { alpha: false });
    if (ctx) drawScene(ctx, cw, ch, scene, at);
  });

  // On a phone the preview stays under the app's header while the choices scroll past.
  let stick = $state(0);
  $effect(() => {
    const top = document.querySelector('header.top');
    if (!top) return;
    const measured = new ResizeObserver(() => (stick = top.getBoundingClientRect().height));
    measured.observe(top);
    return () => measured.disconnect();
  });

  const placing = $derived(o.fit === 'fill' && !!picture);
  let hold: { id: number; x: number; y: number; from: Place } | null = null;

  function down(e: PointerEvent) {
    if (!placing || (e.pointerType === 'mouse' && e.button !== 0)) return;
    hold = { id: e.pointerId, x: e.clientX, y: e.clientY, from: { ...place } };
    try {
      canvas?.setPointerCapture(e.pointerId);
    } catch {
      // A synthetic pointer: it still moves the picture.
    }
  }

  function drag(e: PointerEvent) {
    if (!hold || e.pointerId !== hold.id || !picture || !canvas) return;
    const k = size.width / Math.max(1, canvas.getBoundingClientRect().width);
    place = dragged(picture.pixels.width, picture.pixels.height, size.width, size.height, hold.from, (e.clientX - hold.x) * k, (e.clientY - hold.y) * k);
  }

  function nudge(e: KeyboardEvent) {
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!placing || !picture || !by || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    const d = (e.shiftKey ? 0.1 : 0.02) * size.width;
    place = dragged(picture.pixels.width, picture.pixels.height, size.width, size.height, place, by[0] * d, by[1] * d);
  }

  function closer(zoom: number) {
    if (picture) place = settled(picture.pixels.width, picture.pixels.height, size.width, size.height, { ...place, zoom });
  }

  // ── Making it ─────────────────────────────────────────────────────────────────────────────

  const bps = $derived(videoBps(size.width, size.height, moving));
  const guess = $derived(videoBytes(length, bps));

  interface Made {
    key: string;
    output: Output;
    url: string;
    drop: () => Promise<void>;
  }
  let pictureNo = 0;
  const pictureKeys = new WeakMap<Picture, number>();
  const pictureKey = (p: Picture | null) => {
    if (!p) return 0;
    if (!pictureKeys.has(p)) pictureKeys.set(p, ++pictureNo);
    return pictureKeys.get(p)!;
  };
  /** Everything the video depends on: one made for other choices is never offered. */
  const key = $derived(JSON.stringify([desk.generation, spanKey(desk.kept), fades, o.shape, o.lines, o.fit, o.ground, o.colour, o.moves, place, pictureKey(picture), title.trim(), artist.trim(), shared.names]));

  let made = $state.raw<Made | null>(null);
  const result = $derived(made?.key === key ? made : null);
  let making = $state<{ key: string; pct: number } | null>(null);
  let failure = $state<string | null>(null);
  let run = 0;
  const awake = new Awake();

  function letGo() {
    if (!made) return;
    URL.revokeObjectURL(made.url);
    void made.drop();
    made = null;
  }

  async function make() {
    if (!song || making) return;
    desk.player.pause();
    const me = ++run;
    const k = key;
    const name = outName(song.file.name, 'video', 'mp4', shared.names);
    const stale = () => me !== run;
    failure = null;
    letGo();
    making = { key: k, pct: 0 };
    void awake.set(true);
    try {
      const done = await makeVideo(
        { scene: { ...scene, place: { ...place } }, buffer: song.buffer, span: { ...desk.kept }, fades: { ...fades }, width: size.width, height: size.height, moves: moving },
        { stale, progress: (p) => !stale() && (making = { key: k, pct: Math.floor(p * 100) }) },
      );
      if (stale()) return void done.drop();
      made = { key: k, output: { blob: done.blob, name }, url: URL.createObjectURL(done.blob), drop: done.drop };
    } catch (error) {
      if (error instanceof Stale || stale()) return;
      const code = error instanceof Problem ? error.code : '';
      failure = code === 'cantEncode' ? w('cantEncode') : code === 'tooBig' || code === 'noSpace' ? w(code, { size: formatBytes(guess, mark) }) : w('failed');
    } finally {
      if (me === run) {
        making = null;
        void awake.set(false);
      }
    }
  }

  function stopMaking() {
    run++;
    making = null;
    void awake.set(false);
  }

  // A change stops what's being made for what was chosen before.
  $effect(() => {
    const k = key;
    untrack(() => {
      if (making && making.key !== k) stopMaking();
      failure = null;
    });
  });

  // Playing the song goes back from the finished video to the preview that follows it.
  let film = $state<HTMLVideoElement>();
  $effect(() => {
    if (desk.player.playing) film?.pause();
  });

  const outputs = $derived(result ? [result.output] : null);
  const nextItems = $derived(result ? [{ file: new File([result.output.blob], result.output.name, { type: 'video/mp4' }) }] : null);

  $effect(() => () =>
    untrack(() => {
      stopMaking();
      awake.destroy();
      letGo();
      dropPicture();
      desk.close();
    }),
  );

  // The inbox goes straight in, once: a song, a picture, or both; and the song that waited here while
  // its picture was worked on in another tool.
  const back = untrack(() => parked.take<Waiting>(tool.id));
  const given = untrack(() => filesOf(items));
  if (given.length || back) void add(given, back ?? undefined);
</script>

<div class="cols film" class:empty={!song}>
  {#if song}
    <figure class="plate look" style:--stick="{stick}px">
      <div class="frame" class:tall={size.height > size.width}>
        {#if result}
          <!-- svelte-ignore a11y_media_has_caption -->
          <video bind:this={film} src={result.url} controls playsinline preload="metadata" aria-label={w('made')} onplay={() => desk.player.pause()}></video>
        {:else}
          <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions, a11y_no_interactive_element_to_noninteractive_role -->
          <canvas
            bind:this={canvas}
            class:placing
            role="img"
            aria-label={placing ? w('place') : w('preview')}
            tabindex={placing ? 0 : undefined}
            style:aspect-ratio={`${size.width} / ${size.height}`}
            onpointerdown={down}
            onpointermove={drag}
            onpointerup={() => (hold = null)}
            onpointercancel={() => (hold = null)}
            onkeydown={nudge}
          ></canvas>
        {/if}
      </div>
    </figure>
  {/if}

  <div class="stack songside">
    {#if song}
      <Cutter {desk} step={o.step} onstep={(s) => (o.step = s)} endBar={shared.endBar} onendbar={(v) => setShared('endBar', v, t(v ? 'set.endBar.nowOn' : 'set.endBar.nowOff'))} {fades} oncut={() => desk.playCut(fades)} />
      <FileRow name={song.file.name} meta={`${formatLength(song.duration, mark)} · ${formatBytes(song.file.size, mark)}`} icon={Music} onremove={() => (desk.remove(), picture?.own && dropPicture())} />
      <DropWell accept={AUDIO_FILES} compact title={w('another')} onfiles={(f) => add(f)} />
    {:else}
      <DropWell accept="{AUDIO_FILES},image/*,.heic,.heif" multiple title={w('drop')} hint={w('dropHint')} onfiles={(f) => add(f)} />
      {#if picture}<FileRow name={picture.file.name} meta={formatBytes(picture.file.size, mark)} thumb={picture.url} onremove={dropPicture} />{/if}
    {/if}
    {#if desk.reading}
      <p class="note reading" aria-live="polite">
        <span>{w('reading', { name: desk.reading })}</span>
        <button type="button" class="btn small" onclick={() => desk.stopReading()}>{w('cancel')}</button>
      </p>
    {/if}
    {#each [desk.error, ...errors].filter(Boolean) as err (err)}<p class="note bad" role="alert">{err}</p>{/each}
  </div>

  <div class="stack lookside">
    {#if song}
      {#if picture}
        <FileRow name={picture.own ? w('cover') : picture.file.name} meta={`${picture.pixels.width} × ${picture.pixels.height}`} thumb={picture.url} icon={ImageIcon} onremove={dropPicture} />
        <div class="first" role="group" aria-label={w('first')}>
          <span class="label">{w('first')}</span>
          <div class="ways">
            {#each FIRST as id (id)}
              {@const next = toolById(id)}
              {#if next}<button type="button" class="btn small" onclick={() => changeFirst(id)}>{pick(next.name)}<ArrowRight aria-hidden="true" /></button>{/if}
            {/each}
          </div>
          <span class="note">{w('firstNote')}</span>
        </div>
        <DropWell accept="image/*,.heic,.heif" compact title={w('anotherPicture')} onfiles={(f) => add(f.slice(0, 1))} />
      {:else}
        <DropWell accept="image/*,.heic,.heif" title={w('picture')} hint={w('pictureHint')} onfiles={(f) => add(f.slice(0, 1))} />
        {#if song.cover}<button type="button" class="btn small usecover" onclick={() => song?.cover && takePicture(coverFile(song.cover), true)}>{w('useCover')}</button>{/if}
      {/if}
    {/if}
    <dl class="spec">
      <div>
        <dt>{w('shape')}</dt>
        <dd>
          <Seg label={w('shape')} value={o.shape} options={SHAPES.map((s) => ({ value: s, label: { wide: '16:9', square: '1:1', portrait: '4:5', story: '9:16' }[s], title: w(s) }))} onchange={(v) => (o.shape = v)} />
          <span class="note">{w(o.shape)}</span>
        </dd>
      </div>
      <div>
        <dt>{w('fit')}</dt>
        <dd>
          <Seg
            label={w('fit')}
            value={o.fit}
            options={(['fill', 'whole', 'record'] as const).map((f) => ({ value: f as Fit, label: w(f) }))}
            onchange={(v) => {
              o.fit = v;
              place = { ...CENTRE };
            }}
          />
          {#if picture && o.fit !== 'whole'}
            <label class="nearer">
              <span class="label">{w('closer')}</span>
              <input type="range" class="range" min="1" max={ZOOM_MAX} step="0.01" value={place.zoom} aria-label={w('closer')} oninput={(e) => closer(Number(e.currentTarget.value))} />
            </label>
            {#if placing}<span class="note">{w('dragHint')}</span>{/if}
          {/if}
        </dd>
      </div>
      {#if o.fit !== 'fill' || !picture}
        <div>
          <dt>{w('ground')}</dt>
          <dd>
            {#if picture}
              <Seg
                label={w('ground')}
                value={o.ground}
                options={[
                  { value: 'blur' as Ground, label: w('blur') },
                  { value: 'colour' as Ground, label: w('colour') },
                ]}
                onchange={(v) => (o.ground = v)}
              />
            {/if}
            {#if !picture || o.ground === 'colour'}<ColourIn value={o.colour} label={w('colour')} oninput={(hex) => (o.colour = hex)} />{/if}
          </dd>
        </div>
      {/if}
      <div>
        <dt>{w('moves')}</dt>
        <dd><Seg label={w('moves')} value={o.moves} options={(['none', 'zoom', 'bars', 'wave'] as const).map((m) => ({ value: m as Moves, label: w(m) }))} onchange={(v) => (o.moves = v)} /></dd>
      </div>
      <div>
        <dt><label for="sv-title">{w('title')}</label></dt>
        <dd class="wide"><input id="sv-title" class="field" type="text" autocomplete="off" maxlength="120" bind:value={title} disabled={!song} /></dd>
      </div>
      <div>
        <dt><label for="sv-artist">{w('artist')}</label></dt>
        <dd class="wide">
          <input id="sv-artist" class="field" type="text" autocomplete="off" maxlength="120" bind:value={artist} disabled={!song} />
          <span class="note">{w('empty')}</span>
        </dd>
      </div>
      <FadeRows {fades} onchange={(f) => ((o.fadeIn = f.in), (o.fadeOut = f.out))} />
      <div>
        <dt>{w('size')}</dt>
        <dd><Seg label={w('size')} value={o.lines} options={QUALITIES.map((n) => ({ value: n as Lines, label: `${n}p` }))} onchange={(v) => (o.lines = v)} /></dd>
      </div>
      {#if song}
        <div>
          <dt>{w('result')}</dt>
          <dd>
            {#if result}
              <div class="big"><b>{formatBytes(result.output.blob.size, mark)}</b></div>
            {:else}
              <span class="fact">{w('about', { size: formatBytes(guess, mark) })}</span>
            {/if}
            <span class="note">{w('sizeLine', { w: size.width, h: size.height, length: formatLength(length, mark) })}</span>
            {#if making}
              <span class="note" aria-live="polite">{w('working', { pct: making.pct })} {w('open')}</span>
              <button type="button" class="btn small" onclick={stopMaking}>{w('cancel')}</button>
            {/if}
            {#if codecs && (!codecs.video || !codecs.audio)}
              <span class="note bad" role="alert">{w('cantEncode')}</span>
            {:else if codecs?.video && codecs.video !== 'avc'}
              <span class="note">{w('fallback', { codec: codecName(codecs.video) })}</span>
            {/if}
          </dd>
        </div>
      {/if}
    </dl>

    {#if song}
      {#if failure}<p class="note bad" role="alert">{failure}</p>{/if}
      {#if result}
        <SaveButton {outputs} tool={tool.id} />
        <NextTools items={nextItems} from={tool.id} prefer={['vshrink', 'trim', 'gif']} max={3} />
      {:else if !making}
        <button type="button" class="btn ink make" use:dock onclick={make} disabled={!codecs?.video || !codecs.audio || length <= 0}>{w('make')}</button>
      {/if}
    {/if}
  </div>
</div>

<style>
  /* The preview, the song under it, the look beside both on a computer. On a phone they follow one
     another, the preview staying in sight under the app's header (where the screen is tall enough). */
  .look {
    position: static;
    z-index: 5;
    margin-inline: calc(-1 * var(--gutter, 0px));
    padding: 8px var(--gutter, 0px);
    background: var(--bg);
  }

  .look .frame {
    min-height: 0;
    /* The video's own colours, whatever the page's theme. */
    background: var(--sunk);
  }

  .look .frame canvas,
  .look .frame video {
    display: block;
    width: auto;
    height: auto;
    max-width: 100%;
    max-height: 26svh;
  }

  .look .frame.tall canvas,
  .look .frame.tall video {
    max-height: 32svh;
  }

  @media (max-width: 759.98px) and (min-height: 600px) {
    .look {
      position: sticky;
      top: var(--stick, 0px);
    }
  }

  canvas.placing {
    cursor: grab;
    touch-action: none;
  }

  canvas.placing:active {
    cursor: grabbing;
  }

  canvas.placing:focus-visible {
    outline: 3px solid var(--mark);
    outline-offset: -3px;
  }

  @media (min-width: 760px) {
    .film:not(.empty) {
      grid-template-areas:
        'look side'
        'song side';
      grid-template-rows: auto 1fr;
    }

    .film:not(.empty) .look {
      grid-area: look;
      margin: 0;
      padding: 0;
    }

    .film:not(.empty) .songside {
      grid-area: song;
    }

    .film:not(.empty) .lookside {
      grid-area: side;
    }

    .look .frame canvas,
    .look .frame video,
    .look .frame.tall canvas,
    .look .frame.tall video {
      max-height: min(56vh, 520px);
    }
  }

  .first {
    display: grid;
    gap: 6px;
    min-width: 0;
  }

  .ways {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .ways .btn {
    min-height: 40px;
  }

  .ways .btn :global(svg) {
    width: 14px;
    height: 14px;
  }

  .usecover {
    justify-self: start;
    min-height: 40px;
  }

  .spec dd.wide {
    justify-items: stretch;
  }

  .nearer {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: 12px;
    width: 100%;
    max-width: 320px;
  }

  .fact {
    font-variant-numeric: tabular-nums;
  }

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

  /* Make sits where Save will, sticky at the thumb on a phone as Save is. */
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
</style>
