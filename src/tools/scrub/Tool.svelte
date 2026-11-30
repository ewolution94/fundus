<!--
  F-510 Clean before a chatbot: a text in, what gives someone away found (scrub.ts), each kind a
  switch and each finding one to keep; the clean text with its placeholders marked and Copy; then
  the chatbot's answer in, with the real values put back. The switches are kept; the text, the
  words to hide and which placeholder is what live in this tab's memory only.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import Check from '../../components/kit/Check.svelte';
  import CopyButton from '../../components/kit/CopyButton.svelte';
  import TextIn from '../../components/kit/TextIn.svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { texts, files, type Item } from '../../lib/inbox.svelte.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import { scrub, putBack, parseAlso, DEFAULT_SWITCHES, type Kind, type Switch, type Entity } from './scrub.ts';

  let { items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      text: 'Text',
      placeholder: 'Paste what you want to ask a chatbot about, or drop a .txt here',
      also: 'Also hide',
      alsoPlaceholder: 'Müller, Projekt Falke',
      alsoNote: 'Names or words the list misses, with commas between them. Only in this tab, never stored.',
      people: 'People',
      person: 'Names',
      personHint: 'Common first names, the surname after them, and titles: Frau Dr. Weber',
      contact: 'Contact',
      email: 'E-mail addresses',
      phone: 'Phone numbers',
      phoneHint: 'German and international',
      address: 'Postal addresses',
      addressHint: 'Street and number, postcode and town',
      money: 'Money',
      iban: 'IBANs',
      ibanHint: 'Only with a valid check digit',
      card: 'Card numbers',
      cardHint: 'Only ones that pass the Luhn check',
      taxid: 'Tax ID',
      taxidHint: 'The German Steuer-ID, its check digit checked',
      other: 'Other',
      ip: 'IP addresses',
      url: 'Links',
      urlHint: 'Off: a link is often what you ask about',
      date: 'Dates',
      dateHint: 'Off: often the point of the question; on for birthdays',
      found: 'Found',
      empty: 'Paste a text: what gives someone away shows here.',
      nothing: 'Nothing found to hide.',
      'hidden.one': '{n} thing hidden',
      'hidden.other': '{n} things hidden',
      'kept.one': '{n} kept as it is',
      'kept.other': '{n} kept as they are',
      list: 'What’s hidden',
      listNote: 'Switch one off to keep it',
      'times.one': 'once',
      'times.other': '{n} times',
      alsoAs: 'also as {forms}',
      clean: 'Clean text',
      copy: 'Copy the clean text',
      english: 'The placeholders are English in both languages, so every chatbot reads them alike.',
      memory: 'Which placeholder stands for what lives only in this tab: close it, and it’s gone.',
      back: 'Put back',
      backLabel: 'The chatbot’s answer',
      backPlaceholder: 'Paste the answer here: [PERSON 1] becomes the name again',
      'backN.one': '{n} placeholder put back',
      'backN.other': '{n} placeholders put back',
      backNone: 'No placeholder of yours in it.',
      unknown: 'Not yours, left as they are: {list}',
      copyBack: 'Copy the answer',
      backFirst: 'Clean a text first: putting back needs its placeholders.',
    },
    de: {
      text: 'Text',
      placeholder: 'Den Text einfügen, zu dem du einen Chatbot fragen willst, oder eine .txt hier ablegen',
      also: 'Auch verbergen',
      alsoPlaceholder: 'Müller, Projekt Falke',
      alsoNote: 'Namen oder Wörter, die die Liste nicht kennt, mit Kommas dazwischen. Nur in diesem Tab, nie gespeichert.',
      people: 'Personen',
      person: 'Namen',
      personHint: 'Häufige Vornamen, der Nachname danach, und Anreden: Frau Dr. Weber',
      contact: 'Kontakt',
      email: 'E-Mail-Adressen',
      phone: 'Telefonnummern',
      phoneHint: 'Deutsche und internationale',
      address: 'Postanschriften',
      addressHint: 'Straße und Hausnummer, PLZ und Ort',
      money: 'Geld',
      iban: 'IBANs',
      ibanHint: 'Nur mit gültiger Prüfziffer',
      card: 'Kartennummern',
      cardHint: 'Nur solche, die die Luhn-Prüfung bestehen',
      taxid: 'Steuer-ID',
      taxidHint: 'Die Steuer-Identifikationsnummer, Prüfziffer geprüft',
      other: 'Sonstiges',
      ip: 'IP-Adressen',
      url: 'Links',
      urlHint: 'Aus: oft fragst du gerade nach dem Link',
      date: 'Datumsangaben',
      dateHint: 'Aus: oft geht es genau darum; an für Geburtstage',
      found: 'Gefunden',
      empty: 'Füg einen Text ein: was jemanden verrät, steht hier.',
      nothing: 'Nichts gefunden, das zu verbergen wäre.',
      'hidden.one': '{n} Angabe verborgen',
      'hidden.other': '{n} Angaben verborgen',
      'kept.one': '{n} bleibt sichtbar',
      'kept.other': '{n} bleiben sichtbar',
      list: 'Was verborgen ist',
      listNote: 'Schalte eins aus, um es zu behalten',
      'times.one': 'einmal',
      'times.other': '{n}-mal',
      alsoAs: 'auch als {forms}',
      clean: 'Bereinigter Text',
      copy: 'Bereinigten Text kopieren',
      english: 'Die Platzhalter sind in beiden Sprachen englisch, damit jeder Chatbot sie gleich liest.',
      memory: 'Welcher Platzhalter wofür steht, liegt nur in diesem Tab: schließt du ihn, ist es weg.',
      back: 'Wieder einsetzen',
      backLabel: 'Die Antwort des Chatbots',
      backPlaceholder: 'Die Antwort hier einfügen: aus [PERSON 1] wird wieder der Name',
      'backN.one': '{n} Platzhalter eingesetzt',
      'backN.other': '{n} Platzhalter eingesetzt',
      backNone: 'Kein Platzhalter von dir darin.',
      unknown: 'Nicht von dir, bleiben stehen: {list}',
      copyBack: 'Antwort kopieren',
      backFirst: 'Bereinige zuerst einen Text: zum Einsetzen braucht es seine Platzhalter.',
    },
  });

  // The switches are kept between visits; the text, the words and the mapping never are.
  const o = remember('scrub', { ...DEFAULT_SWITCHES });

  let text = $state('');
  let also = $state('');
  let answer = $state('');
  /** Entities switched back on, by key: shown as they are. */
  let keep = $state<string[]>([]);

  // A whole book waits for a pause in typing; everyday texts follow every key.
  let settled = $state('');
  $effect(() => {
    const t = text;
    if (t.length < 100_000) {
      settled = t;
      return;
    }
    const timer = setTimeout(() => (settled = t), 250);
    return () => clearTimeout(timer);
  });

  const switches = $derived({ person: o.person, email: o.email, phone: o.phone, address: o.address, iban: o.iban, card: o.card, taxid: o.taxid, ip: o.ip, url: o.url, date: o.date });
  const r = $derived(scrub(settled, switches, parseAlso(also), new Set(keep)));
  const shown = $derived(r.entities.length - r.entities.filter((e) => keep.includes(e.key)).length);
  const back = $derived(answer.trim() ? putBack(answer, r.map) : null);

  /** The list's order: by kind, then by number. */
  const ORDER: Kind[] = ['person', 'email', 'phone', 'address', 'iban', 'card', 'taxid', 'ip', 'url', 'date', 'term'];
  const listed = $derived([...r.entities].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.n - b.n));

  function toggle(e: Entity, hidden: boolean) {
    keep = hidden ? keep.filter((k) => k !== e.key) : [...keep, e.key];
  }

  const GROUPS: { label: string; kinds: Switch[] }[] = [
    { label: 'people', kinds: ['person'] },
    { label: 'contact', kinds: ['email', 'phone', 'address'] },
    { label: 'money', kinds: ['iban', 'card', 'taxid'] },
    { label: 'other', kinds: ['ip', 'url', 'date'] },
  ];
  const hint = (k: Switch) => (['person', 'phone', 'address', 'iban', 'card', 'taxid', 'url', 'date'].includes(k) ? w(`${k}Hint` as 'personHint') : undefined);

  function detail(e: Entity): string {
    const rest = e.forms.filter((f) => f !== e.value);
    const times = w('times', { n: e.count });
    return rest.length ? `${e.placeholder} · ${times} · ${w('alsoAs', { forms: rest.join(', ') })}` : `${e.placeholder} · ${times}`;
  }

  // What came in from the home: a pasted text, or a .txt or .md dropped there (the box opens it as if
  // dropped on it). Last, as the learnings ask: everything above is set up by now.
  const given = untrack(() => texts(items));
  if (given.length) text = given.join('\n\n');
  const handed = given.length ? undefined : untrack(() => files(items))[0];
</script>

<div class="cols scrub">
  <div class="stack a-text">
    <TextIn id="scrub-text" label={w('text')} value={text} rows={12} placeholder={w('placeholder')} file={handed} oninput={(v) => (text = v)} />
    <div class="also">
      <label class="h" for="scrub-also">{w('also')}</label>
      <input
        id="scrub-also"
        class="field"
        type="text"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        enterkeyhint="done"
        placeholder={w('alsoPlaceholder')}
        value={also}
        oninput={(e) => (also = e.currentTarget.value)}
      />
      <p class="note">{w('alsoNote')}</p>
    </div>
  </div>

  <dl class="spec a-spec">
    {#each GROUPS as g (g.label)}
      <div>
        <dt>{w(g.label as 'people')}</dt>
        <dd>
          {#each g.kinds as k (k)}
            <Check checked={o[k]} label={w(k)} hint={hint(k)} onchange={(v) => (o[k] = v)} />
          {/each}
        </dd>
      </div>
    {/each}
    <div>
      <dt>{w('found')}</dt>
      <dd aria-live="polite">
        {#if !settled.trim()}
          <span class="note">{w('empty')}</span>
        {:else if !r.entities.length}
          <span class="note">{w('nothing')}</span>
        {:else}
          <b class="sum">{w('hidden', { n: shown })}</b>
          {#if keep.length && r.entities.length > shown}<span class="note">{w('kept', { n: r.entities.length - shown })}</span>{/if}
        {/if}
      </dd>
    </div>
  </dl>

  {#if settled.trim()}
    <section class="stack a-clean" aria-label={w('clean')}>
      <h2 class="h">{w('clean')}</h2>
      <pre class="work mono-out out" data-out="clean">{#each r.pieces as p, i (i)}{#if p.key}<span class="ph">{p.text}</span>{:else}{p.text}{/if}{/each}</pre>
      <div class="acts">
        <CopyButton text={r.text} variant="button" label={w('copy')} />
      </div>
      <p class="note">{w('english')}</p>
      <p class="note">{w('memory')}</p>
    </section>
  {/if}

  {#if r.entities.length}
    <section class="stack a-list" aria-label={w('list')}>
      <h2 class="h list-head">{w('list')} <em>{w('listNote')}</em></h2>
      <ul class="found">
        {#each listed as e (e.key)}
          <li><Check checked={!keep.includes(e.key)} label={e.value} hint={detail(e)} onchange={(v) => toggle(e, v)} /></li>
        {/each}
      </ul>
    </section>
  {/if}

  <section class="stack a-back" aria-label={w('back')}>
    <h2 class="h">{w('back')}</h2>
    <textarea
      id="scrub-answer"
      class="field"
      rows="6"
      spellcheck="false"
      aria-label={w('backLabel')}
      placeholder={w('backPlaceholder')}
      value={answer}
      oninput={(e) => (answer = e.currentTarget.value)}
    ></textarea>
    {#if back}
      {#if !r.map.size}
        <p class="note">{w('backFirst')}</p>
      {:else}
        <p class="note" aria-live="polite">{back.count ? w('backN', { n: back.count }) : w('backNone')}</p>
        {#if back.unknown.length}<p class="note bad">{w('unknown', { list: back.unknown.join(', ') })}</p>{/if}
        {#if back.count}
          <pre class="work mono-out out" data-out="back">{#each back.pieces as p, i (i)}{#if p.back}<span class="ph">{p.text}</span>{:else}{p.text}{/if}{/each}</pre>
          <div class="acts">
            <CopyButton text={back.text} variant="button" label={w('copyBack')} />
          </div>
        {/if}
      {/if}
    {/if}
  </section>
</div>

<style>
  /* On a laptop: the text and its switches, the clean text beside what's hidden, then Put back.
     On a phone the same in that order, one under the other. */
  @media (min-width: 760px) {
    .scrub > :global(.a-text) {
      grid-area: 1 / 1;
    }

    .scrub > :global(.a-spec) {
      grid-area: 1 / 2;
    }

    .scrub > :global(.a-clean) {
      grid-area: 2 / 1;
    }

    .scrub > :global(.a-list) {
      grid-area: 2 / 2 / span 2;
    }

    .scrub > :global(.a-back) {
      grid-area: 3 / 1;
    }
  }

  .also {
    display: grid;
    gap: 8px;
    min-width: 0;
  }

  .sum {
    font-size: 19px;
    font-weight: 800;
    letter-spacing: -0.02em;
  }

  /* The note goes under the heading, at the right, when both don't fit on one line (German, a phone). */
  .list-head {
    flex-wrap: wrap;
    row-gap: 2px;
  }

  .found {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .found li {
    padding: 8px 0;
    border-bottom: 1px dashed var(--rule);
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .found li:last-child {
    border-bottom: 0;
  }

  .found li :global(.check) {
    width: 100%;
    min-height: 40px;
  }

  .found li :global(small) {
    font-family: var(--mono);
    font-size: 11px;
  }

  .out {
    margin: 0;
    padding: 12px 14px;
    max-height: min(60dvh, 520px);
    overflow: auto;
  }

  /* A placeholder in the clean text, a value back in the answer: under the highlighter. */
  .ph {
    background: var(--mark);
    color: var(--mark-ink);
    padding: 0 2px;
    box-decoration-break: clone;
    -webkit-box-decoration-break: clone;
  }

  /* A placeholder never breaks across lines. */
  .out[data-out='clean'] .ph {
    white-space: nowrap;
  }

  .acts {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  textarea {
    font-family: var(--sans);
    min-height: 140px;
  }
</style>
