<!-- Downloads: the models and runtimes kept for a tool (src/lib/models.ts), each with Remove. -->
<script lang="ts">
  import Row from './Row.svelte';
  import { t } from '../../lib/i18n.svelte.ts';
  import { formatBytes } from '../../lib/files.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { dropDownload, packName, store } from './sections.svelte.ts';
</script>

{#each store.downloads as d (d.pack)}
  <Row name={packName(d.pack)} hint={formatBytes(d.bytes, shared.decimal)} mono>
    <button type="button" class="btn small" onclick={() => dropDownload(d.pack)}>{t('set.downloads.remove')}</button>
  </Row>
{:else}
  <p class="note">{t('set.downloads.none')}</p>
{/each}

<style>
  .note {
    display: block;
    padding: 14px 0;
  }
</style>
