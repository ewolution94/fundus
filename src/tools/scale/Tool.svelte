<!--
  F-916 Colour scale: one colour, picked (ColourIn, beside the field it follows) or typed in any CSS
  form, becomes an OKLCH ramp from 50 to 950, the colour on the step nearest its lightness or pinned
  to one. Each step brought into sRGB the CSS Color 4 way
  (and into Display P3), with its contrast on white and black (WCAG 2 and APCA) and AA for text
  marked; a light and a dark preview; out as CSS custom properties, Tailwind v4 and v3, and design
  tokens. Only the choices are kept, never the colour (scale.ts).
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Check as Tick } from '@lucide/svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import Check from '../../components/kit/Check.svelte';
  import CopyButton from '../../components/kit/CopyButton.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import ColourIn from '../../components/kit/ColourIn.svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { texts, type Item } from '../../lib/inbox.svelte.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import { parseColour, oklchOf, toHex } from '../colours/colours.ts';
  import { scale, STEPS, nearestStep, passesAA, tokenName, oklchText, widerInP3, toCss, toTailwind4, toTailwind3, toTokens, ratioText, type Step, type Shade } from './scale.ts';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      colour: 'Colour',
      pick: 'Pick the colour',
      placeholder: '#3b82f6, rgb(…), oklch(…), teal',
      unreadable: 'That isn’t a colour this tool can read. Try #3b82f6, rgb(59 130 246) or a name like teal.',
      clamped: 'Outside sRGB: the scale starts from the nearest colour inside.',
      name: 'Name',
      nameHint: 'For the variables: --{name}-500',
      place: 'Your colour',
      nearest: 'Nearest step',
      pinned: 'Pinned',
      pinTo: 'Pin it to',
      landsOn: 'It lands on {step}, the step nearest its lightness.',
      pinnedOn: 'It sits on {step}; the other steps stretch around it.',
      hue: 'Hue',
      hueShift: 'Turn the hue slightly',
      hueHint: 'Lights toward yellow, darks toward red or violet',
      ramp: 'The scale',
      rampNote: 'Contrast of text in each step, measured in sRGB',
      onWhite: 'On white',
      onBlack: 'On black',
      aa: 'AA',
      aaTitle: 'Passes AA for text (4.5:1)',
      own: 'your colour',
      mapped: 'Chroma lowered to fit sRGB',
      p3: 'P3',
      preview: 'Preview',
      light: 'Light',
      dark: 'Dark',
      button: 'Book a table',
      badge: 'New',
      heading: 'Heading on {step}',
      body: 'Body text in {text} on {bg},',
      link: 'a link in {link}',
      out: 'Out',
      css: 'CSS',
      tw4: 'Tailwind v4',
      tw3: 'Tailwind v3',
      tokens: 'JSON tokens',
      cssNote: 'Hex for every browser, oklch() where it’s understood, the wider P3 colours on screens that have them.',
      tw4Note: 'For app.css: Tailwind v4 reads its colours from @theme.',
      tw3Note: 'For tailwind.config.js.',
      tokensNote: 'The W3C design tokens format: each step in OKLCH with its hex.',
      output: 'The scale as code',
    },
    de: {
      colour: 'Farbe',
      pick: 'Farbe wählen',
      placeholder: '#3b82f6, rgb(…), oklch(…), teal',
      unreadable: 'Das ist keine Farbe, die dieses Werkzeug lesen kann. Versuch #3b82f6, rgb(59 130 246) oder einen Namen wie teal.',
      clamped: 'Außerhalb von sRGB: die Skala beginnt bei der nächsten Farbe darin.',
      name: 'Name',
      nameHint: 'Für die Variablen: --{name}-500',
      place: 'Deine Farbe',
      nearest: 'Nächste Stufe',
      pinned: 'Fest',
      pinTo: 'Fest auf',
      landsOn: 'Sie landet auf {step}, der Stufe, die ihrer Helligkeit am nächsten ist.',
      pinnedOn: 'Sie sitzt auf {step}; die anderen Stufen dehnen sich um sie.',
      hue: 'Farbton',
      hueShift: 'Farbton leicht drehen',
      hueHint: 'Helle Stufen Richtung Gelb, dunkle Richtung Rot oder Violett',
      ramp: 'Die Skala',
      rampNote: 'Kontrast von Text in jeder Stufe, gemessen in sRGB',
      onWhite: 'Auf Weiß',
      onBlack: 'Auf Schwarz',
      aa: 'AA',
      aaTitle: 'Besteht AA für Text (4,5:1)',
      own: 'deine Farbe',
      mapped: 'Chroma gesenkt, damit sie in sRGB passt',
      p3: 'P3',
      preview: 'Vorschau',
      light: 'Hell',
      dark: 'Dunkel',
      button: 'Tisch reservieren',
      badge: 'Neu',
      heading: 'Überschrift auf {step}',
      body: 'Fließtext in {text} auf {bg},',
      link: 'ein Link in {link}',
      out: 'Ausgabe',
      css: 'CSS',
      tw4: 'Tailwind v4',
      tw3: 'Tailwind v3',
      tokens: 'JSON-Tokens',
      cssNote: 'Hex für jeden Browser, oklch(), wo er es versteht, die weiteren P3-Farben auf Bildschirmen, die sie haben.',
      tw4Note: 'Für app.css: Tailwind v4 liest seine Farben aus @theme.',
      tw3Note: 'Für tailwind.config.js.',
      tokensNote: 'Das W3C-Format für Design-Tokens: jede Stufe in OKLCH mit ihrem Hex.',
      output: 'Die Skala als Code',
    },
  });

  // The choices are kept; the colour and its name are not.
  const o = remember('scale', { place: 'nearest' as 'nearest' | 'pinned', pin: 500 as number, hueShift: false, format: 'css' as 'css' | 'tw4' | 'tw3' | 'tokens' });

  let typed = $state('');
  let nameText = $state('');

  const parsed = $derived(typed.trim() ? parseColour(typed) : null);
  const colour = $derived(parsed ? { ...parsed, alpha: 1 } : { r: 0x3b / 255, g: 0x82 / 255, b: 0xf6 / 255, alpha: 1, clamped: false });
  const pin = $derived((STEPS as readonly number[]).includes(o.pin) ? (o.pin as Step) : 500);
  const anchor = $derived(o.place === 'pinned' ? pin : 'nearest');
  const shades = $derived(scale(colour, { anchor, hueShift: o.hueShift }));
  const ownStep = $derived(o.place === 'pinned' ? pin : nearestStep(oklchOf(colour)[0]));
  const name = $derived(tokenName(nameText));
  /** The colour the scale starts from, as the picker shows it; a pick there is typed into the field. */
  const baseHex = $derived(toHex(colour));
  const at = (step: Step) => shades.find((s) => s.step === step)!;

  const code = $derived(o.format === 'tw4' ? toTailwind4(shades, name) : o.format === 'tw3' ? toTailwind3(shades, name) : o.format === 'tokens' ? toTokens(shades, name) : toCss(shades, name));
  const fileName = $derived(o.format === 'tw4' ? `${name}.theme.css` : o.format === 'tw3' ? 'tailwind.config.js' : o.format === 'tokens' ? `${name}.tokens.json` : `${name}.css`);
  /** A colour typed that can't be read: no scale goes out (the one shown is the example's). */
  const unread = $derived(!!typed.trim() && !parsed);
  const outputs = $derived(unread ? null : [{ blob: new Blob([code], { type: o.format === 'tokens' ? 'application/json' : o.format === 'tw3' ? 'text/javascript' : 'text/css' }), name: fileName }]);
  const formatNote = $derived(w(o.format === 'tw4' ? 'tw4Note' : o.format === 'tw3' ? 'tw3Note' : o.format === 'tokens' ? 'tokensNote' : 'cssNote'));

  /** White or black on a step, whichever stands out more. */
  const textOn = (s: Shade) => (s.onWhite.ratio >= s.onBlack.ratio ? '#ffffff' : '#000000');
  const lc = (n: number) => `Lc ${n < 0 ? '−' : ''}${Math.abs(Math.round(n))}`;

  // A colour handed in (pasted on the home, or from another tool) starts the scale.
  const given = untrack(() => texts(items)).find((t) => parseColour(t));
  if (given) typed = given.trim();
</script>

<div class="scl">
  <div class="cols">
    <div class="stack">
      <dl class="spec">
        <div>
          <dt>{w('colour')}</dt>
          <dd>
            <div class="in">
              <ColourIn bare value={baseHex} label={w('pick')} oninput={(v) => (typed = v)} />
              <input
                class="field code"
                type="text"
                aria-label={w('colour')}
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                placeholder={w('placeholder')}
                value={typed}
                oninput={(e) => (typed = e.currentTarget.value)}
              />
            </div>
            {#if typed.trim() && !parsed}
              <span class="note bad" role="alert">{w('unreadable')}</span>
            {:else if parsed?.clamped}
              <span class="note">{w('clamped')}</span>
            {/if}
          </dd>
        </div>
        <div>
          <dt>{w('name')}</dt>
          <dd>
            <input class="field code" type="text" aria-label={w('name')} autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="brand" value={nameText} oninput={(e) => (nameText = e.currentTarget.value)} />
            <span class="note">{w('nameHint', { name })}</span>
          </dd>
        </div>
        <div>
          <dt>{w('place')}</dt>
          <dd>
            <Seg
              label={w('place')}
              value={o.place}
              options={[
                { value: 'nearest', label: w('nearest') },
                { value: 'pinned', label: w('pinned') },
              ]}
              onchange={(v) => (o.place = v)}
            />
            {#if o.place === 'pinned'}
              <label class="pin">
                <span class="label">{w('pinTo')}</span>
                <select class="field" aria-label={w('pinTo')} value={String(pin)} onchange={(e) => (o.pin = Number(e.currentTarget.value))}>
                  {#each STEPS as s (s)}<option value={String(s)}>{s}</option>{/each}
                </select>
              </label>
            {/if}
            <span class="note">{o.place === 'pinned' ? w('pinnedOn', { step: ownStep }) : w('landsOn', { step: ownStep })}</span>
          </dd>
        </div>
        <div>
          <dt>{w('hue')}</dt>
          <dd><Check checked={o.hueShift} label={w('hueShift')} hint={w('hueHint')} onchange={(v) => (o.hueShift = v)} /></dd>
        </div>
      </dl>
    </div>

    <div class="stack">
      <h2 class="h">{w('preview')}</h2>
      <div class="previews">
        {@render preview('light', at(50).hex, at(950).hex, at(700).hex, at(600), at(100).hex, at(800).hex)}
        {@render preview('dark', at(950).hex, at(50).hex, at(300).hex, at(400), at(900).hex, at(200).hex)}
      </div>
    </div>

    <section class="wide stack" aria-label={w('ramp')}>
      <h2 class="h">{w('ramp')}</h2>
      <ol class="ramp">
        {#each shades as s (s.step)}
          <li class:own={s.own}>
            <span class="sw" style:background={s.hex} style:color={textOn(s)}>{s.step}</span>
            <div class="codes">
              <span class="hex"><code class:hl={s.own}>{s.hex}</code>{#if s.own}<small>{w('own')}</small>{/if}<CopyButton text={s.hex} /></span>
              <code class="ok-l" title={s.mapped ? w('mapped') : undefined}>{oklchText(s.oklch)}{s.mapped ? ' *' : ''}</code>
              {#if widerInP3(s)}<code class="p3">{w('p3')} {oklchText(s.p3Oklch)}</code>{/if}
            </div>
            {@render on('white', w('onWhite'), s.onWhite)}
            {@render on('black', w('onBlack'), s.onBlack)}
          </li>
        {/each}
      </ol>
      <p class="note">{w('rampNote')}.{#if shades.some((s) => s.mapped)}{' '}* {w('mapped')}.{/if}</p>
    </section>

    <section class="wide stack out-s" aria-label={w('out')}>
      <h2 class="h">{w('out')}</h2>
      <Seg
        label={w('out')}
        value={o.format}
        options={[
          { value: 'css', label: w('css') },
          { value: 'tw4', label: w('tw4') },
          { value: 'tw3', label: w('tw3') },
          { value: 'tokens', label: w('tokens') },
        ]}
        onchange={(v) => (o.format = v)}
      />
      <div class="bar">
        <p class="note">{formatNote}</p>
        {#if !unread}<CopyButton variant="button" text={code} />{/if}
      </div>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex: a frame that scrolls is reached by the keyboard -->
      <div class="work out" role="region" aria-label={w('output')} tabindex="0"><pre class="mono-out">{code}</pre></div>
      <SaveButton {outputs} tool={tool.id} />
    </section>
  </div>
</div>

{#snippet on(area: 'white' | 'black', label: string, c: { ratio: number; lc: number })}
  <span class="on {area}">
    <small class="label">{label}</small>
    <b>{ratioText(c.ratio)}</b>
    <span class="lc">{lc(c.lc)}</span>
    {#if passesAA(c.ratio)}<span class="aa" title={w('aaTitle')}><Tick aria-hidden="true" />{w('aa')}</span>{/if}
  </span>
{/snippet}

{#snippet preview(kind: 'light' | 'dark', bg: string, head: string, body: string, button: Shade, badgeBg: string, badgeInk: string)}
  {@const steps = kind === 'light' ? { bg: 50, head: 950, text: 700, link: 600 } : { bg: 950, head: 50, text: 300, link: 400 }}
  <div class="pv" style:background={bg} style:color={body}>
    <small class="pv-k" style:color={head}>{w(kind)}</small>
    <p class="pv-h" style:color={head}>{w('heading', { step: steps.bg })} <span class="badge" style:background={badgeBg} style:color={badgeInk}>{w('badge')}</span></p>
    <p class="pv-b">{w('body', { text: steps.text, bg: steps.bg })} <u style:color={at(steps.link as Step).hex}>{w('link', { link: steps.link })}</u>.</p>
    <span class="pv-btn" style:background={button.hex} style:color={textOn(button)}>{w('button')}</span>
  </div>
{/snippet}

<style>
  .scl {
    display: grid;
    gap: 18px;
    min-width: 0;
  }

  /* One column that never grows past the page (a long name in Save's label would widen it). */
  .stack {
    grid-template-columns: minmax(0, 1fr);
  }

  .in {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
  }

  .in .field {
    flex: 1;
    min-width: 0;
  }

  .code {
    font-family: var(--mono);
  }

  .in :global(.colour-in) {
    flex: none;
  }

  .pin {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .pin .field {
    width: auto;
    min-width: 96px;
    font-family: var(--mono);
  }

  .previews {
    display: grid;
    gap: 12px;
  }

  .pv {
    border: 1.5px solid var(--ink);
    padding: 14px 16px 16px;
    display: grid;
    gap: 8px;
    justify-items: start;
    min-width: 0;
  }

  .pv-k {
    font-family: var(--mono);
    font-size: 10px;
    text-transform: uppercase;
  }

  .pv-h {
    font-size: 19px;
    font-weight: 800;
    line-height: 1.2;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .pv-b {
    font-size: 15px;
    line-height: 1.45;
  }

  .badge {
    font-family: var(--mono);
    font-size: 10px;
    font-weight: 600;
    text-transform: uppercase;
    padding: 3px 7px 2px;
    border-radius: 2px;
  }

  .pv-btn {
    display: inline-flex;
    align-items: center;
    min-height: 40px;
    padding: 6px 16px;
    font-size: 15px;
    font-weight: 700;
    border-radius: 2px;
  }

  /* The ramp: a row per step; on a phone the contrasts go under the codes. */
  .ramp {
    container-type: inline-size;
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1.5px solid var(--ink);
  }

  .ramp li {
    display: grid;
    grid-template-columns: 52px minmax(0, 1fr) minmax(0, 1fr);
    grid-template-areas: 'sw codes codes' 'sw white black';
    gap: 4px 10px;
    align-items: start;
    padding: 7px 0;
    border-bottom: 1px solid var(--rule);
  }

  @container (min-width: 820px) {
    .ramp li {
      grid-template-columns: 76px minmax(0, 1.6fr) minmax(0, 1fr) minmax(0, 1fr);
      grid-template-areas: 'sw codes white black';
      align-items: center;
    }
  }

  .sw {
    grid-area: sw;
    align-self: stretch;
    min-height: 46px;
    display: flex;
    align-items: flex-end;
    padding: 4px 6px;
    font-family: var(--mono);
    font-size: 11px;
    font-weight: 600;
    border: 1px solid var(--rule);
  }

  .own .sw {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }

  .codes {
    grid-area: codes;
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  .hex {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .hex code {
    font-family: var(--mono);
    font-size: 15px;
    font-weight: 600;
  }

  .hex code.hl {
    padding: 0 4px;
  }

  .hex small {
    font-size: 12px;
    color: var(--ink-2);
  }

  .ok-l,
  .p3 {
    font-family: var(--mono);
    font-size: 11px;
    color: var(--ink-2);
    overflow-wrap: anywhere;
  }

  .on {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 2px 8px;
    min-width: 0;
  }

  .on.white {
    grid-area: white;
  }

  .on.black {
    grid-area: black;
  }

  .on b {
    font-family: var(--mono);
    font-size: 14px;
  }

  .lc {
    font-family: var(--mono);
    font-size: 11px;
    color: var(--ink-2);
  }

  .aa {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    font-size: 12px;
    font-weight: 700;
    color: var(--ok);
  }

  .aa :global(svg) {
    width: 13px;
    height: 13px;
    stroke-width: 2.8;
  }

  .label {
    flex-basis: 100%;
  }

  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }

  .bar .note {
    flex: 1 1 260px;
    min-width: 0;
  }

  .out {
    max-height: 420px;
    overflow: auto;
    padding: 10px 12px;
  }

  .out pre {
    margin: 0;
  }

  @media (min-width: 760px) {
    .previews {
      grid-template-columns: 1fr;
    }
  }
</style>
