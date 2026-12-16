<!--
  "What is Fundus?" (/about): the app explained to someone who has never heard of it and doesn't care
  how it works inside (the user, 2026-12-16; plans/fundus/about.html, the full page). A page to send,
  so it's quiet inside the app: a button at the end of the home and a link in Settings.

  Plain words, no formats, no libraries, no talk of browsers or servers. The examples are things people
  say; their tools' names, addresses and figures come from the catalogue.
-->
<script lang="ts">
  import { ArrowRight, Download, Share } from '@lucide/svelte';
  import { toast } from '../../vendor/ewo/elements/toaster.js';
  import { href, toolById, type Tool } from '../lib/catalog.ts';
  import { pick, t, words } from '../lib/i18n.svelte.ts';
  import { iconFor } from '../lib/icons.ts';
  import { nav } from '../lib/router.svelte.ts';
  import { copyText } from '../lib/save.ts';
  import WayBack from './WayBack.svelte';

  const w = words({
    en: {
      lead: 'A website full of small tools. One makes a photo smaller, one signs a PDF, one cuts a video. You pick a tool, it does its one job, and you save the result.',
      when: 'When would I need it?',
      whenLine: 'Whenever you catch yourself thinking something like this:',
      'case.shrink': 'My photos are too big for the e-mail.',
      'case.sign': 'I have to sign a form, but I have no printer.',
      'case.convert': 'The photo from the iPhone won’t open on my computer.',
      'case.topdf': 'The insurance wants all the receipts in one document.',
      'case.ocr': 'I need the text from a letter without typing it out.',
      'case.trim': 'Only the middle of this video is worth sending.',
      'case.dates': 'How many days are left until the holiday?',
      'case.level': 'Is this shelf straight?',
      how: 'How does it work?',
      howLine: 'Always the same three steps. Say your photo is too big:',
      one: 'Pick the tool',
      oneText: 'The names say what they do. The search finds them too.',
      two: 'Put your photo in',
      twoText: 'Choose it the way you would for an e-mail.',
      well: 'Your photo goes here',
      three: 'Save the result',
      threeText: 'You get a new photo. The old one stays exactly as it was.',
      before: '8 MB',
      after: '1.9 MB',
      save: 'Save',
      where: 'Where do my photos go?',
      whereMany: 'Nowhere. On many websites your photo is sent to a company’s computer, changed there and sent back to you.',
      whereHere: 'Fundus works the other way round: the tool comes to you. Your own phone or computer does the work, so nobody else gets to see what you put in. That makes it a good place for letters, contracts and family pictures.',
      many: 'Many websites',
      manyText: 'Your photo travels to a company.',
      manyAlt: 'A photo leaves the phone, goes to a company’s building and comes back.',
      hereText: 'Your photo stays with you.',
      hereAlt: 'The photo stays on the phone and gets smaller there.',
      good: 'Good to know',
      cost: 'Does it cost anything?',
      costText: 'No. There’s no account and no advertising either.',
      install: 'Do I have to install something?',
      installText: 'No. It opens like any other website, on the phone, the tablet and the computer.',
      break: 'Can I break anything?',
      breakText: 'No. Fundus never changes your original. It makes a new file, and you decide whether to keep it.',
      which: 'What if I don’t know which tool I need?',
      whichText: 'Put your photo or document on the start page. Fundus then shows you the tools that can do something with it.',
      end: 'Have a look around',
      endText: 'You can open every tool and try it. Nothing is saved until you press Save.',
      all: 'See all tools',
      send: 'Send this page to someone',
      copied: 'Link copied',
    },
    de: {
      lead: 'Eine Website voller kleiner Werkzeuge. Eins macht Fotos kleiner, mit einem anderen unterschreibst du ein PDF, ein drittes kürzt Videos. Du suchst dir eins aus, es erledigt seine eine Aufgabe, und du speicherst das Ergebnis.',
      when: 'Wann kann ich das brauchen?',
      whenLine: 'Immer wenn dir so etwas durch den Kopf geht:',
      'case.shrink': 'Meine Fotos sind zu groß für die E-Mail.',
      'case.sign': 'Ich muss ein Formular unterschreiben, habe aber keinen Drucker.',
      'case.convert': 'Das Foto vom iPhone lässt sich auf meinem Computer nicht öffnen.',
      'case.topdf': 'Die Versicherung will alle Belege in einem Dokument.',
      'case.ocr': 'Ich brauche den Text aus einem Brief, ohne ihn abzutippen.',
      'case.trim': 'Von diesem Video will ich nur die Mitte verschicken.',
      'case.dates': 'Wie viele Tage sind es noch bis zum Urlaub?',
      'case.level': 'Hängt das Regal gerade?',
      how: 'Wie funktioniert das?',
      howLine: 'Immer in denselben drei Schritten. Hier mit einem zu großen Foto:',
      one: 'Werkzeug aussuchen',
      oneText: 'Der Name sagt, was es macht. Über die Suche findest du es auch.',
      two: 'Foto auswählen',
      twoText: 'So, wie du es bei einer E-Mail auch machst.',
      well: 'Hier kommt dein Foto hin',
      three: 'Ergebnis speichern',
      threeText: 'Du bekommst ein neues Foto. Das alte bleibt genau so, wie es war.',
      before: '8 MB',
      after: '1,9 MB',
      save: 'Speichern',
      where: 'Wo landen meine Fotos?',
      whereMany: 'Nirgends. Auf vielen Websites wird dein Foto an den Computer einer Firma geschickt, dort verändert und wieder zurückgeschickt.',
      whereHere: 'Bei Fundus ist es umgekehrt: Das Werkzeug kommt zu dir. Die Arbeit macht dein eigenes Handy oder dein Computer, und niemand sonst bekommt zu sehen, was du hineingibst. Deshalb kannst du hier auch Briefe, Verträge und Familienfotos nehmen.',
      many: 'Viele Websites',
      manyText: 'Dein Foto geht an eine Firma.',
      manyAlt: 'Ein Foto verlässt das Handy, geht zum Gebäude einer Firma und kommt zurück.',
      hereText: 'Dein Foto bleibt bei dir.',
      hereAlt: 'Das Foto bleibt auf dem Handy und wird dort kleiner.',
      good: 'Gut zu wissen',
      cost: 'Kostet das etwas?',
      costText: 'Nein. Du brauchst auch kein Konto, und es gibt keine Werbung.',
      install: 'Muss ich etwas installieren?',
      installText: 'Nein. Fundus öffnet sich wie jede andere Website, auf dem Handy, dem Tablet und dem Computer.',
      break: 'Kann ich etwas kaputt machen?',
      breakText: 'Nein. Fundus verändert dein Original nie. Es macht eine neue Datei, und du entscheidest, ob du sie behältst.',
      which: 'Was, wenn ich nicht weiß, welches Werkzeug ich brauche?',
      whichText: 'Gib dein Foto oder Dokument auf der Startseite hinein. Fundus zeigt dir dann die Werkzeuge, die etwas damit anfangen können.',
      end: 'Schau dich um',
      endText: 'Du kannst jedes Werkzeug öffnen und ausprobieren. Gespeichert wird erst, wenn du auf Speichern drückst.',
      all: 'Alle Werkzeuge ansehen',
      send: 'Seite weiterschicken',
      copied: 'Link kopiert',
    },
  });

  const CASES = ['shrink', 'sign', 'convert', 'topdf', 'ocr', 'trim', 'dates', 'level'] as const;
  const QUESTIONS = ['cost', 'install', 'break', 'which'] as const;
  const tool = (id: string) => toolById(id) as Tool;

  $effect(() => {
    document.title = t('about.title');
  });

  /** The share sheet where there is one, else the link on the clipboard. */
  async function send() {
    const url = `${location.origin}/about`;
    if (typeof navigator.share === 'function') {
      try {
        return await navigator.share({ title: t('about.title'), url });
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
      }
    }
    if (await copyText(url)) toast(w('copied'));
    else toast(t('tool.copyFailed'), { tone: 'bad' });
  }
</script>

<!-- A photo with a white border: hills and a sun, 100 × 78, its lines kept at two units on screen. -->
{#snippet photo(x: number, y: number, width: number, turn = 0)}
  <g transform={`translate(${x} ${y}) rotate(${turn} ${width / 2} ${width * 0.39}) scale(${width / 100})`} stroke-width={200 / width}>
    <rect class="paper" width="100" height="78" />
    <path class="line" d="M8 62 34 34l17 18 11-11 30 24M8 8h84v62H8z" />
    <circle class="line" cx="69" cy="23" r="7" />
  </g>
{/snippet}

{#snippet print(width: number)}
  <svg class="print" {width} viewBox="-3 -3 106 84" aria-hidden="true">{@render photo(0, 0, 100)}</svg>
{/snippet}

{#snippet row(id: string)}
  {@const Icon = iconFor(id)}
  <div class="mock-row" data-shelf={tool(id).chip}>
    <span class="figure"><Icon aria-hidden="true" /></span><b>{pick(tool(id).name)}</b><ArrowRight aria-hidden="true" />
  </div>
{/snippet}

<main class="about" data-ready>
  <header>
    <nav class="way" aria-label="Breadcrumbs"><WayBack /></nav>
    <div class="intro">
      <h1>{t('about.title')}</h1>
      <p class="lead">{w('lead')}</p>
    </div>
  </header>

  <section>
    <h2>{w('when')}</h2>
    <p class="soft">{w('whenLine')}</p>
    <ul class="cases">
      {#each CASES as id (id)}
        {@const Icon = iconFor(id)}
        <li>
          <a href={href(tool(id))} data-shelf={tool(id).chip} onclick={nav}>
            <span class="figure"><Icon aria-hidden="true" /></span>
            <b>{w(`case.${id}`)}</b>
            <span class="to">{pick(tool(id).name)}<ArrowRight aria-hidden="true" /></span>
          </a>
        </li>
      {/each}
    </ul>
  </section>

  <section>
    <h2>{w('how')}</h2>
    <p class="soft">{w('howLine')}</p>
    <ol class="steps">
      <li>
        <div class="scene" aria-hidden="true"><div class="mock-rows">{@render row('shrink')}{@render row('topdf')}</div></div>
        <h3>1. {w('one')}</h3>
        <p>{w('oneText')}</p>
      </li>
      <li>
        <div class="scene" aria-hidden="true"><div class="mock-well">{@render print(84)}<span>{w('well')}</span></div></div>
        <h3>2. {w('two')}</h3>
        <p>{w('twoText')}</p>
      </li>
      <li>
        <div class="scene" aria-hidden="true">
          <div class="mock-save">
            <div class="sizes"><span>{@render print(74)}{w('before')}</span><ArrowRight /><span>{@render print(46)}<mark>{w('after')}</mark></span></div>
            <div class="mock-button"><Download />{w('save')}</div>
          </div>
        </div>
        <h3>3. {w('three')}</h3>
        <p>{w('threeText')}</p>
      </li>
    </ol>
  </section>

  <section class="where">
    <div class="told">
      <h2>{w('where')}</h2>
      <p>{w('whereMany')}</p>
      <p>{w('whereHere')}</p>
    </div>
    <div class="pair">
      <figure>
        <svg viewBox="0 0 280 150" role="img" aria-label={w('manyAlt')}>
          <rect class="paper" x="14" y="26" width="62" height="108" rx="11" />
          <path class="line" d="M37 34h16" />
          {@render photo(25, 62, 40)}
          <path class="line" stroke-dasharray="1 7" d="M88 58c28-24 58-24 84-8" />
          <path class="line" d="m163 41 10 9-13 3" />
          <path class="line" stroke-dasharray="1 7" d="M172 110c-28 18-56 18-82 2" />
          <path class="line" d="m99 121-10-10 14-2" />
          {@render photo(115, 12, 32, -8)}
          <path class="paper" d="M184 134V44h76v90z" />
          <path class="line" d="M196 58h14M196 74h14M196 90h14M216 58h14M216 74h14M216 90h14M236 58h14M236 74h14M236 90h14M212 134v-24h20v24M176 134h92" />
        </svg>
        <figcaption><b>{w('many')}</b>{w('manyText')}</figcaption>
      </figure>
      <figure class="here">
        <svg viewBox="0 0 280 150" role="img" aria-label={w('hereAlt')}>
          <rect class="paper" x="62" y="10" width="156" height="130" rx="14" />
          <path class="line" d="M128 21h24" />
          {@render photo(80, 46, 60)}
          <path class="line" d="M150 70h14M159 64l6 6-6 6" />
          {@render photo(174, 55, 30)}
          <path class="line" d="M80 112h120" />
          <path class="line done" d="M80 112h74" />
        </svg>
        <figcaption><b>Fundus</b>{w('hereText')}</figcaption>
      </figure>
    </div>
  </section>

  <section>
    <h2>{w('good')}</h2>
    <div class="questions">
      {#each QUESTIONS as q (q)}
        <div>
          <h3>{w(q)}</h3>
          <p>{w(`${q}Text`)}</p>
        </div>
      {/each}
    </div>
  </section>

  <section class="end">
    <h2>{w('end')}</h2>
    <p>{w('endText')}</p>
    <div class="acts">
      <a class="act first" href="/" onclick={nav}>{w('all')}</a>
      <button type="button" class="act" onclick={send}><Share aria-hidden="true" />{w('send')}</button>
    </div>
  </section>
</main>

<style>
  /* Bigger type and more air than the tools have: this page is for reading, some of it by people who
     hold the phone at arm's length. */
  .about {
    display: grid;
    gap: 64px;
    max-width: calc(1056px + 2 * var(--gutter));
    margin-inline: auto;
    padding: 20px var(--gutter) calc(96px + env(safe-area-inset-bottom, 0px));
    font-size: 18px;
    line-height: 1.5;
  }

  .about > * {
    min-width: 0;
  }

  .about p {
    max-width: 34em;
    text-wrap: pretty;
  }

  .way :global(.back) {
    height: 44px;
    padding: 0 14px 0 11px;
    font-size: 15px;
    font-weight: 650;
  }

  /* No key hint here: this page is for people who'd wonder what it means. Esc still works. */
  .way :global(.back kbd) {
    display: none;
  }

  h1 {
    margin: 26px 0 18px;
    font-size: clamp(38px, 11vw, 72px);
    font-weight: 800;
    letter-spacing: -0.04em;
    line-height: 1;
    text-wrap: balance;
  }

  h2 {
    margin-bottom: 12px;
    font-size: clamp(28px, 7.4vw, 40px);
    font-weight: 800;
    letter-spacing: -0.032em;
    line-height: 1.08;
    text-wrap: balance;
  }

  h3 {
    margin-bottom: 6px;
    font-size: 20px;
    font-weight: 750;
    letter-spacing: -0.01em;
    line-height: 1.25;
  }

  .lead {
    font-size: clamp(20px, 5.4vw, 24px);
    line-height: 1.4;
    letter-spacing: -0.008em;
  }

  .soft {
    color: var(--ink-2);
  }

  ul,
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  /* A tool's figure, as on the home; in its shelf's colour unless Settings turned colours off. */
  .figure {
    display: grid;
    place-items: center;
    width: 52px;
    height: 52px;
    border: 1px solid var(--rule);
    background: var(--card);
  }

  .figure :global(svg) {
    width: 28px;
    height: 28px;
    stroke-width: 1.5;
  }

  :global(html:not([data-palette='mono'])) [data-shelf] .figure {
    border-color: transparent;
    background: var(--shelf-tint);
    color: var(--shelf);
  }

  /* When would I need it? */
  .cases {
    margin-top: 20px;
    border-top: 2px solid var(--ink);
  }

  .cases a {
    display: grid;
    grid-template-columns: 52px minmax(0, 1fr);
    gap: 2px 16px;
    align-items: center;
    height: 100%;
    padding: 16px 0;
    border-bottom: 1px solid var(--rule);
    text-decoration: none;
  }

  .cases .figure {
    grid-row: 1 / 3;
  }

  .cases b {
    align-self: end;
    font-size: 19px;
    font-weight: 650;
    line-height: 1.3;
    letter-spacing: -0.008em;
    text-wrap: pretty;
  }

  .to {
    display: inline-flex;
    align-items: center;
    align-self: start;
    gap: 6px;
    font-size: 16px;
    font-weight: 600;
  }

  .to :global(svg) {
    flex: none;
    width: 16px;
    height: 16px;
    transition: translate 0.16s;
  }

  :global(html:not([data-palette='mono'])) .to {
    color: var(--shelf);
  }

  @media (hover: hover) and (pointer: fine) {
    .cases a:hover b {
      text-decoration: underline;
      text-decoration-thickness: 2px;
      text-underline-offset: 4px;
    }

    .cases a:hover .to :global(svg) {
      translate: 3px 0;
    }
  }

  /* How does it work? Small pictures of the app, drawn with its own parts. */
  .steps {
    display: grid;
    gap: 34px;
    margin-top: 24px;
  }

  .scene {
    display: grid;
    place-items: center;
    height: 184px;
    margin-bottom: 14px;
    padding: 18px;
    overflow: hidden;
    background: var(--sunk);
  }

  .scene > * {
    width: 100%;
    max-width: 290px;
  }

  .mock-rows {
    display: grid;
    gap: 8px;
  }

  .mock-row {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) auto;
    gap: 12px;
    align-items: center;
    padding: 11px;
    background: var(--bg);
    font-size: 16px;
    line-height: 1.3;
  }

  .mock-row + .mock-row {
    opacity: 0.4;
  }

  .mock-row .figure {
    width: 44px;
    height: 44px;
  }

  .mock-row .figure :global(svg) {
    width: 24px;
    height: 24px;
  }

  .mock-row > :global(svg) {
    width: 18px;
    height: 18px;
  }

  .mock-well {
    display: grid;
    grid-template-columns: 84px minmax(0, 1fr);
    gap: 18px;
    align-items: center;
    padding: 24px 16px;
    border: 1.5px dashed var(--ink);
    background: var(--card);
    font-size: 16px;
    font-weight: 650;
    line-height: 1.25;
  }

  .mock-well .print {
    rotate: -5deg;
  }

  .mock-save {
    display: grid;
    gap: 12px;
  }

  .sizes {
    display: flex;
    align-items: end;
    justify-content: space-between;
    font-size: 16px;
    font-weight: 650;
  }

  .sizes > span {
    display: grid;
    justify-items: center;
    gap: 4px;
    min-width: 74px;
  }

  .sizes > :global(svg) {
    align-self: center;
    width: 26px;
    height: 26px;
  }

  mark {
    padding: 0 7px;
    background: var(--mark);
    color: var(--mark-ink);
  }

  .mock-button {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 9px;
    min-height: 48px;
    border-radius: 2px;
    background: var(--ink);
    color: var(--bg);
    font-size: 16px;
    font-weight: 700;
  }

  .mock-button :global(svg) {
    width: 18px;
    height: 18px;
  }

  /* The drawings. */
  .line {
    fill: none;
    stroke: currentColor;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .done {
    stroke-width: 7;
    stroke-linecap: butt;
  }

  .paper {
    fill: var(--card);
    stroke: currentColor;
    stroke-linejoin: round;
  }

  .pair svg {
    display: block;
    width: 100%;
    height: auto;
    stroke-width: 2;
  }

  /* Where do my photos go? */
  .where {
    display: grid;
    gap: 26px;
  }

  .told p + p {
    margin-top: 14px;
  }

  .pair {
    display: grid;
    gap: 14px;
  }

  .pair figure {
    padding: 18px 18px 16px;
    background: var(--sunk);
  }

  .pair .here {
    background: var(--mark);
    color: var(--mark-ink);
  }

  .here .paper {
    fill: #fff;
  }

  figcaption {
    margin-top: 10px;
    font-size: 17px;
    line-height: 1.4;
  }

  figcaption b {
    display: block;
    font-weight: 750;
  }

  .questions {
    display: grid;
    gap: 26px 48px;
    margin-top: 22px;
    padding-top: 22px;
    border-top: 2px solid var(--ink);
  }

  /* The end runs to the screen's edges on a phone. */
  .end {
    margin-inline: calc(var(--gutter) * -1);
    padding: 40px var(--gutter) 44px;
    background: var(--ink);
    color: var(--bg);
  }

  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin-top: 26px;
  }

  .act {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    min-height: 54px;
    padding: 10px 20px;
    border: 2px solid currentColor;
    border-radius: 2px;
    color: var(--bg);
    font-size: 18px;
    font-weight: 700;
    line-height: 1.2;
    text-decoration: none;
  }

  .act.first {
    border-color: var(--mark);
    background: var(--mark);
    color: var(--mark-ink);
  }

  .act:focus-visible {
    outline-color: var(--bg);
  }

  .act :global(svg) {
    flex: none;
    width: 20px;
    height: 20px;
  }

  @media (min-width: 860px) {
    .about {
      gap: 104px;
      padding-top: 30px;
      font-size: 19px;
    }

    .intro {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 48px;
      align-items: end;
      margin-top: 44px;
    }

    h1 {
      margin: 0 0 0 -3px;
    }

    .cases,
    .questions {
      grid-template-columns: 1fr 1fr;
    }

    .cases {
      display: grid;
      column-gap: 48px;
    }

    .steps {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 32px;
    }

    .where {
      grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
      gap: 56px;
      align-items: center;
    }

    .pair {
      grid-template-columns: 1fr 1fr;
    }

    .end {
      margin: 0;
      padding: 48px 52px 52px;
    }
  }
</style>
