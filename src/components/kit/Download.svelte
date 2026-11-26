<!--
  A tool that needs a model or a runtime (shared/models.mjs) shows this first: what it needs, how big,
  and that it comes from Fundus itself, once, and stays on the device. The user's tap starts the
  download, with progress; once everything is here (now, or already from an earlier visit) the tool's
  own body shows instead.

    <Download tool="cutout">{#snippet children()} …the tool… {/snippet}</Download>
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { onMount } from 'svelte';
  import { Download as DownloadIcon } from '@lucide/svelte';
  import { canKeep, download, missing, sizeOf, type Progress } from '../../lib/models.ts';
  import { formatBytes } from '../../lib/files.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { pick, words } from '../../lib/i18n.svelte.ts';

  interface Props {
    /** The tool's id in shared/models.mjs's NEEDS. */
    tool: string;
    /** What the tool works on, for "Your photos never leave this device". */
    what: { en: string; de: string };
    children: Snippet;
    onready?: () => void;
  }

  let { tool, what, children, onready }: Props = $props();

  const w = words({
    en: {
      head: 'One download first',
      body: 'This tool works with a model of {size}. It comes from Fundus itself, once, and stays on this device, so the tool works offline afterwards.',
      never: '{what} never leave this device.',
      go: 'Download {size}',
      busy: 'Downloading … {done} of {total}',
      failed: 'The download stopped ({why}). Try again: what has arrived is kept.',
      again: 'Try again',
      noKeep: 'This browser can’t keep it (a private window?), so it downloads again next time.',
      checking: 'Checking what’s on this device …',
    },
    de: {
      head: 'Erst ein Download',
      body: 'Dieses Werkzeug arbeitet mit einem Modell von {size}. Es kommt von Fundus selbst, einmal, und bleibt auf diesem Gerät, danach geht es auch offline.',
      never: '{what} verlassen dieses Gerät nie.',
      go: '{size} herunterladen',
      busy: 'Lädt … {done} von {total}',
      failed: 'Der Download ist abgebrochen ({why}). Versuch es noch einmal: Was schon da ist, bleibt.',
      again: 'Noch einmal',
      noKeep: 'Dieser Browser kann es nicht behalten (ein privates Fenster?), also lädt es beim nächsten Mal wieder.',
      checking: 'Sieht nach, was auf diesem Gerät ist …',
    },
  });

  let phase = $state<'checking' | 'need' | 'busy' | 'failed' | 'ready'>('checking');
  let size = $state(0);
  let progress = $state<Progress>({ done: 0, total: 0 });
  let why = $state('');
  const mb = (n: number) => formatBytes(n, shared.decimal);
  const whatText = $derived(pick(what));

  async function check() {
    const left = await missing(tool);
    size = sizeOf(left);
    if (!left.length) {
      phase = 'ready';
      onready?.();
    } else phase = 'need';
  }

  async function go() {
    phase = 'busy';
    progress = { done: 0, total: size };
    try {
      await download(tool, (p) => (progress = p));
      await check();
      // Without Cache Storage nothing was kept, but everything is fetched: go on.
      if (!canKeep()) {
        phase = 'ready';
        onready?.();
      }
    } catch (error) {
      why = String((error as Error)?.message ?? error);
      phase = 'failed';
    }
  }

  onMount(() => void check());
</script>

{#if phase === 'ready'}
  {@render children()}
{:else}
  <section class="work gate" aria-live="polite">
    <h2 class="h">{w('head')}</h2>
    {#if phase === 'checking'}
      <p class="note">{w('checking')}</p>
    {:else}
      <p>{w('body', { size: mb(size) })}</p>
      <p class="note">{w('never', { what: whatText })}</p>
      {#if !canKeep()}<p class="note">{w('noKeep')}</p>{/if}
      {#if phase === 'busy'}
        <progress max={progress.total || 1} value={progress.done}></progress>
        <p class="m count">{w('busy', { done: mb(progress.done), total: mb(progress.total) })}</p>
      {:else if phase === 'failed'}
        <p class="error">{w('failed', { why })}</p>
        <button type="button" class="btn ink" onclick={go}><DownloadIcon size={16} aria-hidden="true" />{w('again')}</button>
      {:else}
        <button type="button" class="btn ink" onclick={go}><DownloadIcon size={16} aria-hidden="true" />{w('go', { size: mb(size) })}</button>
      {/if}
    {/if}
  </section>
{/if}

<style>
  .gate {
    display: grid;
    gap: 12px;
    justify-items: start;
    max-width: 60ch;
    padding: 20px;
  }

  .gate p {
    margin: 0;
  }

  progress {
    width: 100%;
    height: 8px;
    accent-color: var(--ink);
  }

  .count {
    font-size: 12px;
    color: var(--ink-2);
  }
</style>
