<!-- The Vibration check: a short pattern through navigator.vibrate, where the browser has it. -->
<script lang="ts">
  import { words } from '../../lib/i18n.svelte.ts';

  const w = words({
    en: {
      how: 'Hold the device in your hand and feel for two short buzzes and a long one.',
      buzz: 'Vibrate',
      sent: 'Sent. Did you feel it?',
      refused: 'The browser didn’t vibrate (it may be in silent or battery-saving mode).',
      none: 'This browser can’t make the device vibrate (Safari and computers can’t): skip this check.',
    },
    de: {
      how: 'Halt das Gerät in der Hand und achte auf zwei kurze Summer und einen langen.',
      buzz: 'Vibrieren',
      sent: 'Gesendet. Hast du es gespürt?',
      refused: 'Der Browser hat nicht vibriert (vielleicht ist der Lautlos- oder Stromsparmodus an).',
      none: 'Dieser Browser kann das Gerät nicht vibrieren lassen (Safari und Computer können das nicht): überspring diesen Test.',
    },
  });

  const can = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  let said = $state('');

  function buzz() {
    said = navigator.vibrate([200, 120, 200, 120, 500]) ? w('sent') : w('refused');
  }
</script>

{#if can}
  <p class="note">{w('how')}</p>
  <button type="button" class="btn ink buzz" onclick={buzz}>{w('buzz')}</button>
  <p class="note" aria-live="polite">{said}</p>
{:else}
  <p class="note" data-vibrate="none">{w('none')}</p>
{/if}

<style>
  .buzz {
    justify-self: start;
    min-height: 44px;
  }
</style>
