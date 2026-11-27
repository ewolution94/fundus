<!-- Keys: the shell's shortcuts (computers only). -->
<script lang="ts">
  import { t } from '../../lib/i18n.svelte.ts';

  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
</script>

<dl>
  <div><dt><kbd>/</kbd></dt><dd>{t('keys.search')}</dd></div>
  <div><dt><kbd>,</kbd></dt><dd>{t('keys.settings')}</dd></div>
  <div><dt><kbd>{mac ? '⌘' : 'Ctrl'}</kbd><kbd>V</kbd></dt><dd>{t('keys.paste')}</dd></div>
  <div><dt><kbd>Esc</kbd></dt><dd>{t('keys.home')}</dd></div>
</dl>

<style>
  dl {
    display: grid;
    gap: 0.45rem;
    padding: 14px 0;
  }

  dl > div {
    display: grid;
    grid-template-columns: 6rem 1fr;
    align-items: center;
    gap: 0.75rem;
    font-size: 0.875rem;
  }

  dt {
    display: flex;
    gap: 0.2rem;
  }

  dd {
    margin: 0;
    color: var(--ink-2);
  }

  kbd {
    display: inline-grid;
    place-items: center;
    min-width: 1.5rem;
    height: 1.5rem;
    padding: 0 0.3rem;
    border: 1px solid var(--ink);
    font-family: var(--mono);
    font-size: 0.7rem;
  }
</style>
