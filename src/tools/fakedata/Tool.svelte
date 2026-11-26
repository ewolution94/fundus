<!--
  F-918 Test data: 1 to 10,000 made-up people for Germany, the UK or the US: names, an e-mail at a
  reserved domain, a phone number set aside for fiction, an address in a real city, a birthday in an
  age range, a username, a UUID, a made-up company and an IBAN that passes its check but reaches no
  account. Fields by switches, a seed for the same rows again, out as CSV (the shared separator),
  JSON or SQL INSERTs, the first 20 rows shown. The choices are kept, never the rows (fakedata.ts).
-->
<script lang="ts">
  import { RefreshCw } from '@lucide/svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import Check from '../../components/kit/Check.svelte';
  import NumIn from '../../components/kit/NumIn.svelte';
  import CopyButton from '../../components/kit/CopyButton.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import { words, locale } from '../../lib/i18n.svelte.ts';
  import { shared, setShared } from '../../lib/settings.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { parseNumber, formatNumber } from '../../lib/numbers.ts';
  import { formatBytes } from '../../lib/files.ts';
  import type { Item } from '../../lib/inbox.svelte.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import { FIELDS, MAX_ROWS, people, seeded, freshSeed, toCsv, toJson, toSql, tableName, clampCount, type Field, type Country } from './fakedata.ts';

  let { tool }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      count: 'How many',
      clamped: 'From 1 to 10,000: making {n}.',
      country: 'Country',
      de: 'Germany',
      uk: 'UK',
      us: 'US',
      ages: 'Ages',
      from: 'From age',
      to: 'To age',
      years: 'years',
      seed: 'Seed',
      seedPh: 'Blank: new people each time',
      seedSame: 'The same seed gives the same people.',
      seedFresh: 'New people each time, from this browser’s random numbers.',
      fields: 'Fields',
      out: 'Format',
      table: 'Table',
      separator: 'Separator',
      sep_semicolon: 'Semicolon',
      sep_comma: 'Comma',
      forCsv: 'for every tool that writes a CSV',
      nowSemicolon: 'Every tool that writes a CSV now uses semicolons',
      nowComma: 'Every tool that writes a CSV now uses commas',
      fresh: 'New people',
      copy: 'Copy all',
      preview: 'First {n} of {total}',
      previewLabel: 'The first rows',
      size: '{rows} rows · {size}',
      none: 'Switch on at least one field.',
      safe: 'Nobody is reached',
      mailNote: 'E-mail only at example.com, .org and .net, kept free for examples (RFC 2606): nothing is delivered.',
      phone_de: 'Germany sets no numbers aside for films, so these are Berlin numbers (030) whose own part starts with 0, which is never given out: it’s the trunk prefix.',
      phone_uk: 'Ofcom’s numbers for drama: 07700 900000 to 900999 and 020 7946 0000 to 0999.',
      phone_us: '555-0100 to 555-0199, set aside for fiction.',
      ibanNote: 'IBANs pass the check digits (mod 97), but their bank code starts with 0, which no German bank has: they reach no account. German IBANs for every country.',
      addressNote: 'Real cities with a real postcode{uk}; streets and house numbers are drawn at random, so one may exist.',
      ukPart: ' district (the rest made up)',
      birthdayNote: 'Birthdays count back from today.',
      f_id: 'Number',
      f_first_name: 'First name',
      f_last_name: 'Last name',
      f_email: 'E-mail',
      f_phone: 'Phone',
      f_street: 'Street',
      f_house_number: 'House number',
      f_postcode: 'Postcode',
      f_city: 'City',
      f_birthday: 'Birthday',
      f_username: 'Username',
      f_uuid: 'UUID',
      f_company: 'Company',
      f_iban: 'IBAN',
    },
    de: {
      count: 'Wie viele',
      clamped: 'Von 1 bis 10.000: es werden {n}.',
      country: 'Land',
      de: 'Deutschland',
      uk: 'UK',
      us: 'USA',
      ages: 'Alter',
      from: 'Ab Alter',
      to: 'Bis Alter',
      years: 'Jahre',
      seed: 'Seed',
      seedPh: 'Leer: jedes Mal neue Personen',
      seedSame: 'Derselbe Seed gibt dieselben Personen.',
      seedFresh: 'Jedes Mal neue Personen, aus den Zufallszahlen dieses Browsers.',
      fields: 'Felder',
      out: 'Format',
      table: 'Tabelle',
      separator: 'Trennzeichen',
      sep_semicolon: 'Semikolon',
      sep_comma: 'Komma',
      forCsv: 'für jedes Werkzeug, das CSV schreibt',
      nowSemicolon: 'Jedes Werkzeug, das CSV schreibt, nimmt jetzt Semikolons',
      nowComma: 'Jedes Werkzeug, das CSV schreibt, nimmt jetzt Kommas',
      fresh: 'Neue Personen',
      copy: 'Alles kopieren',
      preview: 'Die ersten {n} von {total}',
      previewLabel: 'Die ersten Zeilen',
      size: '{rows} Zeilen · {size}',
      none: 'Schalte mindestens ein Feld ein.',
      safe: 'Niemand wird erreicht',
      mailNote: 'E-Mail nur unter example.com, .org und .net, frei gehalten für Beispiele (RFC 2606): nichts wird zugestellt.',
      phone_de: 'Deutschland hält keine Nummern für Filme frei, also sind es Berliner Nummern (030), deren eigener Teil mit 0 beginnt, was nie vergeben wird: das ist die Verkehrsausscheidungsziffer.',
      phone_uk: 'Die Nummern der Ofcom für Film und Fernsehen: 07700 900000 bis 900999 und 020 7946 0000 bis 0999.',
      phone_us: '555-0100 bis 555-0199, frei gehalten für Fiktion.',
      ibanNote: 'Die IBANs bestehen die Prüfziffern (mod 97), aber ihre Bankleitzahl beginnt mit 0, was keine deutsche Bank hat: sie erreichen kein Konto. Deutsche IBANs für jedes Land.',
      addressNote: 'Echte Orte mit einer echten Postleitzahl{uk}; Straßen und Hausnummern sind zufällig, es kann sie also geben.',
      ukPart: ' (Bezirk, der Rest erfunden)',
      birthdayNote: 'Geburtstage zählen von heute zurück.',
      f_id: 'Nummer',
      f_first_name: 'Vorname',
      f_last_name: 'Nachname',
      f_email: 'E-Mail',
      f_phone: 'Telefon',
      f_street: 'Straße',
      f_house_number: 'Hausnummer',
      f_postcode: 'PLZ',
      f_city: 'Ort',
      f_birthday: 'Geburtstag',
      f_username: 'Benutzername',
      f_uuid: 'UUID',
      f_company: 'Firma',
      f_iban: 'IBAN',
    },
  });

  // The choices are kept; the people are not, and neither is a seed.
  const o = remember('fakedata', {
    count: 100,
    country: (locale() === 'de' ? 'de' : 'uk') as Country,
    minAge: 18,
    maxAge: 80,
    fields: [...FIELDS] as string[],
    format: 'csv' as 'csv' | 'json' | 'sql',
    table: 'people',
  });

  let countText = $state(String(o.count));
  let minText = $state(String(o.minAge));
  let maxText = $state(String(o.maxAge));
  let seedText = $state('');
  let ownSeed = $state(freshSeed());
  const today = new Date();

  const counted = $derived(clampCount(parseNumber(countText)));
  function setCount(text: string) {
    countText = text;
    const c = clampCount(parseNumber(text));
    if (text.trim()) o.count = c.n;
  }
  const age = (text: string, fallback: number) => {
    const n = Math.round(parseNumber(text));
    return Number.isFinite(n) ? Math.min(120, Math.max(0, n)) : fallback;
  };
  function setAge(which: 'minAge' | 'maxAge', text: string) {
    if (which === 'minAge') minText = text;
    else maxText = text;
    if (text.trim() && Number.isFinite(parseNumber(text))) o[which] = age(text, o[which]);
  }

  const fields = $derived(FIELDS.filter((f) => o.fields.includes(f)));
  function toggle(f: Field, on: boolean) {
    o.fields = FIELDS.filter((x) => (x === f ? on : o.fields.includes(x)));
  }

  const seed = $derived(seedText.trim() || ownSeed);
  const rows = $derived(people(counted.n, { country: o.country, minAge: age(minText, o.minAge), maxAge: age(maxText, o.maxAge), today }, seeded(seed)));
  const sep = $derived(shared.csv === 'semicolon' ? ';' : ',');
  const table = $derived(tableName(o.table));
  const text = $derived(!fields.length ? '' : o.format === 'json' ? toJson(rows, fields) : o.format === 'sql' ? toSql(rows, fields, table) : toCsv(rows, fields, sep));
  const fileName = $derived(`${table}.${o.format}`);
  const outputs = $derived(text ? [{ blob: new Blob([text], { type: o.format === 'json' ? 'application/json' : o.format === 'sql' ? 'application/sql' : 'text/csv;charset=utf-8' }), name: fileName }] : null);
  const shown = $derived(rows.slice(0, 20));
  const bytes = $derived(new TextEncoder().encode(text).length);
  const num = (n: number) => formatNumber(n, shared.decimal, { max: 0 });

  const on = (f: Field) => fields.includes(f);
</script>

<div class="fd">
  <div class="cols">
    <div class="stack">
      <dl class="spec">
        <div>
          <dt>{w('count')}</dt>
          <dd>
            <NumIn label={w('count')} value={countText} width="160px" inputmode="numeric" oninput={setCount} />
            {#if counted.clamped && countText.trim()}<span class="note">{w('clamped', { n: num(counted.n) })}</span>{/if}
          </dd>
        </div>
        <div>
          <dt>{w('country')}</dt>
          <dd>
            <Seg
              label={w('country')}
              value={o.country}
              options={[
                { value: 'de', label: w('de') },
                { value: 'uk', label: w('uk') },
                { value: 'us', label: w('us') },
              ]}
              onchange={(v) => (o.country = v)}
            />
          </dd>
        </div>
        <div>
          <dt>{w('ages')}</dt>
          <dd>
            <div class="ages">
              <NumIn label={w('from')} value={minText} size="mid" width="90px" inputmode="numeric" oninput={(t) => setAge('minAge', t)} />
              <span aria-hidden="true">–</span>
              <NumIn label={w('to')} value={maxText} size="mid" width="90px" inputmode="numeric" unit={w('years')} oninput={(t) => setAge('maxAge', t)} />
            </div>
          </dd>
        </div>
        <div>
          <dt>{w('seed')}</dt>
          <dd>
            <input class="field code" type="text" aria-label={w('seed')} autocomplete="off" autocapitalize="off" spellcheck="false" placeholder={w('seedPh')} bind:value={seedText} />
            <span class="note">{seedText.trim() ? w('seedSame') : w('seedFresh')}</span>
          </dd>
        </div>
        <div>
          <dt>{w('fields')}</dt>
          <dd>
            <div class="fields">
              {#each FIELDS as f (f)}
                <Check checked={on(f)} label={w(`f_${f}`)} onchange={(v) => toggle(f, v)} />
              {/each}
            </div>
          </dd>
        </div>
      </dl>
    </div>

    <div class="stack">
      <dl class="spec">
        <div>
          <dt>{w('out')}</dt>
          <dd>
            <Seg
              large
              label={w('out')}
              value={o.format}
              options={[
                { value: 'csv', label: 'CSV' },
                { value: 'json', label: 'JSON' },
                { value: 'sql', label: 'SQL' },
              ]}
              onchange={(v) => (o.format = v)}
            />
          </dd>
        </div>
        {#if o.format === 'csv'}
          <div>
            <dt>{w('separator')}</dt>
            <dd>
              <Seg
                label={w('separator')}
                value={shared.csv}
                options={[
                  { value: 'semicolon', label: `${w('sep_semicolon')} ;` },
                  { value: 'comma', label: `${w('sep_comma')} ,` },
                ]}
                onchange={(v) => setShared('csv', v, v === 'semicolon' ? w('nowSemicolon') : w('nowComma'))}
              />
              <span class="note">{w('forCsv')}</span>
            </dd>
          </div>
        {:else if o.format === 'sql'}
          <div>
            <dt>{w('table')}</dt>
            <dd>
              <input class="field code" type="text" aria-label={w('table')} autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="people" value={o.table} oninput={(e) => (o.table = e.currentTarget.value)} />
              {#if table !== o.table}<span class="note">INSERT INTO {table} …</span>{/if}
            </dd>
          </div>
        {/if}
      </dl>

      {#if fields.length}
        <div class="bar">
          <p class="note" aria-live="polite">{w('size', { rows: num(rows.length), size: formatBytes(bytes, shared.decimal) })}</p>
          <div class="btns">
            <button type="button" class="btn" onclick={() => (ownSeed = freshSeed())} disabled={!!seedText.trim()}><RefreshCw aria-hidden="true" />{w('fresh')}</button>
            <CopyButton variant="button" label={w('copy')} text={text} />
          </div>
        </div>
        <SaveButton {outputs} tool={tool.id} />
      {:else}
        <p class="note bad" role="alert">{w('none')}</p>
      {/if}

      <section class="safe" aria-label={w('safe')}>
        <h2 class="h">{w('safe')}</h2>
        <ul>
          {#if on('email')}<li>{w('mailNote')}</li>{/if}
          {#if on('phone')}<li>{w(`phone_${o.country}`)}</li>{/if}
          {#if on('iban')}<li>{w('ibanNote')}</li>{/if}
          {#if on('postcode') || on('city') || on('street')}<li>{w('addressNote', { uk: o.country === 'uk' ? w('ukPart') : '' })}</li>{/if}
          {#if on('birthday')}<li>{w('birthdayNote')}</li>{/if}
        </ul>
      </section>
    </div>

    {#if fields.length}
      <section class="wide stack" aria-label={w('previewLabel')}>
        <h2 class="h">{w('preview', { n: shown.length, total: num(rows.length) })}</h2>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex: a frame that scrolls is reached by the keyboard -->
        <div class="work scroller" role="region" aria-label={w('previewLabel')} tabindex="0">
          <table class="rows">
            <thead>
              <tr>{#each fields as f (f)}<th scope="col" class:num={f === 'id'}>{f}</th>{/each}</tr>
            </thead>
            <tbody>
              {#each shown as r (r.id)}
                <tr>{#each fields as f (f)}<td class:num={f === 'id'} class:mono={f === 'uuid' || f === 'iban' || f === 'phone' || f === 'birthday'}>{r[f]}</td>{/each}</tr>
              {/each}
            </tbody>
          </table>
        </div>
      </section>
    {/if}
  </div>
</div>

<style>
  .fd {
    display: grid;
    gap: 18px;
    min-width: 0;
  }

  .stack {
    grid-template-columns: minmax(0, 1fr);
  }

  .code {
    font-family: var(--mono);
  }

  .ages {
    display: flex;
    align-items: baseline;
    gap: 10px;
  }

  .fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px 14px;
    width: 100%;
  }

  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }

  .btns {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .btns .btn {
    min-height: 40px;
  }

  .safe ul {
    margin: 8px 0 0;
    padding: 0;
    list-style: none;
    display: grid;
    gap: 8px;
  }

  .safe li {
    font-size: 13px;
    line-height: 1.45;
    color: var(--ink-2);
    padding-left: 14px;
    position: relative;
  }

  .safe li::before {
    content: '';
    position: absolute;
    left: 0;
    top: 0.6em;
    width: 6px;
    height: 1.5px;
    background: var(--ink-2);
  }

  .scroller {
    overflow: auto;
    max-height: min(70vh, 560px);
    overscroll-behavior-x: contain;
  }

  .rows {
    border-collapse: separate;
    border-spacing: 0;
    min-width: 100%;
    font-size: 13px;
    line-height: 1.35;
  }

  th,
  td {
    padding: 7px 10px;
    border-bottom: 1px solid var(--rule);
    text-align: left;
    white-space: nowrap;
  }

  td + td,
  th + th {
    border-left: 1px solid var(--rule);
  }

  thead th {
    position: sticky;
    top: 0;
    background: var(--card);
    border-bottom: 1.5px solid var(--ink);
    font-family: var(--mono);
    font-size: 10px;
    font-weight: 400;
    text-transform: uppercase;
    color: var(--ink-2);
  }

  .num {
    text-align: right;
    font-family: var(--mono);
    font-size: 11px;
    color: var(--ink-2);
  }

  .mono {
    font-family: var(--mono);
    font-size: 11px;
  }
</style>
