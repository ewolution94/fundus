<!-- Shelves: the view the home opens on, the developer shelf, everything offline. -->
<script lang="ts">
  import Seg from '../kit/Seg.svelte';
  import Check from '../kit/Check.svelte';
  import Row from './Row.svelte';
  import { t } from '../../lib/i18n.svelte.ts';
  import { prefs, ui, type View } from '../../lib/prefs.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { goOffline, store } from './sections.svelte.ts';
</script>

<Row name={t('set.view')} hint={t('set.view.hint')}>
  <Seg
    label={t('set.view')}
    value={prefs.view}
    options={[
      { value: 'list', label: t('home.list') },
      { value: 'wall', label: t('home.wall') },
    ] as { value: View; label: string }[]}
    onchange={(v) => (prefs.view = ui.view = v)}
  />
</Row>
<Row>
  <Check checked={shared.dev} label={t('set.dev')} hint={t('set.dev.hint')} onchange={(v) => (shared.dev = v)} />
</Row>
<Row>
  <Check checked={shared.offline} disabled={store.offlineBusy} label={t('set.offline')} hint={t('set.offline.hint')} onchange={goOffline} />
</Row>
