<!--
  F-917 This browser: what the browser tells a page, read here and live: sizes, the pixel ratio and
  the safe areas, the preferences, pointers, language and time, the device, the user agent and its
  client hints, the codecs it plays and encodes, the GPU, and the newer features. Updated on a
  resize, a turn and a change of a setting; copied as Markdown or JSON for a bug report. Nothing is
  sent and nothing kept (probe.ts reads, browser.ts writes out).
-->
<script lang="ts">
  import CopyButton from '../../components/kit/CopyButton.svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import type { Item } from '../../lib/inbox.svelte.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import { GROUPS, CODECS, FEATURES, display, factName, toMarkdown, toJson, type Facts, type Raw, type Labels } from './browser.ts';
  import { live, fixed, queries, device, storage, highEntropy, codecs, graphics } from './probe.ts';

  let { tool }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      yes: 'yes',
      no: 'no',
      unknown: 'not told',
      pending: 'asking…',
      lead: 'The viewport in CSS pixels, at a pixel ratio of {dpr}. Everything here is read from this page as you look at it: nothing is sent, and the copies are for you to paste.',
      screenOf: 'screen {size}',
      markdown: 'Copy as Markdown',
      json: 'Copy as JSON',
      'g.screen': 'Screen',
      'g.prefs': 'Preferences',
      'g.input': 'Input',
      'g.locale': 'Language and time',
      'g.device': 'Device',
      'g.browser': 'Browser',
      'g.codecs': 'Codecs',
      'g.graphics': 'Graphics',
      'g.features': 'Newer features',
      'n.screen': 'CSS pixels, live',
      'n.prefs': 'from the system’s settings',
      'n.codecs': '1080p30 at 5 Mbit/s, stereo at 128 kbit/s',
      'n.features': 'tested the way a page would',
      'f.viewport': 'Viewport',
      'f.screen': 'Screen',
      'f.available': 'Available',
      'f.dpr': 'Pixel ratio',
      'f.safeArea': 'Safe area',
      'f.visualViewport': 'Visual viewport',
      'f.orientation': 'Orientation',
      'f.gamut': 'Colour gamut',
      'f.dynamicRange': 'Dynamic range',
      'f.colorDepth': 'Colour depth',
      'f.colorScheme': 'Colour scheme',
      'f.reducedMotion': 'Reduced motion',
      'f.contrast': 'Contrast',
      'f.reducedTransparency': 'Reduced transparency',
      'f.reducedData': 'Reduced data',
      'f.forcedColors': 'Forced colours',
      'f.pointer': 'Main pointer',
      'f.anyPointer': 'Every pointer',
      'f.hover': 'Hover',
      'f.anyHover': 'Any hover',
      'f.touchPoints': 'Touch points',
      'f.languages': 'Languages',
      'f.locale': 'Locale',
      'f.timeZone': 'Time zone',
      'f.offset': 'Offset',
      'f.hourCycle': 'Hour cycle',
      'f.dates': 'A date',
      'f.numbers': 'A number',
      'f.cores': 'Logical cores',
      'f.memory': 'Memory',
      'f.storage': 'Storage here',
      'f.userAgent': 'User agent',
      'f.brands': 'Brands',
      'f.platform': 'Platform',
      'f.mobile': 'Mobile',
      'f.highEntropy': 'More hints',
      'f.displayMode': 'Display mode',
      'f.cookies': 'Cookies',
      'f.isolated': 'Cross-origin isolated',
      'f.secure': 'Secure context',
      'f.pdfViewer': 'Shows PDFs',
      'f.webgpu': 'WebGPU',
      'f.webgl': 'WebGL',
      'f.webgl2': 'WebGL 2',
      'p.top': 'top',
      'p.right': 'right',
      'p.bottom': 'bottom',
      'p.left': 'left',
      'p.zoom': 'zoom',
      'p.storage': '{used} used of {quota}',
      'p.plays': 'plays',
      'p.smooth': 'smooth',
      'p.efficient': 'saves power',
      'p.encodes': 'encodes',
      'p.vendor': 'vendor',
      'p.architecture': 'architecture',
      'p.description': 'description',
      'p.renderer': 'renderer',
      'p.version': 'version',
      'p.bitness': 'bitness',
      'p.model': 'model',
      'p.platformVersion': 'platform version',
      'p.fullVersion': 'full versions',
      codec: 'Codec',
      plays: 'Plays',
      smooth: 'Smooth',
      efficient: 'Saves power',
      encodes: 'Encodes',
      notTold: 'The browser has no way to ask this',
      title: 'This browser',
      read: 'Read by Fundus (F-917) on {date}, {offset}.',
      copyUa: 'Copy',
    },
    de: {
      yes: 'ja',
      no: 'nein',
      unknown: 'nicht verraten',
      pending: 'wird gefragt…',
      lead: 'Der Viewport in CSS-Pixeln, bei einer Pixeldichte von {dpr}. Alles hier liest diese Seite, während du hinschaust: nichts wird gesendet, die Kopien sind zum Einfügen für dich.',
      screenOf: 'Bildschirm {size}',
      markdown: 'Als Markdown kopieren',
      json: 'Als JSON kopieren',
      'g.screen': 'Bildschirm',
      'g.prefs': 'Einstellungen',
      'g.input': 'Eingabe',
      'g.locale': 'Sprache und Zeit',
      'g.device': 'Gerät',
      'g.browser': 'Browser',
      'g.codecs': 'Codecs',
      'g.graphics': 'Grafik',
      'g.features': 'Neuere Features',
      'n.screen': 'CSS-Pixel, live',
      'n.prefs': 'aus den Einstellungen des Systems',
      'n.codecs': '1080p30 mit 5 Mbit/s, Stereo mit 128 kbit/s',
      'n.features': 'so geprüft, wie eine Seite es tut',
      'f.viewport': 'Viewport',
      'f.screen': 'Bildschirm',
      'f.available': 'Verfügbar',
      'f.dpr': 'Pixeldichte',
      'f.safeArea': 'Safe Area',
      'f.visualViewport': 'Visual Viewport',
      'f.orientation': 'Ausrichtung',
      'f.gamut': 'Farbraum',
      'f.dynamicRange': 'Dynamikumfang',
      'f.colorDepth': 'Farbtiefe',
      'f.colorScheme': 'Farbschema',
      'f.reducedMotion': 'Weniger Bewegung',
      'f.contrast': 'Kontrast',
      'f.reducedTransparency': 'Weniger Transparenz',
      'f.reducedData': 'Weniger Daten',
      'f.forcedColors': 'Erzwungene Farben',
      'f.pointer': 'Hauptzeiger',
      'f.anyPointer': 'Alle Zeiger',
      'f.hover': 'Hover',
      'f.anyHover': 'Irgendein Hover',
      'f.touchPoints': 'Touchpunkte',
      'f.languages': 'Sprachen',
      'f.locale': 'Locale',
      'f.timeZone': 'Zeitzone',
      'f.offset': 'Abstand zu UTC',
      'f.hourCycle': 'Stundenzählung',
      'f.dates': 'Ein Datum',
      'f.numbers': 'Eine Zahl',
      'f.cores': 'Logische Kerne',
      'f.memory': 'Arbeitsspeicher',
      'f.storage': 'Speicher hier',
      'f.userAgent': 'User Agent',
      'f.brands': 'Marken',
      'f.platform': 'Plattform',
      'f.mobile': 'Mobil',
      'f.highEntropy': 'Weitere Hinweise',
      'f.displayMode': 'Anzeigemodus',
      'f.cookies': 'Cookies',
      'f.isolated': 'Cross-Origin-isoliert',
      'f.secure': 'Sicherer Kontext',
      'f.pdfViewer': 'Zeigt PDFs',
      'p.top': 'oben',
      'p.right': 'rechts',
      'p.bottom': 'unten',
      'p.left': 'links',
      'p.zoom': 'Zoom',
      'p.storage': '{used} belegt von {quota}',
      'p.plays': 'spielt',
      'p.smooth': 'flüssig',
      'p.efficient': 'sparsam',
      'p.encodes': 'kodiert',
      'p.vendor': 'Hersteller',
      'p.architecture': 'Architektur',
      'p.description': 'Beschreibung',
      'p.renderer': 'Renderer',
      'p.version': 'Version',
      'p.bitness': 'Bits',
      'p.model': 'Modell',
      'p.platformVersion': 'Plattformversion',
      'p.fullVersion': 'volle Versionen',
      codec: 'Codec',
      plays: 'Spielt',
      smooth: 'Flüssig',
      efficient: 'Sparsam',
      encodes: 'Kodiert',
      notTold: 'Der Browser kann das nicht fragen',
      title: 'Dieser Browser',
      read: 'Gelesen von Fundus (F-917) am {date}, {offset}.',
      copyUa: 'Kopieren',
    },
  });

  type Key = Parameters<typeof w>[0];
  const ws = $derived({ yes: w('yes'), no: w('no'), unknown: w('unknown'), pending: w('pending') });
  const PARTS = ['top', 'right', 'bottom', 'left', 'zoom', 'storage', 'plays', 'smooth', 'efficient', 'encodes', 'vendor', 'architecture', 'description', 'renderer', 'version', 'bitness', 'model', 'platformVersion', 'fullVersion'];
  const parts = $derived(Object.fromEntries(PARTS.map((p) => [p, w(`p.${p}` as Key)])));
  const labels: Labels = $derived({
    title: w('title'),
    groups: Object.fromEntries(GROUPS.map(([g]) => [g, w(`g.${g}` as Key)])),
    facts: Object.fromEntries(GROUPS.flatMap(([, keys]) => keys).map((k) => [k, w(`f.${k}` as Key)])),
    parts,
    read: '',
  });

  let safe = $state<HTMLElement>();
  let now = $state(live(undefined));
  const once = fixed();
  const slow: { storage?: Raw; highEntropy?: Raw; codecs?: Record<string, Raw>; graphics?: Record<string, Raw> } = $state({});

  // The live facts again on anything that can change them; a frame gathers a burst into one read.
  $effect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => (now = live(safe)));
    };
    update();
    const lists = queries().map((q) => matchMedia(q));
    for (const l of lists) l.addEventListener('change', update);
    const targets: [EventTarget | null | undefined, string][] = [
      [window, 'resize'],
      [window, 'orientationchange'],
      [window, 'languagechange'],
      [window.visualViewport, 'resize'],
      [window.visualViewport, 'scroll'],
      [screen.orientation, 'change'],
    ];
    for (const [t, type] of targets) t?.addEventListener(type, update);
    return () => {
      cancelAnimationFrame(frame);
      for (const l of lists) l.removeEventListener('change', update);
      for (const [t, type] of targets) t?.removeEventListener(type, update);
    };
  });

  // The questions that take a moment, each shown as soon as it's answered.
  $effect(() => {
    let gone = false;
    const set = <K extends keyof typeof slow>(key: K) => (v: (typeof slow)[K]) => {
      if (!gone) slow[key] = v;
    };
    storage().then(set('storage'), () => set('storage')(null));
    highEntropy().then(set('highEntropy'), () => set('highEntropy')(null));
    codecs().then(set('codecs'), () => set('codecs')({}));
    graphics().then(set('graphics'), () => set('graphics')({ webgpu: null, webgl: null, webgl2: null }));
    return () => (gone = true);
  });

  const pendingAll = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, undefined]));
  const facts: Facts = $derived({
    screen: now.screen,
    prefs: now.prefs,
    input: now.input,
    locale: now.locale,
    device: { ...device(), storage: slow.storage },
    browser: { ...once.browser, highEntropy: slow.highEntropy, displayMode: now.browser.displayMode },
    codecs: slow.codecs ?? pendingAll(CODECS.map((c) => c.key)),
    graphics: slow.graphics ?? pendingAll(['webgpu', 'webgl', 'webgl2']),
    features: once.features,
  });

  const stamp = () => {
    const d = new Date();
    const two = (n: number) => String(n).padStart(2, '0');
    return { date: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`, iso: d.toISOString() };
  };
  const markdown = $derived(toMarkdown(facts, { ...labels, read: w('read', { date: stamp().date, offset: String(facts.locale.offset) }) }, ws));
  const json = $derived(toJson(facts, { by: `Fundus F-${tool.no}`, date: stamp().iso }));

  const mark = $derived(shared.decimal);
  const value = (key: string, v: Raw | undefined) => display(key, v, ws, parts, mark);
  /** A keyword the web defines (dark, reduce, portrait-primary): shown as code, not translated. */
  const KEYWORDS = new Set(['gamut', 'dynamicRange', 'orientation', 'colorScheme', 'reducedMotion', 'contrast', 'reducedTransparency', 'reducedData', 'forcedColors', 'pointer', 'anyPointer', 'hover', 'anyHover', 'displayMode', 'hourCycle', 'languages', 'locale', 'timeZone', 'platform']);

  const LEFT = ['screen', 'prefs', 'input', 'locale'];
  const RIGHT = ['browser', 'device', 'graphics', 'codecs', 'features'];
  const keysOf = (group: string) => GROUPS.find(([g]) => g === group)![1];
  const notes: Record<string, Key> = { screen: 'n.screen', prefs: 'n.prefs', codecs: 'n.codecs', features: 'n.features' };

  const vp = $derived(now.screen.viewport as { width: number; height: number });
  const sc = $derived(now.screen.screen as { width: number; height: number });
  const tri = (v: Raw | undefined) => (v === undefined ? 'pending' : v === null ? 'unknown' : v ? 'yes' : 'no');
</script>

<div class="brw">
  <div class="brw-safe" bind:this={safe} aria-hidden="true"></div>

  <div class="cols">
    <section class="wide stack brw-top" aria-label={w('f.viewport')}>
      <div class="big brw-big">
        <b>{vp.width} × {vp.height}</b>
        <em>@{now.screen.dpr}x</em>
        <span class="brw-sub">{w('screenOf', { size: `${sc.width} × ${sc.height}` })}</span>
      </div>
      <p class="note">{w('lead', { dpr: String(now.screen.dpr) })}</p>
      <div class="brw-copies">
        <CopyButton variant="button" text={markdown} label={w('markdown')} />
        <CopyButton variant="button" text={json} label={w('json')} />
      </div>
    </section>

    {#each [LEFT, RIGHT] as column, i (i)}
      <div class="stack">
        {#each column as group (group)}
          <section class="brw-g" aria-label={w(`g.${group}` as Key)}>
            <h2 class="h">{w(`g.${group}` as Key)}{#if notes[group]}<em>{w(notes[group])}</em>{/if}</h2>
            {#if group === 'codecs'}
              {@render codecTable()}
            {:else if group === 'features'}
              <ul class="brw-feat">
                {#each FEATURES as f (f.key)}
                  {@const v = facts.features[f.key]}
                  <li data-fact={f.key}><span>{f.name}</span><span class="brw-v {tri(v)}">{value(f.key, v)}</span></li>
                {/each}
              </ul>
            {:else}
              <dl class="spec">
                {#each keysOf(group) as key (key)}
                  {@const v = facts[group][key]}
                  <div data-fact={key}>
                    <dt>{factName(group, key, labels)}</dt>
                    <dd>
                      {#if key === 'userAgent' && typeof v === 'string'}
                        <code class="brw-ua">{v}</code>
                        <CopyButton text={v} label={w('copyUa')} />
                      {:else}
                        <span class="brw-v {typeof v === 'boolean' || v === null || v === undefined ? tri(v) : ''}" class:kw={KEYWORDS.has(key) && (typeof v === 'string' || (Array.isArray(v) && v.length > 0))}>{value(key, v)}</span>
                      {/if}
                    </dd>
                  </div>
                {/each}
              </dl>
            {/if}
          </section>
        {/each}
      </div>
    {/each}
  </div>
</div>

{#snippet codecTable()}
  <div class="brw-tw">
    <table class="brw-codecs">
      <thead>
        <tr>
          <th scope="col">{w('codec')}</th>
          <th scope="col">{w('plays')}</th>
          <th scope="col">{w('smooth')}</th>
          <th scope="col">{w('efficient')}</th>
          <th scope="col">{w('encodes')}</th>
        </tr>
      </thead>
      <tbody>
        {#each CODECS as c (c.key)}
          {@const row = facts.codecs[c.key] as Record<string, Raw> | undefined}
          <tr data-fact={c.key}>
            <th scope="row">{c.name}</th>
            {#each ['plays', 'smooth', 'efficient', 'encodes'] as k (k)}
              {@const v = row === undefined ? undefined : (row?.[k] ?? null)}
              <td class="brw-v {tri(v)}" title={v === null ? w('notTold') : undefined}>{v === undefined ? '…' : v === null ? '–' : v ? ws.yes : ws.no}</td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/snippet}

<style>
  .brw {
    display: grid;
    min-width: 0;
  }

  /* Padded by the safe-area insets, so their sizes can be read; never seen, never in the way. */
  .brw-safe {
    position: fixed;
    inset: 0;
    padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px);
    visibility: hidden;
    pointer-events: none;
    z-index: -1;
  }

  .stack {
    grid-template-columns: minmax(0, 1fr);
    gap: 22px;
  }

  .brw-top {
    gap: 10px;
  }

  .brw-sub {
    font-family: var(--mono);
    font-size: 12px;
    color: var(--ink-2);
  }

  .brw-top .note {
    max-width: 64ch;
  }

  .brw-copies {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .brw-g {
    display: grid;
    min-width: 0;
  }

  .spec > div {
    grid-template-columns: 112px minmax(0, 1fr);
    padding: 8px 0;
  }

  .brw-v {
    overflow-wrap: anywhere;
  }

  .brw-v.kw,
  .brw-ua {
    font-family: var(--mono);
    font-size: 13px;
  }

  .brw-ua {
    overflow-wrap: anywhere;
    line-height: 1.45;
  }

  .brw-v.no,
  .brw-v.unknown,
  .brw-v.pending {
    color: var(--ink-2);
  }

  .brw-feat {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1.5px solid var(--ink);
  }

  .brw-feat li {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 0;
    border-bottom: 1px solid var(--rule);
  }

  .brw-feat li > span:first-child {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .brw-feat .brw-v {
    font-family: var(--mono);
    font-size: 12px;
    text-transform: uppercase;
  }

  .brw-tw {
    overflow-x: auto;
    border-top: 1.5px solid var(--ink);
  }

  .brw-codecs {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
  }

  .brw-codecs th,
  .brw-codecs td {
    padding: 8px 6px;
    text-align: left;
    border-bottom: 1px solid var(--rule);
    white-space: nowrap;
  }

  .brw-codecs th:first-child {
    padding-left: 0;
  }

  .brw-codecs thead th {
    font-family: var(--mono);
    font-size: 10px;
    font-weight: 500;
    text-transform: uppercase;
    color: var(--ink-2);
  }

  .brw-codecs tbody th {
    font-weight: 700;
  }

  .brw-codecs td {
    font-family: var(--mono);
    font-size: 12px;
    text-transform: uppercase;
  }

  .brw-codecs td.yes,
  .brw-feat .brw-v.yes {
    color: var(--ink);
    font-weight: 700;
  }
</style>
