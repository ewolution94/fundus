<!-- Files: names, when many become a ZIP, the password words and the CSV separator. -->
<script lang="ts">
  import Seg from '../kit/Seg.svelte';
  import Row from './Row.svelte';
  import { t } from '../../lib/i18n.svelte.ts';
  import { shared, isDefault } from '../../lib/settings.svelte.ts';
</script>

<Row name={t('set.names')} hint={shared.names === 'suffix' ? 'IMG_4127-small.jpg' : 'IMG_4127.jpg'} mono>
  <Seg label={t('set.names')} value={shared.names} options={[{ value: 'suffix', label: t('set.names.suffix') }, { value: 'same', label: t('set.names.same') }]} onchange={(v) => (shared.names = v)} />
</Row>
<Row name={t('set.zipFrom')} hint={t('set.zipFrom.hint')}>
  <Seg
    label={t('set.zipFrom')}
    value={shared.zipFrom}
    options={[
      { value: 2, label: '2' },
      { value: 5, label: '5' },
      { value: 10, label: '10' },
      { value: 0, label: t('set.zipFrom.never') },
    ]}
    onchange={(v) => (shared.zipFrom = v)}
  />
</Row>
<Row name={t('set.passwordWords')} hint={isDefault('passwordWords') ? t('settings.followsDevice') : undefined}>
  <Seg label={t('set.passwordWords')} value={shared.passwordWords} options={[{ value: 'en', label: t('set.passwordWords.en') }, { value: 'de', label: t('set.passwordWords.de') }]} onchange={(v) => (shared.passwordWords = v)} />
</Row>
<Row name={t('set.csv')} hint={isDefault('csv') ? t('set.csv.hint') : undefined}>
  <Seg label={t('set.csv')} value={shared.csv} options={[{ value: 'semicolon', label: t('set.csv.semicolon') }, { value: 'comma', label: t('set.csv.comma') }]} onchange={(v) => (shared.csv = v)} />
</Row>
