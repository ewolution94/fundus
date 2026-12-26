<!-- Paper & numbers: page size, units, the decimal mark, the week, the home time zone (each
     follows the device until it's changed) and how a range of bars is counted. -->
<script lang="ts">
  import Seg from '../kit/Seg.svelte';
  import Row from './Row.svelte';
  import { t } from '../../lib/i18n.svelte.ts';
  import { shared, isDefault } from '../../lib/settings.svelte.ts';

  const zones = (() => {
    try {
      return (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf('timeZone');
    } catch {
      return [shared.homeZone];
    }
  })();

  const device = (key: Parameters<typeof isDefault>[0]) => (isDefault(key) ? t('settings.followsDevice') : undefined);
</script>

<Row name={t('set.pageSize')} hint={device('pageSize')}>
  <Seg label={t('set.pageSize')} value={shared.pageSize} options={[{ value: 'a4', label: 'A4' }, { value: 'letter', label: 'Letter' }]} onchange={(v) => (shared.pageSize = v)} />
</Row>
<Row name={t('set.units')} hint={device('units')}>
  <Seg label={t('set.units')} value={shared.units} options={[{ value: 'metric', label: t('set.units.metric') }, { value: 'imperial', label: t('set.units.imperial') }]} onchange={(v) => (shared.units = v)} />
</Row>
<Row name={t('set.decimal')} hint={device('decimal')}>
  <Seg label={t('set.decimal')} value={shared.decimal} options={[{ value: 'comma', label: t('set.decimal.comma') }, { value: 'point', label: t('set.decimal.point') }]} onchange={(v) => (shared.decimal = v)} />
</Row>
<Row name={t('set.week')} hint={device('week')}>
  <Seg label={t('set.week')} value={shared.week} options={[{ value: 'iso', label: t('set.week.iso') }, { value: 'us', label: t('set.week.us') }]} onchange={(v) => (shared.week = v)} />
</Row>
<Row name={t('set.homeZone')} hint={device('homeZone')} field="home-zone">
  <select id="home-zone" class="field" value={shared.homeZone} onchange={(e) => (shared.homeZone = e.currentTarget.value)}>
    {#each zones as z (z)}<option value={z}>{z.replace(/_/g, ' ')}</option>{/each}
  </select>
</Row>
<Row name={t('set.endBar')} hint={t('set.endBar.hint')}>
  <Seg label={t('set.endBar')} value={shared.endBar ? 'on' : 'off'} options={[{ value: 'off', label: t('set.endBar.off') }, { value: 'on', label: t('set.endBar.on') }]} onchange={(v) => (shared.endBar = v === 'on')} />
</Row>

<style>
  select.field {
    max-width: min(320px, 100%);
  }

  @container settings (min-width: 440px) {
    select.field {
      max-width: 240px;
    }
  }
</style>
