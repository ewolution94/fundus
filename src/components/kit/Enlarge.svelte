<!--
  The button that shows a preview large (src/lib/lightbox.svelte.ts): a square with the expand mark
  at the top right of the box it's put in (that box is `position: relative`; a plate's .frame already
  is). `of` gives what to show when it's tapped: one piece, or a set and where to start in it.
  `inline` sets it in the flow instead (beside a row's buttons).
-->
<script lang="ts">
  import { Maximize2 } from '@lucide/svelte';
  import { show, type Piece } from '../../lib/lightbox.svelte.ts';
  import { t } from '../../lib/i18n.svelte.ts';

  interface Props {
    of: () => Piece | { pieces: Piece[]; index: number } | null | undefined;
    label?: string;
    inline?: boolean;
  }

  let { of, label, inline = false }: Props = $props();

  function open(e: MouseEvent) {
    e.stopPropagation();
    const what = of();
    if (!what) return;
    if ('pieces' in what) void show(what.pieces, what.index);
    else void show(what);
  }
</script>

<button type="button" class="enlarge" class:inline onclick={open} aria-label={label ?? t('lightbox.open')} title={label ?? t('lightbox.open')}>
  <Maximize2 aria-hidden="true" />
</button>

<style>
  .enlarge {
    position: absolute;
    top: 8px;
    right: 8px;
    z-index: 2;
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    padding: 0;
    border: 1.5px solid var(--ink);
    background: var(--card);
    color: var(--ink);
    cursor: zoom-in;
  }

  .enlarge.inline {
    position: static;
  }

  .enlarge :global(svg) {
    width: 18px;
    height: 18px;
  }

  @media (hover: hover) {
    .enlarge:hover {
      background: var(--ink);
      color: var(--bg);
    }
  }
</style>
