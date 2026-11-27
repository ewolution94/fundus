<!--
  "Leave this tool?": asked when a way out would lose the work in it (src/lib/leave.svelte.ts). Stay is
  the default and has the focus; Esc and a tap beside the card stay too. A centred card that fades
  and rises in; the page behind doesn't scroll while it's up.
-->
<script lang="ts">
  import { leave, answered } from '../lib/leave.svelte.ts';
  import { currentTool } from '../lib/router.svelte.ts';
  import { pick, t } from '../lib/i18n.svelte.ts';
  import { lockScroll } from '../../vendor/ewo/elements/scroll-lock.js';

  let dialog = $state<HTMLDialogElement>();
  let stay = $state<HTMLButtonElement>();
  const tool = $derived(currentTool());

  $effect(() => {
    if (!dialog || !leave.asking) return;
    dialog.showModal();
    stay?.focus();
    const unlock = lockScroll();
    return () => {
      unlock();
      if (dialog?.open) dialog.close();
    };
  });
</script>

<dialog
  class="leave"
  bind:this={dialog}
  aria-labelledby="leave-title"
  aria-describedby="leave-body"
  oncancel={(e) => {
    e.preventDefault();
    answered(false);
  }}
  onclick={(e) => e.target === dialog && answered(false)}
>
  {#if leave.asking}
    <div class="card">
      <h2 id="leave-title">{t('leave.title', { tool: tool ? pick(tool.name) : '' })}</h2>
      <p id="leave-body">{t('leave.body')}</p>
      <div class="acts">
        <button type="button" class="btn ink" bind:this={stay} onclick={() => answered(false)}>{t('leave.stay')}</button>
        <button type="button" class="btn" onclick={() => answered(true)}>{t('leave.go')}</button>
      </div>
    </div>
  {/if}
</dialog>

<style>
  .leave {
    margin: auto;
    padding: 0;
    border: 0;
    background: none;
    max-width: min(420px, calc(100vw - 32px));
    width: 100%;
    color: var(--ink);
  }

  .leave::backdrop {
    background: rgb(0 0 0 / 0.5);
  }

  .leave[open] {
    animation: rise 160ms ease-out backwards;
  }

  .leave[open]::backdrop {
    animation: fade 160ms ease-out backwards;
  }

  .card {
    display: grid;
    gap: 12px;
    padding: 20px;
    border: 1.5px solid var(--ink);
    background: var(--card);
  }

  h2 {
    font-size: 22px;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.15;
    text-wrap: balance;
  }

  p {
    color: var(--ink-2);
  }

  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 4px;
  }

  .acts .btn {
    flex: 1 1 140px;
    min-height: 48px;
    font-weight: 700;
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
  }

  @keyframes fade {
    from {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .leave[open],
    .leave[open]::backdrop {
      animation: none;
    }
  }
</style>
