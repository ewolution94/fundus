<!-- General: the family's language and theme (Folio's ewo-settings-basics). -->
<script lang="ts">
  import { prefs, type Language } from '../../lib/prefs.svelte.ts';
  import { theme, type ThemePreference } from '../../lib/theme.svelte.ts';
  import { setLanguage } from '../../lib/i18n.svelte.ts';
</script>

<div class="basics">
  <ewo-settings-basics
    language={prefs.language}
    theme={theme.preference}
    onlanguage-change={(e) => setLanguage(e.detail.value as Language)}
    ontheme-change={(e) => theme.set(e.detail.value as ThemePreference)}
  ></ewo-settings-basics>
</div>

<style>
  .basics {
    padding: 14px 0;
  }
</style>
