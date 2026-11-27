<!-- Photos: what every photo tool saves. -->
<script lang="ts">
  import Seg from '../kit/Seg.svelte';
  import Check from '../kit/Check.svelte';
  import Row from './Row.svelte';
  import { t } from '../../lib/i18n.svelte.ts';
  import { shared, type PhotoFormat } from '../../lib/settings.svelte.ts';
</script>

<Row name={t('set.photoFormat')} hint={shared.photoFormat === 'same' ? t('set.photoFormat.sameHint') : t('set.photoFormat.hint')}>
  <Seg
    label={t('set.photoFormat')}
    value={shared.photoFormat}
    options={[
      { value: 'same', label: t('set.photoFormat.same') },
      { value: 'jpg', label: 'JPG' },
      { value: 'png', label: 'PNG' },
      { value: 'webp', label: 'WebP' },
    ] as { value: PhotoFormat; label: string }[]}
    onchange={(v) => (shared.photoFormat = v)}
  />
</Row>
<Row name={t('set.quality')} hint="JPG · WebP">
  <Seg
    label={t('set.quality')}
    value={shared.quality}
    options={[
      { value: 70, label: t('set.quality.small') },
      { value: 85, label: t('set.quality.good') },
      { value: 95, label: t('set.quality.best') },
    ]}
    onchange={(v) => (shared.quality = v)}
  />
</Row>
<Row>
  <Check checked={shared.stripLocation} label={t('set.strip')} hint={t('set.strip.hint')} onchange={(v) => (shared.stripLocation = v)} />
</Row>
<Row name={t('set.sizeTarget')}>
  <Seg
    label={t('set.sizeTarget')}
    value={shared.sizeTarget}
    options={[
      { value: 0.5, label: '500 KB' },
      { value: 1, label: '1 MB' },
      { value: 2, label: '2 MB' },
      { value: 5, label: '5 MB' },
    ]}
    onchange={(v) => (shared.sizeTarget = v)}
  />
</Row>
