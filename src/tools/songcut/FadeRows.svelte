<!-- The spec sheet's two rows for the fades, the same in Trim a song and Song to video. -->
<script lang="ts">
  import Seg from '../../components/kit/Seg.svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { FADES_IN, FADES_OUT, type Fades } from './songcut.ts';

  let { fades, onchange }: { fades: Fades; onchange: (fades: Fades) => void } = $props();

  const w = words({
    en: { in: 'Fade in', out: 'Fade out', off: 'Off' },
    de: { in: 'Einblenden', out: 'Ausblenden', off: 'Aus' },
  });
  const options = (list: readonly number[]) => list.map((n) => ({ value: n, label: n ? `${n} s` : w('off') }));
</script>

<div>
  <dt>{w('in')}</dt>
  <dd><Seg label={w('in')} value={fades.in} options={options(FADES_IN)} onchange={(v) => onchange({ ...fades, in: v })} /></dd>
</div>
<div>
  <dt>{w('out')}</dt>
  <dd><Seg label={w('out')} value={fades.out} options={options(FADES_OUT)} onchange={(v) => onchange({ ...fades, out: v })} /></dd>
</div>
