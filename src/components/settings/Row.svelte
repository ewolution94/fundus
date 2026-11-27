<!--
  One setting on a settings page: its name and hint, then its control; side by side where the page
  is wide enough (the computer's pane), stacked on a phone. A switch (Check) brings its own words.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    name?: string;
    hint?: string;
    /** The hint is an example in mono (a file name, a size). */
    mono?: boolean;
    /** The id of the field the name labels (the time zone's select). */
    field?: string;
    children: Snippet;
  }

  let { name, hint, mono = false, field, children }: Props = $props();
</script>

<div class="set">
  {#if name}
    {#if field}
      <label class="l" for={field}><b>{name}</b>{#if hint}<small class:m={mono}>{hint}</small>{/if}</label>
    {:else}
      <div class="l"><b>{name}</b>{#if hint}<small class:m={mono}>{hint}</small>{/if}</div>
    {/if}
  {/if}
  {@render children()}
</div>

<style>
  .set {
    display: grid;
    gap: 6px;
    justify-items: start;
    align-items: center;
    padding: 12px 0;
    border-bottom: 1px solid var(--rule);
    min-width: 0;
  }

  .l {
    min-width: 0;
  }

  .l b {
    display: block;
    font-size: 15px;
    font-weight: 600;
  }

  .l small {
    display: block;
    font-size: 12px;
    color: var(--ink-2);
  }

  /* The computer's pane (and a wide phone held sideways): the control beside its name. */
  @container settings (min-width: 440px) {
    .set {
      grid-template-columns: minmax(0, 1fr) auto;
      column-gap: 16px;
    }

    .set > :global(:only-child) {
      grid-column: 1 / -1;
    }
  }
</style>
