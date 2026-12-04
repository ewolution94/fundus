<!-- General: the family's language and theme (Folio's ewo-settings-basics), then Fundus's own
     colours: each shelf in its colour, or the monochrome look (src/lib/palette.svelte.ts), and motion:
     as this device says, or still (src/lib/motion.svelte.ts). -->
<script lang="ts">
  import Seg from '../kit/Seg.svelte';
  import Row from './Row.svelte';
  import { prefs, type Language } from '../../lib/prefs.svelte.ts';
  import { theme, type ThemePreference } from '../../lib/theme.svelte.ts';
  import { palette, type Palette } from '../../lib/palette.svelte.ts';
  import { motion, type Motion } from '../../lib/motion.svelte.ts';
  import { setLanguage, t } from '../../lib/i18n.svelte.ts';
</script>

<div class="basics">
  <ewo-settings-basics
    language={prefs.language}
    theme={theme.preference}
    onlanguage-change={(e) => setLanguage(e.detail.value as Language)}
    ontheme-change={(e) => theme.set(e.detail.value as ThemePreference)}
  ></ewo-settings-basics>
</div>
<Row name={t('set.palette')} hint={t('set.palette.hint')}>
  <Seg
    label={t('set.palette')}
    value={palette.current}
    options={[
      { value: 'colour', label: t('set.palette.colour') },
      { value: 'mono', label: t('set.palette.mono') },
    ] as { value: Palette; label: string }[]}
    onchange={(v) => palette.set(v)}
  />
</Row>
<Row name={t('set.motion')} hint={t('set.motion.hint')}>
  <Seg
    label={t('set.motion')}
    value={motion.current}
    options={[
      { value: 'default', label: t('set.motion.default') },
      { value: 'reduced', label: t('set.motion.reduced') },
    ] as { value: Motion; label: string }[]}
    onchange={(v) => motion.set(v)}
  />
</Row>

<style>
  .basics {
    padding: 14px 0;
    border-bottom: 1px solid var(--rule);
  }
</style>
