<!--
  F-303 MIDI tracks: a MIDI file opened in the page, to see what it holds before a DAW's import asks
  which tracks to bring in. Its tempo, metre, length and key; every track as a lane with a piano roll,
  its channel, instrument, notes and range; keep or drop each, rename it, split a one-track file by
  channel, play what's kept (or one alone) on a small synth, and save one tidy file or a file per
  track, of the whole song or only some bars (from a bar on, or a range; see cut() in midi.ts). Play
  and the ruler stick under the header while the lanes scroll past. On Chromium on a computer a
  lane drags out as its own .mid.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { SvelteMap, SvelteSet } from 'svelte/reactivity';
  import { FileMusic, Play, Square, Headphones, ChevronDown, GripVertical } from '@lucide/svelte';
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
  import { formatBytes, outName, stem, isMidi } from '../../lib/files.ts';
  import { formatNumber } from '../../lib/numbers.ts';
  import { unlockAudio } from '../../lib/sound.ts';
  import { space } from '../../lib/space.ts';
  import type { Output } from '../../lib/save.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import {
    read,
    lanes as lanesOf,
    write,
    guessKey,
    keyName,
    camelot,
    noteName,
    formatBpm,
    secondsAt,
    tickAt,
    barStarts,
    barCount,
    barSpan,
    safeName,
    MidiError,
    type Song,
    type Lane,
    type MiddleC,
  } from './midi.ts';
  import { programName, kitName, drumName } from './gm.ts';
  import { Player, type Voice } from './synth.ts';
  import type { Colors, Roll } from './paint.ts';
  import MiniRoll from './MiniRoll.svelte';
  import BigRoll from './BigRoll.svelte';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      drop: 'Drop a MIDI file here, or choose one',
      dropHint: '.mid, .midi, .kar or .rmi. It’s read here and never sent anywhere.',
      another: 'Open another MIDI file',
      reading: 'Reading {name}…',
      notMidi: '{name} isn’t a MIDI file.',
      format2: '{name} is a format 2 file (several songs in one), which this tool doesn’t open.',
      smpte: '{name} counts its time in SMPTE frames instead of beats, which this tool doesn’t open.',
      noNotes: '{name} holds no notes.',
      tooBig: '{name} is larger than a MIDI file gets (over 20 MB).',
      failed: 'Couldn’t read {name}.',
      truncated: 'The file ends early, inside a track; what was there is shown.',
      tempo: 'Tempo',
      tempoNone: 'None in the file: 120, as DAWs assume.',
      tempoChanges: '{n} tempo changes, from {from} to {to}.',
      key: 'Key',
      keyFromNotes: 'From the notes.',
      keyWeak: 'From the notes, a weak guess.',
      keyFileSame: 'The file says so too.',
      keyFile: 'The file says {key}.',
      keyNone: 'No notes to tell.',
      metre: 'Metre',
      metreChanges: 'Changes {n} times.',
      length: 'Length',
      bars: '{n} bars',
      bar: '1 bar',
      file: 'File',
      fileFacts: 'Format {format} · {ppq} ticks a beat',
      middleC: 'Middle C',
      middleC3: 'As Ableton, Logic and Cubase count.',
      middleC4: 'The standard (scientific pitch).',
      middleC5: 'As FL Studio counts.',
      split: 'Split by channel',
      splitHint: 'One track here holds several instruments, each on its own channel.',
      saveAs: 'Save as',
      one: 'One file',
      each: 'A file per track',
      result: 'Result',
      keptOf: '{kept} of {n} tracks',
      files: '{n} files',
      tempoTrack: 'Each file starts with the tempo track: tempo, metre and markers.',
      noneKept: 'Keep at least one track to save.',
      tracks: 'Tracks',
      keptNote: '{kept} of {n} kept',
      play: 'Play',
      stop: 'Stop',
      playing: 'Playing',
      keepAll: 'Keep all',
      keepNone: 'Keep none',
      previewNote: 'A small synth plays a sketch of the notes, not the instruments.',
      keep: 'Keep {name}',
      name: 'Name of track {n}',
      solo: 'Play only this track',
      notes: 'Show its notes',
      hide: 'Hide its notes',
      drag: 'Drag out as its own file',
      dragHint: 'Drag a track’s grip to a folder (or a DAW that takes it) for a file of that track alone.',
      zoom: 'Zoom',
      ch: 'Ch {n}',
      chs: 'Ch {list}',
      drums: 'Drums',
      bass: 'Bass',
      chords: 'Chords',
      melody: 'Melody',
      roleHint: 'A guess from the notes',
      noteCount: '{n} notes',
      oneNote: '1 note',
      bend: 'Pitch bend',
      sustain: 'Sustain',
      channel: 'Channel {n}',
      track: 'Track {n}',
      rollOf: 'Notes of {name}: {count}, {range}',
      ruler: 'Where Play starts: bar {bar}',
      at: 'Bar {bar}',
      range: 'Bars',
      rangeFrom: 'From bar',
      rangeTo: 'to',
      rangeFirst: 'First bar to save',
      rangeEnd: 'Bar to stop at',
      end: 'end',
      endBar: 'Include the end bar',
      rangeAll: 'The whole song, {n}. Type a bar to start from, or a range.',
      rangeSome: '{count} bars: {first} to {last} of {n}, {time}.',
      rangeOne: '1 bar: {first} of {n}, {time}.',
      rangeHow: 'Tempo, metre and sounds set before it come along; notes over its edges are cut there.',
      fromHere: 'From the playhead',
      wholeSong: 'Whole song',
      resultBars: 'Bars {first}–{last}',
      resultBar: 'Bar {first}',
    },
    de: {
      drop: 'MIDI-Datei hier ablegen oder auswählen',
      dropHint: '.mid, .midi, .kar oder .rmi. Sie wird hier gelesen und nirgends hingeschickt.',
      another: 'Eine andere MIDI-Datei öffnen',
      reading: '{name} wird gelesen…',
      notMidi: '{name} ist keine MIDI-Datei.',
      format2: '{name} ist eine Datei im Format 2 (mehrere Songs in einer), die dieses Werkzeug nicht öffnet.',
      smpte: '{name} misst die Zeit in SMPTE-Frames statt in Schlägen; das öffnet dieses Werkzeug nicht.',
      noNotes: 'In {name} sind keine Noten.',
      tooBig: '{name} ist größer, als eine MIDI-Datei wird (über 20 MB).',
      failed: '{name} ließ sich nicht lesen.',
      truncated: 'Die Datei endet mitten in einer Spur; gezeigt wird, was da ist.',
      tempo: 'Tempo',
      tempoNone: 'Keins in der Datei: 120, wie DAWs annehmen.',
      tempoChanges: '{n} Tempowechsel, von {from} bis {to}.',
      key: 'Tonart',
      keyFromNotes: 'Aus den Noten.',
      keyWeak: 'Aus den Noten, unsicher.',
      keyFileSame: 'Die Datei sagt dasselbe.',
      keyFile: 'Die Datei sagt {key}.',
      keyNone: 'Keine Noten, die es verraten.',
      metre: 'Takt',
      metreChanges: 'Wechselt {n}-mal.',
      length: 'Länge',
      bars: '{n} Takte',
      bar: '1 Takt',
      file: 'Datei',
      fileFacts: 'Format {format} · {ppq} Ticks je Schlag',
      middleC: 'Mittleres C',
      middleC3: 'Wie Ableton, Logic und Cubase zählen.',
      middleC4: 'Der Standard (wissenschaftliche Notation).',
      middleC5: 'Wie FL Studio zählt.',
      split: 'Nach Kanal trennen',
      splitHint: 'Eine Spur hier enthält mehrere Instrumente, jedes auf einem eigenen Kanal.',
      saveAs: 'Speichern als',
      one: 'Eine Datei',
      each: 'Eine Datei je Spur',
      result: 'Ergebnis',
      keptOf: '{kept} von {n} Spuren',
      files: '{n} Dateien',
      tempoTrack: 'Jede Datei beginnt mit der Tempospur: Tempo, Takt und Marker.',
      noneKept: 'Behalte mindestens eine Spur, um zu speichern.',
      tracks: 'Spuren',
      keptNote: '{kept} von {n} behalten',
      play: 'Abspielen',
      stop: 'Stopp',
      playing: 'Spielt',
      keepAll: 'Alle behalten',
      keepNone: 'Keine behalten',
      previewNote: 'Ein kleiner Synth spielt eine Skizze der Noten, nicht die Instrumente.',
      keep: '{name} behalten',
      name: 'Name von Spur {n}',
      solo: 'Nur diese Spur abspielen',
      notes: 'Noten zeigen',
      hide: 'Noten ausblenden',
      drag: 'Als eigene Datei herausziehen',
      dragHint: 'Zieh den Griff einer Spur in einen Ordner (oder eine DAW, die das nimmt): eine Datei nur mit dieser Spur.',
      zoom: 'Zoom',
      ch: 'Kanal {n}',
      chs: 'Kanal {list}',
      drums: 'Schlagzeug',
      bass: 'Bass',
      chords: 'Akkorde',
      melody: 'Melodie',
      roleHint: 'Geschätzt aus den Noten',
      noteCount: '{n} Noten',
      oneNote: '1 Note',
      bend: 'Pitch-Bend',
      sustain: 'Sustain',
      channel: 'Kanal {n}',
      track: 'Spur {n}',
      rollOf: 'Noten von {name}: {count}, {range}',
      ruler: 'Wo Abspielen beginnt: Takt {bar}',
      at: 'Takt {bar}',
      range: 'Takte',
      rangeFrom: 'Ab Takt',
      rangeTo: 'bis',
      rangeFirst: 'Erster Takt zum Speichern',
      rangeEnd: 'Takt, bei dem es endet',
      end: 'Ende',
      endBar: 'Endtakt mitnehmen',
      rangeAll: 'Der ganze Song, {n}. Gib einen Takt ein, ab dem es losgeht, oder einen Bereich.',
      rangeSome: '{count} Takte: {first} bis {last} von {n}, {time}.',
      rangeOne: '1 Takt: {first} von {n}, {time}.',
      rangeHow: 'Tempo, Takt und Klänge, die vorher gesetzt wurden, kommen mit; Noten über die Ränder werden dort abgeschnitten.',
      fromHere: 'Ab dem Abspielpunkt',
      wholeSong: 'Ganzer Song',
      resultBars: 'Takte {first}–{last}',
      resultBar: 'Takt {first}',
    },
  });

  // Kept: where middle C is, one file or one per track, split by channel, whether the end bar
  // typed is part of the range (29 to 37 is eight bars, or nine). Not the file, its names.
  const o = remember('midi', { middleC: 4 as MiddleC, out: 'one' as 'one' | 'each', split: true, endBar: false });
  const middleC = $derived<MiddleC>(o.middleC === 3 || o.middleC === 5 ? o.middleC : 4);
  const out = $derived<'one' | 'each'>(o.out === 'each' ? 'each' : 'one');
  const mark = $derived(shared.decimal);

  let file = $state<File | null>(null);
  let song = $state.raw<Song | null>(null);
  let reading = $state('');
  let problem = $state('');

  const dropped = new SvelteSet<string>();
  const names = new SvelteMap<string, string>();
  const open = new SvelteSet<string>();
  let solo = $state<string | null>(null);
  let zoom = $state(1);
  // The bars to save, as typed ('' for the song's own start or end). Not kept: they belong to a file.
  let fromBar = $state('');
  let toBar = $state('');

  const lanes = $derived.by<Lane[]>(() => (song ? lanesOf(song, o.split !== false) : []));
  const bars = $derived(song ? barStarts(song) : []);
  const kept = $derived(lanes.filter((l) => !dropped.has(l.id)));
  const key = $derived(song ? guessKey(lanes, song.ppq) : null);

  // ── Opening ───────────────────────────────────────────────────────────────────────────

  async function openFile(f: File) {
    stop();
    problem = '';
    if (f.size > 20e6) {
      problem = w('tooBig', { name: f.name });
      return;
    }
    reading = f.name;
    try {
      const next = read(new Uint8Array(await f.arrayBuffer()));
      file = f;
      song = next;
      dropped.clear();
      names.clear();
      open.clear();
      solo = null;
      cursor = 0;
      zoom = 1;
      fromBar = '';
      toBar = '';
    } catch (e) {
      problem = e instanceof MidiError ? w(e.code, { name: f.name }) : w('failed', { name: f.name });
    } finally {
      reading = '';
    }
  }

  function add(list: File[]) {
    const f = list.find(isMidi) ?? list[0];
    if (f) void openFile(f);
  }

  function clear() {
    stop();
    file = null;
    song = null;
    problem = '';
  }

  // ── Names ─────────────────────────────────────────────────────────────────────────────

  /** What a lane plays, in a word or two: its kit or "Drums", its instrument, or its channel. */
  function partLabel(l: Lane, i: number): string {
    if (l.drums) return l.program !== null && l.program !== 0 ? kitName(l.program) : w('drums');
    if (l.program !== null) return programName(l.program);
    if (l.channel !== null) return w('channel', { n: l.channel + 1 });
    return w('track', { n: i + 1 });
  }

  function defaultName(l: Lane, i: number): string {
    if (l.trackName && l.split) return `${l.trackName} · ${partLabel(l, i)}`;
    return l.trackName || l.instrument || partLabel(l, i);
  }

  const nameOf = (l: Lane, i: number) => (names.get(l.id) ?? '').trim() || defaultName(l, i);
  const indexOf = (l: Lane) => lanes.indexOf(l);

  // ── Facts ─────────────────────────────────────────────────────────────────────────────

  const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const bpmText = (bpm: number) => formatNumber(Number(formatBpm(bpm)), mark, { max: 2 });

  const tempoFacts = $derived.by(() => {
    if (!song) return null;
    const values = song.tempos.map((t) => Math.round(t.bpm * 100) / 100);
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const changes = song.tempos.length - 1;
    return { first: bpmText(song.tempos[0].bpm), lo: bpmText(lo), hi: bpmText(hi), changes, varies: lo !== hi };
  });

  const length = $derived(song ? { bars: barCount(song), seconds: secondsAt(song, song.endTick) } : null);

  const keyNote = $derived.by(() => {
    if (!song) return '';
    if (!key) return w('keyNone');
    const from = key.fit < 0.6 ? w('keyWeak') : w('keyFromNotes');
    if (!song.keySig) return from;
    const same = song.keySig.pc === key.pc && song.keySig.minor === key.minor;
    return `${from} ${same ? w('keyFileSame') : w('keyFile', { key: `${keyName(song.keySig)} (${camelot(song.keySig)})` })}`;
  });

  function laneMeta(l: Lane): string {
    const parts: string[] = [];
    const chans = l.channel !== null ? [l.channel] : [...new Set(l.events.filter((e) => e.status >= 0x80 && e.status < 0xf0).map((e) => e.status & 15))].sort((a, b) => a - b);
    parts.push(chans.length === 1 ? w('ch', { n: chans[0] + 1 }) : w('chs', { list: chans.map((c) => c + 1).join(', ') }));
    parts.push(w(l.role));
    if (l.drums) {
      if (l.program !== null) parts.push(kitName(l.program));
    } else if (l.program !== null && programName(l.program) !== nameOf(l, indexOf(l))) parts.push(programName(l.program));
    parts.push(l.notes.length === 1 ? w('oneNote') : w('noteCount', { n: formatNumber(l.notes.length, mark, { group: true }) }));
    if (l.drums) {
      const sounds = l.drumKeys.map((d) => drumName(d.key) ?? noteName(d.key, middleC));
      parts.push(sounds.length > 3 ? `${sounds.slice(0, 3).join(', ')} +${sounds.length - 3}` : sounds.join(', '));
    } else parts.push(rangeOf(l));
    if (l.bend) parts.push(w('bend'));
    if (l.sustain) parts.push(w('sustain'));
    return parts.join(' · ');
  }

  const rangeOf = (l: Lane) => (l.low === l.high ? noteName(l.low, middleC) : `${noteName(l.low, middleC)}–${noteName(l.high, middleC)}`);
  // One picture's input per lane, kept as long as the lanes are (the rolls redraw when it changes).
  const rolls = $derived(new Map<string, Roll>(lanes.map((l) => [l.id, { notes: l.notes, low: l.low, high: l.high, drums: l.drums, drumKeys: l.drumKeys.map((d) => d.key) }])));

  // ── Saving ────────────────────────────────────────────────────────────────────────────

  const parts = $derived(kept.map((lane) => ({ lane, name: nameOf(lane, indexOf(lane)) })));

  /** A bar as typed: digits only, null when there are none. */
  const barNumber = (s: string) => {
    const n = parseInt(s.replace(/\D/g, ''), 10);
    return Number.isFinite(n) ? n : null;
  };
  // The bars to save, or null for the whole song.
  const span = $derived(song ? barSpan(song, barNumber(fromBar), barNumber(toBar), o.endBar === true) : null);
  // In the files' names: song-tracks-bars-9-16.mid.
  const spanTag = $derived(span ? (span.first === span.last ? `bar-${span.first}` : `bars-${span.first}-${span.last}`) : '');
  const spanText = $derived.by(() => {
    if (!song || !length) return '';
    const n = length.bars === 1 ? w('bar') : w('bars', { n: length.bars });
    if (!span) return w('rangeAll', { n });
    const time = clock(secondsAt(song, span.to) - secondsAt(song, span.from));
    return w(span.first === span.last ? 'rangeOne' : 'rangeSome', { count: span.last - span.first + 1, first: span.first, last: span.last, n: length.bars, time });
  });

  const outputs = $derived.by<Output[] | null>(() => {
    if (!song || !file || !parts.length) return null;
    const type = 'audio/midi';
    const tag = spanTag ? `-${spanTag}` : '';
    if (out === 'one') return [{ blob: new Blob([write(song, parts, span) as BlobPart], { type }), name: outName(file.name, `tracks${tag}`, 'mid', shared.names) }];
    const base = stem(file.name);
    const pad = parts.length >= 100 ? 3 : 2;
    return parts.map((p, i) => ({ blob: new Blob([write(song!, [p], span) as BlobPart], { type }), name: `${base}-${String(i + 1).padStart(pad, '0')}-${safeName(p.name)}${tag}.mid` }));
  });

  const size = $derived(outputs?.reduce((n, x) => n + x.blob.size, 0) ?? 0);
  const nextItems = $derived(outputs?.length === 1 ? [{ file: new File([outputs[0].blob], outputs[0].name, { type: outputs[0].blob.type }) }] : null);

  // ── Dragging a lane out (Chromium on a computer) ──────────────────────────────────────

  const canDrag = typeof navigator !== 'undefined' && 'userAgentData' in navigator && matchMedia('(pointer: fine)').matches;

  function dragOut(e: DragEvent, lane: Lane) {
    if (!song || !file || !e.dataTransfer) return;
    const name = nameOf(lane, indexOf(lane));
    const fileName = `${stem(file.name)}-${safeName(name)}${spanTag ? `-${spanTag}` : ''}.mid`;
    const url = URL.createObjectURL(new Blob([write(song, [{ lane, name }], span) as BlobPart], { type: 'audio/midi' }));
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('DownloadURL', `audio/midi:${fileName}:${url}`);
    e.dataTransfer.setData('text/plain', fileName);
    setTimeout(() => URL.revokeObjectURL(url), 120_000);
  }

  // ── Playing ───────────────────────────────────────────────────────────────────────────

  let player: Player | null = null;
  let playing = $state(false);
  let at = $state<number | null>(null);
  let cursor = $state(0);
  let frame = 0;

  function voices(): Voice[] {
    if (!song) return [];
    const s = song;
    const from = solo ? lanes.filter((l) => l.id === solo) : kept;
    const list: Voice[] = [];
    for (const l of from) {
      for (const n of l.notes) {
        const start = secondsAt(s, n.tick);
        list.push({ at: start, dur: secondsAt(s, n.tick + n.len) - start, key: n.key, vel: n.vel, role: l.role });
      }
    }
    return list.sort((a, b) => a.at - b.at);
  }

  function play(fromTick = cursor) {
    if (!song) return;
    const ctx = unlockAudio({ playback: true });
    if (!ctx) return;
    player ??= new Player(ctx);
    const s = song;
    player.play(voices(), secondsAt(s, fromTick), () => {
      cancelAnimationFrame(frame);
      playing = false;
      at = null;
    });
    playing = true;
    cancelAnimationFrame(frame);
    const tickLoop = () => {
      if (!player?.playing) return;
      at = Math.max(fromTick, tickAt(s, Math.max(0, player.position)));
      frame = requestAnimationFrame(tickLoop);
    };
    frame = requestAnimationFrame(tickLoop);
  }

  function stop() {
    cancelAnimationFrame(frame);
    player?.stop();
    playing = false;
    at = null;
  }

  /** What plays changed (a track kept, dropped or soloed): carry on from here with the new set. */
  function replay() {
    if (playing && at !== null) play(at);
  }

  function seek(tick: number) {
    cursor = tick;
    if (playing) play(tick);
  }

  function toggleKeep(l: Lane) {
    if (dropped.has(l.id)) dropped.delete(l.id);
    else dropped.add(l.id);
    replay();
  }

  function keepAll(on: boolean) {
    for (const l of lanes) {
      if (on) dropped.delete(l.id);
      else dropped.add(l.id);
    }
    replay();
  }

  function toggleSolo(l: Lane) {
    solo = solo === l.id ? null : l.id;
    replay();
  }

  function toggleOpen(l: Lane) {
    if (open.has(l.id)) open.delete(l.id);
    else open.add(l.id);
  }

  const barAt = (tick: number) => {
    let i = 0;
    while (i + 1 < bars.length && bars[i + 1] <= tick) i++;
    return i + 1;
  };

  $effect(() => () => stop());

  // Space plays and stops, once there's a song.
  $effect(() => {
    if (song) return space(() => (playing ? stop() : play()));
  });

  // ── The ruler over the rolls ──────────────────────────────────────────────────────────

  // Play and the ruler stick under the app's header while the lanes scroll past (long songs).
  let stick = $state(0);
  $effect(() => {
    const head = document.querySelector('header');
    if (!head) return;
    const size = new ResizeObserver(() => (stick = head.getBoundingClientRect().height));
    size.observe(head);
    return () => size.disconnect();
  });

  let ruler = $state<HTMLDivElement>();
  let rulerWidth = $state(0);

  $effect(() => {
    if (!ruler) return;
    const size = new ResizeObserver(([entry]) => (rulerWidth = entry.contentRect.width));
    size.observe(ruler);
    return () => size.disconnect();
  });

  const marks = $derived.by(() => {
    if (!song || bars.length < 2 || !rulerWidth) return [];
    const end = song.endTick;
    const barPx = ((bars[1] - bars[0]) / end) * rulerWidth;
    let step = 1;
    for (const s of [1, 2, 4, 8, 16, 32, 64, 128]) {
      step = s;
      if (barPx * s >= 34) break;
    }
    const outMarks: { n: number; left: number }[] = [];
    for (let i = 0; i < bars.length - 1; i += step) outMarks.push({ n: i + 1, left: (bars[i] / end) * 100 });
    return outMarks;
  });

  function rulerSeek(e: MouseEvent) {
    if (!song || !ruler) return;
    const r = ruler.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    // Snap to the nearest bar's start: Play from a downbeat.
    const tick = x * song.endTick;
    let best = 0;
    for (const b of bars) if (Math.abs(b - tick) < Math.abs(best - tick)) best = b;
    seek(Math.min(best, song.endTick));
  }

  function rulerKey(e: KeyboardEvent) {
    if (!song) return;
    const i = barAt(cursor) - 1;
    if (e.key === 'ArrowRight' && i + 1 < bars.length - 1) seek(bars[i + 1]);
    else if (e.key === 'ArrowLeft' && i > 0) seek(bars[i - 1]);
    else if (e.key === 'Home') seek(0);
    else return;
    e.preventDefault();
  }

  // ── Colours for the canvases, again when the theme changes ───────────────────────────

  let probes = $state<HTMLDivElement>();
  let colors = $state<Colors | null>(null);

  $effect(() => {
    if (!probes) return;
    const readColours = () => {
      const c = (name: string) => getComputedStyle(probes!.querySelector<HTMLElement>(`[data-c="${name}"]`)!).color;
      colors = { ink: c('ink'), ink2: c('ink-2'), rule: c('rule'), mark: c('mark'), markInk: c('mark-ink'), sunk: c('sunk'), card: c('card'), bg: c('bg') };
    };
    readColours();
    const attrs = new MutationObserver(() => requestAnimationFrame(readColours));
    attrs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    const scheme = matchMedia('(prefers-color-scheme: dark)');
    const onScheme = () => requestAnimationFrame(readColours);
    scheme.addEventListener('change', onScheme);
    return () => {
      attrs.disconnect();
      scheme.removeEventListener('change', onScheme);
    };
  });

  // A file from the home or another tool, once everything above exists.
  untrack(() => {
    const first = filesOf(items)[0];
    if (first) void openFile(first);
  });
</script>

<div class="probes" bind:this={probes} aria-hidden="true">
  {#each ['ink', 'ink-2', 'rule', 'mark', 'mark-ink', 'sunk', 'card', 'bg'] as c (c)}<span data-c={c} style:color="var(--{c})"></span>{/each}
</div>

<div class="cols">
  <div class="stack">
    {#if file && song}
      <FileRow name={file.name} meta={`${formatBytes(file.size, mark)} · ${w('fileFacts', { format: song.format, ppq: song.ppq })}`} icon={FileMusic} onremove={clear} />
      <dl class="facts">
        <div>
          <dt>{w('tempo')}</dt>
          <dd>
            <b>{tempoFacts!.varies ? `${tempoFacts!.lo}–${tempoFacts!.hi}` : tempoFacts!.first}<small>BPM</small></b>
            {#if !song.tempoInFile}<span class="note">{w('tempoNone')}</span>
            {:else if tempoFacts!.changes > 0 && tempoFacts!.varies}<span class="note">{w('tempoChanges', { n: tempoFacts!.changes, from: tempoFacts!.first, to: bpmText(song.tempos.at(-1)!.bpm) })}</span>{/if}
          </dd>
        </div>
        <div>
          <dt>{w('key')}</dt>
          <dd>
            {#if key}<b>{keyName(key)}<small>{camelot(key)}</small></b>{:else}<b>–</b>{/if}
            <span class="note">{keyNote}</span>
          </dd>
        </div>
        <div>
          <dt>{w('metre')}</dt>
          <dd>
            <b>{song.meters[0].num}/{song.meters[0].den}</b>
            {#if song.meters.length > 1}<span class="note">{w('metreChanges', { n: song.meters.length - 1 })}</span>{/if}
          </dd>
        </div>
        <div>
          <dt>{w('length')}</dt>
          <dd>
            <b>{length!.bars === 1 ? w('bar') : w('bars', { n: length!.bars })}</b>
            <span class="note">{clock(length!.seconds)}</span>
          </dd>
        </div>
      </dl>
      {#if song.truncated}<p class="note bad">{w('truncated')}</p>{/if}
      <DropWell accept=".mid,.midi,.kar,.rmi,audio/midi,audio/x-midi" compact title={w('another')} onfiles={add} />
    {:else}
      <DropWell accept=".mid,.midi,.kar,.rmi,audio/midi,audio/x-midi" title={w('drop')} hint={w('dropHint')} onfiles={add} />
    {/if}
    {#if reading}<p class="note" aria-live="polite">{w('reading', { name: reading })}</p>{/if}
    {#if problem}<p class="note bad" role="alert">{problem}</p>{/if}
  </div>

  <div class="stack">
    <dl class="spec">
      <div>
        <dt>{w('middleC')}</dt>
        <dd>
          <Seg
            label={w('middleC')}
            value={middleC}
            options={[
              { value: 3, label: 'C3' },
              { value: 4, label: 'C4' },
              { value: 5, label: 'C5' },
            ]}
            onchange={(v) => (o.middleC = v)}
          />
          <span class="note">{w(middleC === 3 ? 'middleC3' : middleC === 5 ? 'middleC5' : 'middleC4')}</span>
        </dd>
      </div>
      {#if song?.splittable}
        <div>
          <dt>{w('file')}</dt>
          <dd><Check checked={o.split !== false} label={w('split')} hint={w('splitHint')} onchange={(v) => { stop(); o.split = v; }} /></dd>
        </div>
      {/if}
      <div>
        <dt>{w('saveAs')}</dt>
        <dd>
          <Seg
            label={w('saveAs')}
            value={out}
            options={[
              { value: 'one', label: w('one') },
              { value: 'each', label: w('each') },
            ]}
            onchange={(v) => (o.out = v)}
          />
          <span class="note">{w('tempoTrack')}</span>
        </dd>
      </div>
      {#if song && length}
        <div>
          <dt>{w('range')}</dt>
          <dd>
            <div class="span">
              <label for="midi-from">{w('rangeFrom')}</label>
              <input
                id="midi-from"
                class="field bar"
                type="text"
                inputmode="numeric"
                autocomplete="off"
                placeholder="1"
                aria-label={w('rangeFirst')}
                value={fromBar}
                oninput={(e) => (fromBar = e.currentTarget.value)}
              />
              <label for="midi-to">{w('rangeTo')}</label>
              <input
                id="midi-to"
                class="field bar"
                type="text"
                inputmode="numeric"
                autocomplete="off"
                placeholder={w('end')}
                aria-label={w('rangeEnd')}
                value={toBar}
                oninput={(e) => (toBar = e.currentTarget.value)}
              />
              <Check checked={o.endBar === true} label={w('endBar')} onchange={(v) => (o.endBar = v)} />
            </div>
            <span class="note" aria-live="polite">{spanText}{span ? ` ${w('rangeHow')}` : ''}</span>
            <span class="links">
              <button type="button" class="link" onclick={() => (fromBar = String(barAt(at ?? cursor)))} disabled={barAt(at ?? cursor) === (span?.first ?? 1)}>{w('fromHere')}</button>
              <button type="button" class="link" onclick={() => ((fromBar = ''), (toBar = ''))} disabled={!fromBar && !toBar}>{w('wholeSong')}</button>
            </span>
          </dd>
        </div>
        <div>
          <dt>{w('result')}</dt>
          <dd>
            {#if outputs}
              <div class="big"><b>{w('keptOf', { kept: kept.length, n: lanes.length })}</b></div>
              <span class="note">{span ? `${w(span.first === span.last ? 'resultBar' : 'resultBars', { first: span.first, last: span.last })} · ` : ''}{outputs.length > 1 ? `${w('files', { n: outputs.length })} · ` : ''}{formatBytes(size, mark)}</span>
            {:else}
              <span class="note">{w('noneKept')}</span>
            {/if}
          </dd>
        </div>
      {/if}
    </dl>
    {#if song}
      <SaveButton {outputs} zipName={file ? `${stem(file.name)}-tracks` : 'midi'} tool={tool.id} />
      <NextTools items={nextItems} from={tool.id} />
    {/if}
  </div>

  {#if song}
    <section class="wide tracks" aria-labelledby="midi-tracks">
      <h2 class="h" id="midi-tracks">{w('tracks')}<em>{w('keptNote', { kept: kept.length, n: lanes.length })}</em></h2>

      <div class="above">
        <p class="note">{w('previewNote')}{canDrag ? ` ${w('dragHint')}` : ''}</p>
        <span class="links">
          <button type="button" class="link" onclick={() => keepAll(true)} disabled={!dropped.size}>{w('keepAll')}</button>
          <button type="button" class="link" onclick={() => keepAll(false)} disabled={dropped.size === lanes.length}>{w('keepNone')}</button>
        </span>
      </div>

      <ol class="lanes" class:drag={canDrag} style:--stick="{stick}px">
        <li class="lane rulerrow" role="presentation">
          <div class="transport">
            <!-- A square of one size for Play and Stop, so nothing beside it moves when it changes. -->
            <button
              type="button"
              class="btn ink play"
              onclick={() => (playing ? stop() : play())}
              aria-pressed={playing}
              aria-keyshortcuts="Space"
              aria-label={playing ? w('stop') : w('play')}
              title={`${playing ? w('stop') : w('play')} (Space)`}
            >
              {#if playing}<Square aria-hidden="true" fill="currentColor" />{:else}<Play aria-hidden="true" fill="currentColor" />{/if}
            </button>
            <output class="time" aria-live="off">
              <span class="clock"><b>{clock(secondsAt(song, at ?? cursor))}</b> / {clock(length!.seconds)}</span>
              <span class="where">{w('at', { bar: barAt(at ?? cursor) })}</span>
            </output>
          </div>
          <!-- svelte-ignore a11y_click_events_have_key_events -->
          <div
            class="ruler"
            bind:this={ruler}
            role="slider"
            tabindex="0"
            aria-label={w('ruler', { bar: barAt(cursor) })}
            aria-valuemin={1}
            aria-valuemax={Math.max(1, bars.length - 1)}
            aria-valuenow={barAt(cursor)}
            onclick={rulerSeek}
            onkeydown={rulerKey}
          >
            {#if span}<i class="band" style:left="{(span.from / song.endTick) * 100}%" style:width="{(Math.min(span.to, song.endTick) - span.from) / song.endTick * 100}%"></i>{/if}
            {#each marks as m (m.n)}<span style:left="{m.left}%">{m.n}</span>{/each}
            {#if at !== null}<i class="head" style:left="{(Math.min(at, song.endTick) / song.endTick) * 100}%"></i>{/if}
            <i class="cursor" style:left="{(cursor / song.endTick) * 100}%"></i>
          </div>
        </li>
        {#each lanes as lane, i (lane.id)}
          {@const isKept = !dropped.has(lane.id)}
          {@const name = nameOf(lane, i)}
          {@const isOpen = open.has(lane.id)}
          <li class="lane" class:off={!isKept} class:solo={solo === lane.id}>
            <button type="button" class="keep" role="checkbox" aria-checked={isKept} aria-label={w('keep', { name })} onclick={() => toggleKeep(lane)}>
              <span class="box" aria-hidden="true"></span>
            </button>
            <div class="info">
              <input
                class="field name"
                type="text"
                value={names.get(lane.id) ?? name}
                placeholder={defaultName(lane, i)}
                maxlength="64"
                spellcheck="false"
                autocomplete="off"
                aria-label={w('name', { n: i + 1 })}
                oninput={(e) => names.set(lane.id, e.currentTarget.value)}
                onblur={(e) => {
                  if (!e.currentTarget.value.trim()) names.delete(lane.id);
                }}
              />
              <small class="meta" title={w('roleHint')}>{laneMeta(lane)}</small>
            </div>
            <button
              type="button"
              class="roll"
              aria-expanded={isOpen}
              aria-label={w('rollOf', { name, count: lane.notes.length === 1 ? w('oneNote') : w('noteCount', { n: lane.notes.length }), range: lane.drums ? w('drums') : rangeOf(lane) })}
              onclick={() => toggleOpen(lane)}
            >
              <MiniRoll roll={rolls.get(lane.id)!} end={song.endTick} {bars} {colors} dim={!isKept && solo !== lane.id} {at} />
            </button>
            <div class="acts">
              <button type="button" class="icon" class:on={solo === lane.id} aria-pressed={solo === lane.id} title={w('solo')} aria-label={w('solo')} onclick={() => toggleSolo(lane)}>
                <Headphones aria-hidden="true" />
              </button>
              <button type="button" class="icon open" class:on={isOpen} aria-expanded={isOpen} title={isOpen ? w('hide') : w('notes')} aria-label={isOpen ? w('hide') : w('notes')} onclick={() => toggleOpen(lane)}>
                <ChevronDown aria-hidden="true" />
              </button>
              {#if canDrag}
                <span class="icon grip" draggable="true" role="button" tabindex="-1" title={w('drag')} aria-label={w('drag')} ondragstart={(e) => dragOut(e, lane)}>
                  <GripVertical aria-hidden="true" />
                </span>
              {/if}
            </div>
            {#if isOpen}
              <div class="detail">
                <div class="zoom">
                  <Seg label={w('zoom')} value={zoom} options={[1, 2, 4, 8, 16].map((z) => ({ value: z, label: `${z}×` }))} onchange={(v) => (zoom = v)} />
                </div>
                <BigRoll roll={rolls.get(lane.id)!} end={song.endTick} {bars} {colors} dim={!isKept && solo !== lane.id} {at} {zoom} {middleC} label={name} onseek={seek} />
              </div>
            {/if}
          </li>
        {/each}
      </ol>
    </section>
  {/if}
</div>

<style>
  /* The focus scrolls clear of the sticky row too, not only of the app's header (app.css). */
  :global(html):has(.rulerrow) {
    scroll-padding-top: calc(env(safe-area-inset-top, 0px) + 78px + 100px + 12px);
  }
  :global(html):has(.rulerrow:focus-within) {
    scroll-padding-top: 0;
  }

  .probes {
    position: absolute;
    width: 0;
    height: 0;
    overflow: hidden;
  }

  /* The song's four facts: big figures, two by two. */
  .facts {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    border-top: 1.5px solid var(--ink);
  }

  .facts > div {
    display: grid;
    gap: 4px;
    align-content: start;
    padding: 12px 0;
    border-bottom: 1px solid var(--rule);
    min-width: 0;
  }

  .facts > div:nth-child(odd) {
    padding-right: 14px;
  }

  .facts > div:nth-child(even) {
    padding-left: 14px;
    border-left: 1px solid var(--rule);
  }

  .facts dt {
    font-family: var(--mono);
    font-size: 10px;
    text-transform: uppercase;
    color: var(--ink-2);
  }

  .facts dd {
    display: grid;
    gap: 4px;
    min-width: 0;
  }

  .facts b {
    display: flex;
    align-items: baseline;
    gap: 8px;
    flex-wrap: wrap;
    font-size: clamp(26px, 7vw, 34px);
    font-weight: 700;
    line-height: 1.05;
    letter-spacing: -0.01em;
    font-variant-numeric: tabular-nums;
  }

  .facts small {
    font-family: var(--mono);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0;
    color: var(--ink-2);
  }

  /* The tracks: a header with Play, a ruler, one lane per track. */
  .tracks {
    display: grid;
    gap: 12px;
    min-width: 0;
  }

  .transport {
    grid-area: tp;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 16px;
  }

  .btn.play {
    flex: none;
    width: 48px;
    height: 48px;
    padding: 0;
  }

  .btn.play :global(svg) {
    width: 20px;
    height: 20px;
  }

  /* The time on one line, the bar under it: two lines that never wrap. */
  .time {
    display: grid;
    gap: 3px;
    min-width: 0;
    font-family: var(--mono);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .clock {
    font-size: 15px;
    color: var(--ink-2);
  }

  .clock b {
    font-weight: 600;
    color: var(--ink);
  }

  .where {
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--ink-2);
  }

  /* The synth's note, with Keep all and Keep none at its end. */
  .above {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 8px 16px;
  }

  .above .note {
    flex: 1 1 280px;
    min-width: 0;
  }

  .links {
    display: flex;
    gap: 16px;
  }

  .links .link:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .lanes {
    --keep: 28px;
    --info: minmax(0, 1fr);
    --acts: 84px;
    display: grid;
    grid-template-columns: var(--keep) var(--info) var(--acts);
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1.5px solid var(--ink);
  }

  .lanes.drag {
    --acts: 124px;
  }

  .lane {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: subgrid;
    grid-template-areas:
      'keep info acts'
      'roll roll roll'
      'detail detail detail';
    column-gap: 10px;
    row-gap: 8px;
    align-items: center;
    padding: 12px 0;
    border-bottom: 1px solid var(--rule);
    min-width: 0;
  }

  /* Play, the time and the ruler: one row that sticks under the app's header while the lanes
     scroll past, so a long song stays in reach. */
  .rulerrow {
    position: sticky;
    top: var(--stick, 0px);
    z-index: 4;
    padding: 10px 0 2px;
    background: var(--bg);
    grid-template-areas:
      'tp tp tp'
      'roll roll roll';
    row-gap: 10px;
  }

  /* The bars to save: two short fields in a sentence, and whether the second is kept. */
  .span {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 10px;
  }

  .span label {
    font-weight: 600;
  }

  .field.bar {
    width: 64px;
    font-variant-numeric: tabular-nums;
  }

  .keep {
    grid-area: keep;
    align-self: start;
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    margin-left: -6px;
  }

  .box {
    width: 20px;
    height: 20px;
    border: 1.5px solid var(--ink);
    display: grid;
    place-items: center;
  }

  .keep[aria-checked='true'] .box {
    background: var(--ink);
  }

  .keep[aria-checked='true'] .box::after {
    content: '';
    width: 10px;
    height: 5px;
    margin-top: -3px;
    border-left: 2px solid var(--bg);
    border-bottom: 2px solid var(--bg);
    transform: rotate(-45deg);
  }

  .info {
    grid-area: info;
    display: grid;
    gap: 4px;
    min-width: 0;
  }

  .name {
    min-height: 40px;
    font-weight: 600;
    padding-block: 6px;
  }

  .meta {
    font-family: var(--mono);
    font-size: 10.5px;
    line-height: 1.45;
    color: var(--ink-2);
    overflow-wrap: anywhere;
  }

  .roll {
    grid-area: roll;
    display: block;
    width: 100%;
    min-width: 0;
    padding: 0;
    border: 1px solid var(--rule);
    background: var(--card);
    cursor: zoom-in;
  }

  .roll[aria-expanded='true'] {
    border-color: var(--ink);
    cursor: zoom-out;
  }

  .acts {
    grid-area: acts;
    align-self: start;
    display: flex;
    justify-content: flex-end;
    gap: 2px;
  }

  .icon {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    color: var(--ink-2);
  }

  .icon :global(svg) {
    width: 18px;
    height: 18px;
  }

  .icon:hover,
  .icon.on {
    color: var(--ink);
  }

  .icon.on:not(.open) {
    background: var(--mark);
    color: var(--mark-ink);
  }

  .open :global(svg) {
    transition: transform 0.15s;
  }

  .open.on :global(svg) {
    transform: rotate(180deg);
  }

  .grip {
    cursor: grab;
  }

  .lane.off .name,
  .lane.off .meta {
    opacity: 0.55;
  }

  .lane.off .name {
    text-decoration: line-through;
    text-decoration-thickness: 1px;
  }

  .detail {
    grid-area: detail;
    display: grid;
    gap: 8px;
    min-width: 0;
  }

  .zoom {
    display: flex;
    justify-content: flex-end;
  }

  .ruler {
    grid-area: roll;
    position: relative;
    height: 22px;
    border-bottom: 1px solid var(--ink);
    cursor: pointer;
    min-width: 0;
  }

  .ruler span {
    position: absolute;
    bottom: 4px;
    padding-left: 3px;
    border-left: 1px solid var(--ink-2);
    font-family: var(--mono);
    font-size: 10px;
    line-height: 1;
    color: var(--ink-2);
    pointer-events: none;
  }

  .ruler .cursor {
    position: absolute;
    bottom: -1px;
    width: 0;
    height: 0;
    margin-left: -5px;
    border: 5px solid transparent;
    border-bottom: 7px solid var(--ink);
    pointer-events: none;
  }

  /* The bars to save, shaded; where it plays now, a line. */
  .ruler .band {
    position: absolute;
    top: 0;
    bottom: 0;
    background: var(--mark);
    opacity: 0.55;
    pointer-events: none;
  }

  .ruler .head {
    position: absolute;
    top: 0;
    bottom: -1px;
    width: 2px;
    margin-left: -1px;
    background: var(--ink);
    pointer-events: none;
  }

  .ruler:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }

  /* From 760 px: the roll beside the name, the ruler over the rolls. */
  @media (min-width: 760px) {
    .lanes {
      --info: minmax(200px, 260px);
      grid-template-columns: var(--keep) var(--info) minmax(0, 1fr) var(--acts);
    }

    .lane {
      grid-template-areas:
        'keep info roll acts'
        'detail detail detail detail';
      column-gap: 14px;
    }

    /* Play and the time beside the names, the ruler over the rolls: one line. */
    .rulerrow {
      grid-template-areas: 'tp tp roll .';
      padding-block: 8px;
    }

    .rulerrow .transport {
      flex-wrap: nowrap;
      gap: 14px;
    }

    .rulerrow .ruler {
      align-self: end;
    }

    .acts {
      align-self: center;
    }
  }
</style>
