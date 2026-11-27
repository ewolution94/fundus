<!-- Memory: forget the pins and recents, or every tool's last options. -->
<script lang="ts">
  import { t } from '../../lib/i18n.svelte.ts';
  import { forgetOptions, yours } from '../../lib/memory.svelte.ts';
  import { toast } from '../../../vendor/ewo/elements/toaster.js';
</script>

<div class="buttons">
  <button type="button" class="btn small" onclick={() => (yours.clear(), toast(t('set.forgot')))}>{t('set.forget')}</button>
  <button type="button" class="btn small" onclick={() => (forgetOptions(), toast(t('set.forgot')))}>{t('set.forgetOptions')}</button>
</div>

<style>
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding: 14px 0;
  }

  .buttons .btn {
    white-space: normal;
    text-align: left;
  }
</style>
