<!--
  The Keys check: a keyboard that lights up key by key (by KeyboardEvent.code, so by where the key
  is, whatever it writes), the keys held now marked, and the last ones pressed listed. While the
  keyboard has the focus it takes every key, Tab and Escape included; Escape twice in a row lets go.
-->
<script lang="ts">
  import { Delete, Command, Menu, ArrowBigUp, ArrowLeft, ArrowUp, ArrowDown, ArrowRight } from '@lucide/svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { ROWS, DRAWN, rowUnits, isWritingKey, keyName, type Key } from './keys.ts';

  interface Props {
    onresult: (detail: string) => void;
  }

  let { onresult }: Props = $props();

  const w = words({
    en: {
      board: 'Keyboard test: press the keys',
      how: 'Click or tap the keyboard, then press every key once. Each lights up where it is, whatever your layout writes.',
      focus: 'Click here, then press the keys',
      listening: 'Listening: Esc twice in a row lets go',
      last: 'Last pressed',
      none: 'Nothing yet',
      other: 'Not drawn here',
      'count.one': '{n} key pressed',
      'count.other': '{n} keys pressed',
      cant: 'Some keys never reach a page (Fn, and shortcuts the system keeps, like Cmd+Tab): they stay unlit.',
    },
    de: {
      board: 'Tastaturtest: drück die Tasten',
      how: 'Klick oder tipp auf die Tastatur und drück dann jede Taste einmal. Jede leuchtet da auf, wo sie liegt, egal was dein Layout schreibt.',
      focus: 'Hier klicken, dann die Tasten drücken',
      listening: 'Hört zu: zweimal Esc hintereinander lässt los',
      last: 'Zuletzt gedrückt',
      none: 'Noch nichts',
      other: 'Hier nicht gezeichnet',
      'count.one': '{n} Taste gedrückt',
      'count.other': '{n} Tasten gedrückt',
      cant: 'Manche Tasten erreichen nie eine Seite (Fn und Kürzel, die das System behält, wie Cmd+Tab): sie bleiben dunkel.',
    },
  });

  let board = $state<HTMLDivElement>();
  let focused = $state(false);
  let pressed = $state<Set<string>>(new Set());
  let held = $state<Set<string>>(new Set());
  let recent = $state<string[]>([]);
  let labels = $state<Record<string, string>>({});
  /** When Esc was last pressed (none yet: a first Esc is never the second of two). */
  let lastEscape = -Infinity;

  // This keyboard's own letters, where the browser says them (Chromium).
  type LayoutMap = { get(code: string): string | undefined };
  const kb = (navigator as Navigator & { keyboard?: { getLayoutMap?: () => Promise<LayoutMap> } }).keyboard;
  void kb
    ?.getLayoutMap?.()
    .then((map) => {
      const own: Record<string, string> = {};
      for (const k of ROWS.flat()) if (isWritingKey(k.code)) own[k.code] = map.get(k.code)?.toUpperCase() ?? k.label;
      labels = own;
    })
    .catch(() => {});

  const others = $derived([...pressed].filter((c) => !DRAWN.has(c)));

  function report() {
    onresult(w('count', { n: pressed.size }));
  }

  function down(e: KeyboardEvent) {
    e.preventDefault();
    e.stopPropagation();
    const code = e.code || e.key;
    if (e.key === 'Escape') {
      if (e.timeStamp - lastEscape < 800) {
        board?.blur();
        lastEscape = -Infinity;
        return;
      }
      lastEscape = e.timeStamp;
    } else lastEscape = -Infinity;
    if (!pressed.has(code)) {
      pressed = new Set([...pressed, code]);
      report();
    }
    if (!held.has(code)) held = new Set([...held, code]);
    if (!e.repeat) recent = [keyName(e.key, e.code), ...recent].slice(0, 8);
  }

  function up(e: KeyboardEvent) {
    e.preventDefault();
    const code = e.code || e.key;
    // Some keys only ever send their release (Print Screen on Windows).
    if (!pressed.has(code)) {
      pressed = new Set([...pressed, code]);
      recent = [keyName(e.key, e.code), ...recent].slice(0, 8);
      report();
    }
    if (held.has(code)) {
      const next = new Set(held);
      next.delete(code);
      held = next;
    }
  }

  const icons = { back: Delete, meta: Command, menu: Menu, shift: ArrowBigUp, left: ArrowLeft, up: ArrowUp, down: ArrowDown, right: ArrowRight };
  const labelOf = (k: Key) => labels[k.code] ?? k.label;
</script>

<p class="note">{w('how')}</p>
<!-- An application: while it has the focus it takes every key, the way a keyboard tester must. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class="board"
  class:focused
  role="application"
  tabindex="0"
  aria-label={w('board')}
  aria-describedby="keys-count"
  bind:this={board}
  onkeydown={down}
  onkeyup={up}
  onfocus={() => (focused = true)}
  onblur={() => {
    focused = false;
    held = new Set();
  }}
>
  {#each ROWS as row, r (r)}
    <div class="row" style:--units={rowUnits(row)}>
      {#each row as k (k.code)}
        {@const Icon = k.icon ? icons[k.icon] : null}
        <span class="key" class:on={pressed.has(k.code)} class:held={held.has(k.code)} style:--w={k.w ?? 1} data-code={k.code}>
          {#if Icon}<Icon aria-hidden="true" />{:else}{labelOf(k)}{/if}
        </span>
      {/each}
    </div>
  {/each}
  <span class="say m">{focused ? w('listening') : w('focus')}</span>
</div>
<p class="note" id="keys-count" aria-live="polite" data-keys={pressed.size}>{w('count', { n: pressed.size })}</p>
<dl class="spec log">
  <div>
    <dt>{w('last')}</dt>
    <dd class="m recent">{recent.length ? recent.join('  ') : w('none')}</dd>
  </div>
  {#if others.length}
    <div>
      <dt>{w('other')}</dt>
      <dd class="m">{others.join(' ')}</dd>
    </div>
  {/if}
</dl>
<p class="note">{w('cant')}</p>

<style>
  .board {
    container-type: inline-size;
    display: grid;
    gap: 0.6cqw;
    padding: 10px;
    border: 1.5px solid var(--ink);
    border-radius: 2px;
    background: var(--sunk);
    cursor: pointer;
    outline: none;
    min-width: 0;
  }

  .board.focused {
    background: var(--card);
  }

  .board:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }

  .row {
    display: flex;
    gap: 0.6cqw;
    width: calc(var(--units) / 15 * 100%);
  }

  .key {
    flex: var(--w) 1 0;
    min-width: 0;
    height: max(22px, 5.6cqw);
    display: grid;
    place-items: center;
    border: 1px solid var(--rule);
    border-radius: 2px;
    background: var(--card);
    color: var(--ink-2);
    font: 500 max(8px, 1.9cqw) / 1 var(--mono);
    overflow: hidden;
    white-space: nowrap;
  }

  .key :global(svg) {
    width: max(10px, 2.4cqw);
    height: max(10px, 2.4cqw);
  }

  /* Pressed once: ink. Held now: the mark. */
  .key.on {
    background: var(--ink);
    border-color: var(--ink);
    color: var(--bg);
  }

  .key.held {
    background: var(--mark);
    border-color: var(--ink);
    color: var(--mark-ink);
  }

  .say {
    justify-self: center;
    margin-top: 4px;
    color: var(--ink-2);
    font-size: 11px;
    text-transform: uppercase;
    text-align: center;
  }

  .log {
    border-top: 0;
  }

  .recent {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
