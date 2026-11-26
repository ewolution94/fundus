<!--
  Where on the page: a small page with its six spots, three along the top and three along the
  bottom, as a radio group. The arrow keys move the choice around the page. `other` marks the spot
  something else already holds (the line, or the numbers), faintly.
-->
<script lang="ts">
  import { words } from '../../lib/i18n.svelte.ts';
  import { SPOTS, type Spot } from './pdfstamp.ts';

  interface Props {
    value: Spot;
    label: string;
    other?: Spot | null;
    onchange: (spot: Spot) => void;
  }

  let { value, label, other = null, onchange }: Props = $props();

  const w = words({
    en: { tl: 'Top left', tc: 'Top centre', tr: 'Top right', bl: 'Bottom left', bc: 'Bottom centre', br: 'Bottom right' },
    de: { tl: 'Oben links', tc: 'Oben Mitte', tr: 'Oben rechts', bl: 'Unten links', bc: 'Unten Mitte', br: 'Unten rechts' },
  });

  let group: HTMLDivElement;

  function key(e: KeyboardEvent) {
    const i = SPOTS.indexOf(value);
    let next = i;
    if (e.key === 'ArrowRight') next = i % 3 === 2 ? i - 2 : i + 1;
    else if (e.key === 'ArrowLeft') next = i % 3 === 0 ? i + 2 : i - 1;
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') next = (i + 3) % 6;
    else return;
    e.preventDefault();
    onchange(SPOTS[next]);
    queueMicrotask(() => group.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus());
  }
</script>

<div class="spots" role="radiogroup" aria-label={label} bind:this={group} onkeydown={key} tabindex="-1">
  {#each SPOTS as s (s)}
    <button
      type="button"
      role="radio"
      class="spot {s}"
      class:on={s === value}
      class:other={s === other && s !== value}
      aria-checked={s === value}
      aria-label={w(s)}
      title={w(s)}
      tabindex={s === value ? 0 : -1}
      onclick={() => onchange(s)}
    >
      <span aria-hidden="true"></span>
    </button>
  {/each}
</div>

<style>
  /* A page 132 × 112, its spots in the top and bottom rows; the middle row is the page's text. */
  .spots {
    display: grid;
    grid-template-columns: repeat(3, 44px);
    grid-template-rows: 40px 32px 40px;
    width: max-content;
    border: 1.5px solid var(--ink);
    background: var(--card);
    outline: none;
    background-image: linear-gradient(var(--rule), var(--rule));
    background-size: 60% 1px;
    background-position: center 50%;
    background-repeat: no-repeat;
  }

  .spot {
    display: grid;
    padding: 0 8px;
    border: 0;
    background: none;
    touch-action: manipulation;
  }

  .spot.bl,
  .spot.bc,
  .spot.br {
    grid-row: 3;
  }

  .spot.tl,
  .spot.bl {
    justify-items: start;
  }

  .spot.tc,
  .spot.bc {
    justify-items: center;
  }

  .spot.tr,
  .spot.br {
    justify-items: end;
  }

  .spot.tl,
  .spot.tc,
  .spot.tr {
    align-items: start;
    padding-top: 9px;
  }

  .spot.bl,
  .spot.bc,
  .spot.br {
    align-items: end;
    padding-bottom: 9px;
  }

  /* A short line of text where it'd go. */
  .spot span {
    display: block;
    width: 18px;
    height: 6px;
    border: 1px solid var(--ink-2);
  }

  .spot.other span {
    border-style: dashed;
  }

  .spot.on span {
    width: 22px;
    height: 10px;
    background: var(--mark);
    border: 1.5px solid var(--mark-ink);
  }

  .spot:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: -2px;
  }

  @media (hover: hover) and (pointer: fine) {
    .spot:not(.on):hover span {
      border-color: var(--ink);
    }
  }
</style>
