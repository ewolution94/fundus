<!--
  A settings page's "Used by 9 tools": one line under the page's settings, which opens to each
  setting's tools by their numbers (UsedBy names each one). Nothing to say, no line.
-->
<script lang="ts">
  import { ChevronRight } from '@lucide/svelte';
  import UsedBy from '../kit/UsedBy.svelte';
  import { t } from '../../lib/i18n.svelte.ts';
  import type { Use } from './sections.svelte.ts';

  let { uses, open = $bindable(false) }: { uses: Use[]; open?: boolean } = $props();

  const id = $props.id();
  const lines = $derived(uses.filter((u) => u.tools.length));
  const count = $derived(new Set(lines.flatMap((u) => u.tools.map((tool) => tool.id))).size);
</script>

{#if count}
  <div class="uses">
    <button type="button" class="fold m" aria-expanded={open} aria-controls={open ? id : undefined} onclick={() => (open = !open)}>
      <ChevronRight aria-hidden="true" />
      {t(count === 1 ? 'settings.usedBy.one' : 'settings.usedBy.many', { n: count })}
    </button>
    {#if open}
      <dl {id}>
        {#each lines as u (u.label)}
          <div>
            <dt>{u.label}</dt>
            <dd><UsedBy tools={u.tools} label="" /></dd>
          </div>
        {/each}
      </dl>
    {/if}
  </div>
{/if}

<style>
  .uses {
    display: grid;
    padding-top: 4px;
  }

  .fold {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 40px;
    justify-self: start;
    color: var(--ink-2);
  }

  .fold :global(svg) {
    width: 14px;
    height: 14px;
    flex: none;
  }

  .fold[aria-expanded='true'] :global(svg) {
    rotate: 90deg;
  }

  @media (prefers-reduced-motion: no-preference) {
    .fold :global(svg) {
      transition: rotate 160ms ease;
    }
  }

  @media (hover: hover) and (pointer: fine) {
    .fold:hover {
      color: var(--ink);
    }
  }

  dl {
    display: grid;
    gap: 10px;
    padding: 2px 0 8px 20px;
  }

  dl > div {
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  dt {
    font-size: 12px;
    font-weight: 600;
  }

  dd {
    margin: 0;
    min-width: 0;
  }

  @container settings (min-width: 440px) {
    dl > div {
      grid-template-columns: 10rem minmax(0, 1fr);
      column-gap: 12px;
      align-items: baseline;
    }
  }
</style>
