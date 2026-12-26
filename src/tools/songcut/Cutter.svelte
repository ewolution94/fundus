<!--
  A song's preview and cut (F-308 Trim a song, F-309 Song to video): the strip with its two edges and
  the playhead, what they sit on (any moment, beats, bars), a closer look, Play from the playhead, a
  step either way, and the edges typed as times or bars, or set at the playhead (I and O). On beats or
  bars, whether the end one is kept (29 to 37 is eight bars, or nine), and the tempo as it was found stands under it, to put right: typed, halved, doubled, the beats in
  a bar, and where bar 1 starts.
-->
<script lang="ts">
  import { ArrowLeftToLine, ArrowRightToLine, Brackets, Pause, Play, StepBack, StepForward, ZoomIn, ZoomOut } from '@lucide/svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import Check from '../../components/kit/Check.svelte';
  import NumIn from '../../components/kit/NumIn.svelte';
  import { untrack } from 'svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { space } from '../../lib/space.ts';
  import { formatNumber, parseNumber } from '../../lib/numbers.ts';
  import Strip from './Strip.svelte';
  import type { SongDesk } from './desk.svelte.ts';
  import { BPM_MAX, BPM_MIN, METERS, MIN_VIEW, barLineAt, countOf, formatPlace, formatTime, isTrimmed, lineFrom, parsePlace, parseTime, putEdge, stepSec, zoomBy, zoomed, type Fades, type Step } from './songcut.ts';

  interface Props {
    desk: SongDesk;
    /** What the edges sit on, as chosen. */
    step: Step;
    onstep: (step: Step) => void;
    /** Whether the end bar or beat named is kept too. */
    endBar: boolean;
    onendbar: (endBar: boolean) => void;
    fades: Fades;
    /** Play the part kept from its start (Song to video: its big button plays the video already). */
    oncut?: () => void;
  }

  let { desk, step: asked, onstep, endBar, onendbar, fades, oncut }: Props = $props();

  const w = words({
    en: {
      trim: 'Cut',
      sit: 'Cut on',
      time: 'Any time',
      beats: 'Beats',
      bars: 'Bars',
      closer: 'Closer',
      wider: 'Further away',
      start: 'Start',
      end: 'End',
      fromBar: 'From bar',
      toBar: 'To bar',
      fromBeat: 'From beat',
      toBeat: 'To beat',
      endBar: 'Include the end bar',
      endBeat: 'Include the end beat',
      kept: 'Kept',
      nBars: '{n} bars',
      oneBar: '1 bar',
      nBeats: '{n} beats',
      oneBeat: '1 beat',
      head: 'Playhead',
      play: 'Play',
      pause: 'Pause',
      back: 'Back a step',
      on: 'On a step',
      setStart: 'Set start',
      setEnd: 'Set end',
      setStartTip: 'The start at the playhead (I)',
      setEndTip: 'The end at the playhead (O)',
      playCut: 'Play the cut',
      whole: 'Whole song',
      tempo: 'Tempo',
      half: 'Half the tempo',
      double: 'Twice the tempo',
      perBar: 'Beats in a bar',
      barOne: 'A bar starts here',
      barOneTip: 'A bar line at the playhead',
      found: 'Found in the song. If the lines miss the beat, put it right here.',
      unsure: 'No clear beat in this song: type its tempo, then put the playhead on a first beat.',
      listening: 'Listening for the beat…',
      badTime: 'Type a time like {example}.',
      badBar: 'Type a bar like 9, or a time like 1:05.',
      badBeat: 'Type a bar and beat like 9.3, or a time like 1:05.',
      cantPlay: 'This browser can’t play sound right now. Tap Play again.',
    },
    de: {
      trim: 'Schnitt',
      sit: 'Schneiden auf',
      time: 'Jede Zeit',
      beats: 'Schläge',
      bars: 'Takte',
      closer: 'Näher',
      wider: 'Weiter weg',
      start: 'Anfang',
      end: 'Ende',
      fromBar: 'Von Takt',
      toBar: 'Bis Takt',
      fromBeat: 'Von Schlag',
      toBeat: 'Bis Schlag',
      endBar: 'Endtakt mitnehmen',
      endBeat: 'Endschlag mitnehmen',
      kept: 'Bleibt',
      nBars: '{n} Takte',
      oneBar: '1 Takt',
      nBeats: '{n} Schläge',
      oneBeat: '1 Schlag',
      head: 'Abspielposition',
      play: 'Abspielen',
      pause: 'Pause',
      back: 'Einen Schritt zurück',
      on: 'Einen Schritt weiter',
      setStart: 'Anfang setzen',
      setEnd: 'Ende setzen',
      setStartTip: 'Der Anfang an der Abspielposition (I)',
      setEndTip: 'Das Ende an der Abspielposition (O)',
      playCut: 'Ausschnitt abspielen',
      whole: 'Ganzer Song',
      tempo: 'Tempo',
      half: 'Halbes Tempo',
      double: 'Doppeltes Tempo',
      perBar: 'Schläge pro Takt',
      barOne: 'Hier beginnt ein Takt',
      barOneTip: 'Ein Taktstrich an der Abspielposition',
      found: 'Im Song gefunden. Liegen die Striche neben dem Beat, stell es hier richtig.',
      unsure: 'In diesem Song ist kein klarer Beat: Tempo eintippen, dann die Abspielposition auf eine Eins setzen.',
      listening: 'Der Beat wird gesucht…',
      badTime: 'Gib eine Zeit wie {example} ein.',
      badBar: 'Gib einen Takt wie 9 ein oder eine Zeit wie 1:05.',
      badBeat: 'Gib Takt und Schlag wie 9.3 ein oder eine Zeit wie 1:05.',
      cantPlay: 'Dieser Browser kann gerade keinen Ton abspielen. Tipp noch mal auf Abspielen.',
    },
  });

  const EDGES = ['start', 'end'] as const;
  const mark = $derived(shared.decimal);
  const song = $derived(desk.song!);
  const player = $derived(desk.player);
  const grid = $derived(desk.grid);
  /** On the grid once there is one; the times until then. */
  const step = $derived<Step>(grid ? asked : 'time');
  const near = $derived(desk.view.end - desk.view.start);

  function choose(next: Step) {
    onstep(next);
    typing = null;
    bad = false;
    desk.stepChanged();
  }

  // ── The playhead ──────────────────────────────────────────────────────────────────────────

  function play() {
    if (player.playing) player.pause();
    // Inside the part kept it stops at its end, as in Trim a video.
    else void player.on(isTrimmed(desk.span, song.duration) && player.head >= desk.span.start - 0.001 ? desk.span.end : null);
  }

  function move(dir: 1 | -1, big: boolean) {
    const from = player.head;
    if (step === 'time' || !grid) player.seek(from + dir * (big ? 1 : near < 20 ? 0.01 : 0.1));
    else player.seek(big ? from + dir * ((60 / grid.bpm) * grid.beats * (step === 'bar' ? 4 : 1)) : lineFrom(from, dir, grid, step, song.duration));
  }

  function set(edge: 'start' | 'end') {
    const at = player.head;
    if (player.playing) player.pause();
    desk.setSpan(putEdge(desk.span, edge, at, song.duration, grid ?? { bpm: 120, offset: 0, beats: 4 }, step));
  }

  /** A closer look around the playhead when it's on screen, else around the middle of what is. */
  function zoom(factor: number) {
    const v = desk.view;
    const around = player.head >= v.start && player.head <= v.end ? player.head : (v.start + v.end) / 2;
    desk.view = zoomBy(v, factor, around, song.duration);
  }

  /** A button clicked with a pointer lets go of the focus, so Space plays next instead of pressing
   *  it again; one used from the keyboard keeps it. */
  function letGo(e: MouseEvent) {
    if (e.detail > 0) (e.currentTarget as HTMLElement).blur();
  }

  // Space plays and pauses; the arrows step the playhead (with Shift further); I and O set the edges.
  // Not while typing, in a dialog, or where the focused control has those keys itself.
  $effect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      if (document.querySelector('[aria-modal="true"], dialog[open]')) return;
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (el?.closest('[role="slider"], [role="radio"], [role="tab"], [role="option"], [role="menuitem"], [role="switch"], audio, video')) return;
        e.preventDefault();
        move(e.key === 'ArrowLeft' ? -1 : 1, e.shiftKey);
      } else if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        set('start');
      } else if (e.key === 'o' || e.key === 'O') {
        e.preventDefault();
        set('end');
      }
    };
    addEventListener('keydown', keys);
    const off = space(play);
    return () => {
      removeEventListener('keydown', keys);
      off();
    };
  });

  // ── The edges, typed ──────────────────────────────────────────────────────────────────────

  /** The field being typed in, and what's typed; otherwise the fields show the edges. */
  let typing = $state<{ edge: 'start' | 'end'; text: string } | null>(null);
  let bad = $state(false);

  const shown = (edge: 'start' | 'end') => (step === 'time' || !grid ? formatTime(desk.span[edge], mark) : formatPlace(desk.span[edge], grid, step, edge, endBar));
  const label = (edge: 'start' | 'end') => (step === 'time' ? w(edge) : w(step === 'bar' ? (edge === 'start' ? 'fromBar' : 'toBar') : edge === 'start' ? 'fromBeat' : 'toBeat'));

  function typed(edge: 'start' | 'end') {
    if (typing?.edge !== edge) return;
    const text = typing.text;
    typing = null;
    // Left as it was: an edge between two hundredths stays there.
    if (text === shown(edge)) return void (bad = false);
    const t = step === 'time' || !grid ? parseTime(text) : parsePlace(text, grid, edge, endBar);
    bad = !Number.isFinite(t);
    if (bad) return;
    if (player.playing) player.pause();
    desk.edge(edge, t);
    desk.commit();
    player.head = desk.span.start;
  }

  // Counted the other way, the number stays and the part grows or shrinks by that bar or beat. A part
  // that runs to the song's end keeps its end.
  let counted = untrack(() => endBar);
  $effect(() => {
    if (endBar === counted) return;
    counted = endBar;
    untrack(() => {
      if (step === 'time' || !grid || desk.span.end >= song.duration - 0.001) return;
      if (player.playing) player.pause();
      desk.edge('end', desk.span.end + (endBar ? 1 : -1) * stepSec(grid, step));
      desk.commit();
    });
  });

  const count = $derived.by(() => {
    if (step === 'time' || !grid) return '';
    const n = countOf(desk.span, grid, step);
    if (n === 1) return w(step === 'bar' ? 'oneBar' : 'oneBeat');
    return w(step === 'bar' ? 'nBars' : 'nBeats', { n: formatNumber(n, mark, { max: 1 }) });
  });

  // ── The grid, put right ───────────────────────────────────────────────────────────────────

  /** The tempo as typed, until it's a number the grid takes. */
  let tempo = $state<string | null>(null);
  const tempoShown = $derived(tempo ?? (grid ? formatNumber(grid.bpm, mark, { max: 2 }) : ''));
  let tempoTimer: ReturnType<typeof setTimeout> | undefined;

  function typeTempo(text: string) {
    tempo = text;
    clearTimeout(tempoTimer);
    // Once the typing pauses, so "12" on the way to "128" moves nothing.
    tempoTimer = setTimeout(() => {
      const bpm = parseNumber(text);
      if (bpm >= BPM_MIN && bpm <= BPM_MAX) {
        desk.change({ bpm });
        tempo = null;
      }
    }, 700);
  }

  function times(k: number) {
    if (!grid) return;
    clearTimeout(tempoTimer);
    tempo = null;
    desk.change({ bpm: Math.round(grid.bpm * k * 100) / 100 });
  }
</script>

<div class="over">
  <Seg
    label={w('sit')}
    value={asked}
    options={[
      { value: 'time' as Step, label: w('time') },
      { value: 'beat' as Step, label: w('beats') },
      { value: 'bar' as Step, label: w('bars') },
    ]}
    onchange={choose}
  />
  <span class="looks">
    <button type="button" class="btn look" aria-label={w('wider')} title={w('wider')} disabled={!zoomed(desk.view, song.duration)} onclick={(e) => (letGo(e), zoom(0.5))}><ZoomOut aria-hidden="true" /></button>
    <button type="button" class="btn look" aria-label={w('closer')} title={w('closer')} disabled={near <= MIN_VIEW + 0.01} onclick={(e) => (letGo(e), zoom(2))}><ZoomIn aria-hidden="true" /></button>
  </span>
</div>
<div>
  <Strip
    peaks={song.peaks}
    top={song.top}
    duration={song.duration}
    span={desk.span}
    head={player.head}
    playing={player.playing !== null}
    view={desk.view}
    {grid}
    {step}
    {endBar}
    {fades}
    onedge={(edge, to) => {
      if (player.playing) player.pause();
      desk.edge(edge, to);
      player.head = desk.span[edge];
    }}
    oncommit={() => desk.commit()}
    onseek={(t) => player.seek(t)}
    onview={(v) => (desk.view = v)}
  />
</div>
<div class="deck">
  <button type="button" class="btn main play" class:ink={player.playing !== 'on'} onclick={play} aria-keyshortcuts="Space">
    {#if player.playing}<Pause aria-hidden="true" />{w('pause')}{:else}<Play aria-hidden="true" />{w('play')}{/if}
  </button>
  <button type="button" class="btn step" aria-label={w('back')} title={w('back')} aria-keyshortcuts="ArrowLeft" onclick={(e) => (letGo(e), move(-1, e.shiftKey))}><StepBack aria-hidden="true" /></button>
  <button type="button" class="btn step" aria-label={w('on')} title={w('on')} aria-keyshortcuts="ArrowRight" onclick={(e) => (letGo(e), move(1, e.shiftKey))}><StepForward aria-hidden="true" /></button>
</div>
<div class="pairs" role="group" aria-label={w('trim')}>
  <div class="cell">
    <span class="label">{w('head')}</span>
    <output class="figure">{formatTime(player.head, mark)}{#if step !== 'time' && grid}<small>{formatPlace(player.head, grid, 'beat')}</small>{/if}</output>
  </div>
  <div class="cell">
    <span class="label">{w('kept')}</span>
    <output class="figure kept">{formatTime(desk.span.end - desk.span.start, mark)}{#if count}<small>{count}</small>{/if}</output>
  </div>
  {#each EDGES as edge (edge)}
    <label class="cell">
      <span class="label">{label(edge)}</span>
      <input
        class="field"
        type="text"
        inputmode={step === 'time' ? 'text' : 'decimal'}
        autocomplete="off"
        spellcheck="false"
        value={typing?.edge === edge ? typing.text : shown(edge)}
        onfocus={(e) => {
          typing = { edge, text: e.currentTarget.value };
          e.currentTarget.select();
        }}
        oninput={(e) => (typing = { edge, text: e.currentTarget.value })}
        onblur={() => typed(edge)}
        onkeydown={(e) => {
          if (e.key !== 'Enter') return;
          typed(edge);
          e.currentTarget.blur();
        }}
      />
    </label>
  {/each}
  {#if step !== 'time'}
    <div class="keep"><Check checked={endBar} label={w(step === 'bar' ? 'endBar' : 'endBeat')} onchange={onendbar} /></div>
  {/if}
  <button type="button" class="btn act" title={w('setStartTip')} aria-keyshortcuts="I" onclick={(e) => (letGo(e), set('start'))}>
    <ArrowLeftToLine aria-hidden="true" /><span>{w('setStart')}</span><kbd aria-hidden="true">I</kbd>
  </button>
  <button type="button" class="btn act" title={w('setEndTip')} aria-keyshortcuts="O" onclick={(e) => (letGo(e), set('end'))}>
    <ArrowRightToLine aria-hidden="true" /><span>{w('setEnd')}</span><kbd aria-hidden="true">O</kbd>
  </button>
  {#if oncut}
    <button type="button" class="btn act" onclick={(e) => (letGo(e), oncut())}><Brackets aria-hidden="true" /><span>{w('playCut')}</span></button>
  {/if}
  <button type="button" class="btn act" onclick={(e) => (letGo(e), desk.reset())} disabled={!isTrimmed(desk.span, song.duration)}><span>{w('whole')}</span></button>
</div>
{#if bad}<p class="note bad" role="alert">{step === 'time' ? w('badTime', { example: formatTime(65.3, mark) }) : w(step === 'bar' ? 'badBar' : 'badBeat')}</p>{/if}
{#if player.failed}<p class="note" role="alert">{w('cantPlay')}</p>{/if}

{#if asked !== 'time'}
  {#if !grid}
    <p class="note" aria-live="polite">{w('listening')}</p>
  {:else}
    <div class="grid-right" role="group" aria-label={w('tempo')}>
      <div class="tempo">
        <NumIn value={tempoShown} label={w('tempo')} unit="BPM" size="mid" width="150px" oninput={typeTempo} />
        <button type="button" class="btn look" aria-label={w('half')} title={w('half')} disabled={grid.bpm / 2 < BPM_MIN} onclick={() => times(0.5)}>½×</button>
        <button type="button" class="btn look" aria-label={w('double')} title={w('double')} disabled={grid.bpm * 2 > BPM_MAX} onclick={() => times(2)}>2×</button>
      </div>
      <div class="meter">
        <span class="label">{w('perBar')}</span>
        <Seg label={w('perBar')} value={grid.beats} options={METERS.map((n) => ({ value: n as number, label: String(n) }))} onchange={(beats) => desk.change({ beats })} />
      </div>
      <button type="button" class="btn act" title={w('barOneTip')} onclick={(e) => (letGo(e), desk.setGrid(barLineAt(grid, player.head)))}><span>{w('barOne')}</span></button>
      <p class="note">{desk.found && desk.found.confidence >= 0.12 ? w('found') : w('unsure')}</p>
    </div>
  {/if}
{/if}

<style>
  .over {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .looks {
    display: flex;
    gap: 6px;
  }

  .btn.look {
    flex: none;
    width: 44px;
    min-height: 44px;
    padding: 0;
    justify-content: center;
  }

  .btn.look :global(svg) {
    width: 18px;
    height: 18px;
  }

  /* Play, as wide as there's room, and a step either way. */
  .deck {
    display: flex;
    gap: 8px;
  }

  .btn.main.play {
    flex: 1 1 auto;
    width: auto;
    min-width: 0;
  }

  .btn.step {
    flex: none;
    width: 56px;
    min-height: 56px;
    padding: 0;
  }

  .btn.step :global(svg) {
    width: 20px;
    height: 20px;
  }

  /* The playhead and the length kept, the edges, and what puts them: two columns, each edge over its
     own button. */
  .pairs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px 12px;
    align-items: end;
  }

  .cell {
    display: grid;
    gap: 4px;
    min-width: 0;
  }

  /* Under the end's field. */
  .keep {
    grid-column: 2;
    min-width: 0;
  }

  .cell .field {
    font-family: var(--mono);
    font-variant-numeric: tabular-nums;
    min-height: 44px;
  }

  .figure {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 10px;
    font-family: var(--mono);
    font-size: 16px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    padding: 0 2px;
  }

  .figure small {
    font-size: 13px;
    font-weight: 500;
    color: var(--ink-2);
  }

  .btn.act {
    align-self: stretch;
    justify-content: flex-start;
    min-height: 44px;
    min-width: 0;
    padding-inline: 12px;
    white-space: normal;
    text-align: left;
  }

  .btn.act span {
    min-width: 0;
  }

  .btn.act :global(svg) {
    flex: none;
  }

  /* The letter in the sans: the mono's O reads as a zero. */
  kbd {
    display: none;
    margin-left: auto;
    padding: 0 5px;
    border: 1px solid var(--rule);
    border-radius: 2px;
    font-family: var(--sans);
    font-size: 12px;
    font-weight: 600;
    line-height: 18px;
    color: var(--ink-2);
  }

  @media (hover: hover) and (pointer: fine) and (min-width: 600px) {
    kbd {
      display: inline-block;
    }
  }

  .grid-right {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    align-items: end;
    padding-top: 12px;
    border-top: 1px solid var(--rule);
  }

  .tempo {
    display: flex;
    align-items: flex-end;
    gap: 6px;
    grid-column: 1 / -1;
  }

  .meter {
    display: grid;
    gap: 6px;
    min-width: 0;
  }

  .grid-right .note {
    grid-column: 1 / -1;
  }

  @media (min-width: 1100px) {
    .grid-right {
      grid-template-columns: auto auto minmax(0, 1fr);
    }

    .tempo {
      grid-column: auto;
    }
  }
</style>
