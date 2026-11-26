<!--
  F-311 Markdown: one way, Markdown typed or opened beside its preview (side by side on a laptop,
  tabs on a phone), copied formatted for a mail or Word, as HTML, or saved as .md or a standalone
  .html page; the other way, formatted text pasted (or HTML typed) as GitHub-flavoured Markdown.
  The preview fetches nothing: a picture from the web shows as its name. Which way and how to save
  are kept; the text never is.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import CopyButton from '../../components/kit/CopyButton.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import NextTools from '../../components/kit/NextTools.svelte';
  import TextIn from '../../components/kit/TextIn.svelte';
  import { words, locale, t } from '../../lib/i18n.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { texts, files, type Item } from '../../lib/inbox.svelte.ts';
  import { readText } from '../../lib/textfile.ts';
  import { toast } from '../../../vendor/ewo/elements/toaster.js';
  import type { Tool } from '../../lib/catalog.ts';
  import { render, page, titleOf, slug, looksLikeHtml, toMarkdown } from './markdown.ts';
  import { previewHtml, outputHtml, mailHtml, copyFormatted } from './safe.ts';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      mode: 'Which way',
      toFormatted: 'Markdown → formatted',
      toMarkdown: 'Formatted → Markdown',
      views: 'Markdown or preview',
      write: 'Markdown',
      open: 'Open a .md',
      preview: 'Preview',
      placeholder: '# A heading\n\nSome **bold**, some *italic*, a [link](https://example.com).\n\n- [x] a task done\n- [ ] one to do\n\n| Who | Pays |\n| :-- | --: |\n| Anna | 12,50 |',
      empty: 'Type or paste Markdown: it shows here formatted.',
      'pictures.one': '{n} picture from the web as its name',
      'pictures.other': '{n} pictures from the web as their names',
      picture: 'picture',
      picturesNote: 'The preview fetches nothing, so a picture from the web shows as its name. Copied and saved, it stays as written.',
      copy: 'Copy',
      copyFormatted: 'Copy formatted',
      copyHtml: 'Copy HTML',
      copyNote: 'Formatted goes into a mail, Word or Google Docs with its headings, lists and tables; a plain text field gets the Markdown.',
      copiedPlain: 'This browser took only plain text: the Markdown is copied.',
      saveAs: 'Save as',
      asMd: 'Markdown .md',
      asHtml: 'Web page .html',
      htmlNote: 'One file with a few styles of its own, light and dark; it opens in any browser.',
      source: 'Formatted text or HTML',
      sourcePlaceholder: 'Copy from a web page, a mail, Word or Google Docs and paste it here: the formatting comes along. Or type HTML.',
      pasted: 'Pasted formatted text',
      showHtml: 'Show the HTML',
      clear: 'Clear',
      plainPasted: 'That came without formatting: it’s taken as it is. Copy it again from where it’s formatted, or open it the other way if it’s Markdown already.',
      markdown: 'Markdown',
      gfm: 'GitHub’s flavour',
      resultEmpty: 'Paste formatted text on the left: its Markdown shows here.',
      copyMarkdown: 'Copy the Markdown',
      openFormatted: 'Open it formatted',
      tableNote: 'A table keeps one line per row: a cell with several paragraphs becomes one line.',
    },
    de: {
      mode: 'Welche Richtung',
      toFormatted: 'Markdown → formatiert',
      toMarkdown: 'Formatiert → Markdown',
      views: 'Markdown oder Vorschau',
      write: 'Markdown',
      open: '.md öffnen',
      preview: 'Vorschau',
      placeholder: '# Eine Überschrift\n\nEtwas **fett**, etwas *kursiv*, ein [Link](https://example.com).\n\n- [x] eine erledigte Aufgabe\n- [ ] eine offene\n\n| Wer | Zahlt |\n| :-- | --: |\n| Anna | 12,50 |',
      empty: 'Tipp oder füg Markdown ein: hier erscheint es formatiert.',
      'pictures.one': '{n} Bild aus dem Netz als sein Name',
      'pictures.other': '{n} Bilder aus dem Netz als ihre Namen',
      picture: 'Bild',
      picturesNote: 'Die Vorschau lädt nichts, deshalb zeigt sich ein Bild aus dem Netz als sein Name. Kopiert und gespeichert bleibt es, wie es geschrieben ist.',
      copy: 'Kopieren',
      copyFormatted: 'Formatiert kopieren',
      copyHtml: 'HTML kopieren',
      copyNote: 'Formatiert landet es in einer Mail, in Word oder Google Docs mit Überschriften, Listen und Tabellen; ein einfaches Textfeld bekommt das Markdown.',
      copiedPlain: 'Dieser Browser nimmt nur einfachen Text: das Markdown ist kopiert.',
      saveAs: 'Speichern als',
      asMd: 'Markdown .md',
      asHtml: 'Webseite .html',
      htmlNote: 'Eine Datei mit ein paar eigenen Stilen, hell und dunkel; sie öffnet sich in jedem Browser.',
      source: 'Formatierter Text oder HTML',
      sourcePlaceholder: 'Kopier aus einer Webseite, einer Mail, Word oder Google Docs und füg es hier ein: die Formatierung kommt mit. Oder tipp HTML.',
      pasted: 'Eingefügter formatierter Text',
      showHtml: 'HTML zeigen',
      clear: 'Leeren',
      plainPasted: 'Das kam ohne Formatierung: es wird genommen, wie es ist. Kopier es noch einmal dort, wo es formatiert ist, oder öffne es andersherum, wenn es schon Markdown ist.',
      markdown: 'Markdown',
      gfm: 'GitHubs Variante',
      resultEmpty: 'Füg links formatierten Text ein: hier erscheint sein Markdown.',
      copyMarkdown: 'Markdown kopieren',
      openFormatted: 'Formatiert öffnen',
      tableNote: 'Eine Tabelle behält eine Zeile pro Reihe: eine Zelle mit mehreren Absätzen wird eine Zeile.',
    },
  });

  // Which way and how to save are kept; the text never is.
  const o = remember('markdown', { mode: 'md' as 'md' | 'html', save: 'md' as 'md' | 'html' });

  let md = $state('');
  let fileName = $state<string | null>(null);
  /** On a phone, which of the two shows. */
  let tab = $state<'write' | 'preview'>('write');
  let htmlIn = $state('');
  let pasted = $state(false);
  let plainPasted = $state(false);
  let copied = $state(false);
  let copiedTimer: ReturnType<typeof setTimeout>;

  // A long text waits for a pause in typing; everyday ones follow every key.
  let settled = $state('');
  $effect(() => {
    const t = md;
    if (t.length < 60_000) {
      settled = t;
      return;
    }
    const timer = setTimeout(() => (settled = t), 200);
    return () => clearTimeout(timer);
  });

  const raw = $derived(settled.trim() ? render(settled) : '');
  const shown = $derived(raw ? previewHtml(raw, w('picture')) : { html: '', replaced: 0 });
  const title = $derived(titleOf(settled) || 'Markdown');
  const base = $derived(fileName?.replace(/\.(md|markdown|txt|text)$/i, '') || slug(titleOf(settled)) || 'markdown');
  const ending = (s: string) => (s.endsWith('\n') ? s : `${s}\n`);
  // Only once typing has settled: Save never hands out the text as it was a moment ago.
  const outputs = $derived(
    !settled.trim() || settled !== md
      ? null
      : o.save === 'md'
        ? [{ blob: new Blob([ending(settled)], { type: 'text/markdown;charset=utf-8' }), name: `${base}.md` }]
        : [{ blob: new Blob([page(outputHtml(raw), title, locale())], { type: 'text/html;charset=utf-8' }), name: `${base}.html` }],
  );
  const htmlOut = $derived(raw ? outputHtml(raw).trim() : '');

  // The other way.
  const mdOut = $derived(htmlIn.trim() ? toMarkdown(pasted || looksLikeHtml(htmlIn) ? htmlIn : htmlIn.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')) : '');
  // What was pasted, shown as its Markdown will look: the styles a page carried (Google Docs's bold
  // and italic spans) aren't let through the sanitiser, so this is the honest picture.
  const pastedView = $derived(pasted && mdOut ? previewHtml(render(mdOut), w('picture')).html : '');
  const mdOutputs = $derived(mdOut ? [{ blob: new Blob([ending(mdOut)], { type: 'text/markdown;charset=utf-8' }), name: `${slug(titleOf(mdOut)) || 'markdown'}.md` }] : null);
  const nextItems = $derived(mdOut ? [{ text: mdOut }] : null);

  async function copyRich() {
    const how = await copyFormatted(mailHtml(raw), settled);
    if (how === 'failed') toast(t('tool.copyFailed'), { tone: 'bad' });
    else if (how === 'plain') toast(w('copiedPlain'));
    else {
      copied = true;
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => (copied = false), 1400);
    }
  }

  function paste(e: ClipboardEvent) {
    const html = e.clipboardData?.getData('text/html') ?? '';
    if (html.trim()) {
      e.preventDefault();
      htmlIn = html;
      pasted = true;
      plainPasted = false;
      return;
    }
    const plain = e.clipboardData?.getData('text/plain') ?? '';
    // Plain text pasted into an empty box that isn't HTML either: say why nothing changes much.
    plainPasted = !htmlIn.trim() && !!plain.trim() && !looksLikeHtml(plain);
  }

  function clearSource() {
    htmlIn = '';
    pasted = false;
    plainPasted = false;
  }

  function openFormatted() {
    md = mdOut;
    fileName = null;
    tab = 'preview';
    o.mode = 'md';
  }

  // What came in from the home: Markdown or HTML pasted there, or a .md dropped there. Last, as
  // the learnings ask: everything above is set up by now.
  const given = untrack(() => texts(items));
  if (given.length) {
    const text = given.join('\n\n');
    if (looksLikeHtml(text) && !/^\s*#{1,6}\s/m.test(text)) {
      htmlIn = text;
      o.mode = 'html';
    } else {
      md = text;
      o.mode = 'md';
    }
  } else {
    const file = untrack(() => files(items))[0];
    if (file)
      void readText(file).then((read) => {
        if (!('text' in read)) return;
        md = read.text;
        fileName = file.name;
        o.mode = 'md';
      });
  }
</script>

<div class="md">
  <Seg
    large
    label={w('mode')}
    value={o.mode}
    options={[
      { value: 'md', label: w('toFormatted') },
      { value: 'html', label: w('toMarkdown') },
    ]}
    onchange={(v) => (o.mode = v)}
  />

  {#if o.mode === 'md'}
    <div class="tabs" role="tablist" aria-label={w('views')}>
      <button type="button" role="tab" id="markdown-tab-write" aria-controls="markdown-write" aria-selected={tab === 'write'} onclick={() => (tab = 'write')}>{w('write')}</button>
      <button type="button" role="tab" id="markdown-tab-preview" aria-controls="markdown-preview" aria-selected={tab === 'preview'} onclick={() => (tab = 'preview')}>{w('preview')}</button>
    </div>

    <div class="cols even">
      <div class="stack pane" id="markdown-write" class:off={tab !== 'write'}>
        <TextIn
          id="markdown-text"
          label={w('write')}
          value={md}
          rows={18}
          openLabel={w('open')}
          placeholder={w('placeholder')}
          oninput={(v, from) => {
            md = v;
            fileName = v ? (from ?? fileName) : null;
          }}
        />
      </div>

      <section class="stack pane" id="markdown-preview" class:off={tab !== 'preview'} aria-label={w('preview')}>
        <h2 class="h">{w('preview')} {#if shown.replaced}<em>{w('pictures', { n: shown.replaced })}</em>{/if}</h2>
        {#if raw}
          <!-- Sanitised by DOMPurify, outside pictures already without their address (safe.ts). -->
          <article class="work preview" data-out="preview">{@html shown.html}</article>
          {#if shown.replaced}<p class="note">{w('picturesNote')}</p>{/if}
        {:else}
          <p class="work preview none note">{w('empty')}</p>
        {/if}
      </section>

      {#if raw}
        <div class="wide stack">
          <dl class="spec">
            <div>
              <dt>{w('copy')}</dt>
              <dd>
                <div class="acts">
                  <button type="button" class="btn" onclick={copyRich} aria-live="polite">{copied ? t('tool.copied') : w('copyFormatted')}</button>
                  <CopyButton text={htmlOut} variant="button" label={w('copyHtml')} />
                </div>
                <span class="note">{w('copyNote')}</span>
              </dd>
            </div>
            <div>
              <dt>{w('saveAs')}</dt>
              <dd>
                <Seg
                  label={w('saveAs')}
                  value={o.save}
                  options={[
                    { value: 'md', label: w('asMd') },
                    { value: 'html', label: w('asHtml') },
                  ]}
                  onchange={(v) => (o.save = v)}
                />
                {#if o.save === 'html'}<span class="note">{w('htmlNote')}</span>{/if}
              </dd>
            </div>
          </dl>
          <SaveButton {outputs} tool={tool.id} />
          <NextTools items={settled.trim() && settled === md ? [{ text: settled }] : null} from={tool.id} prefer={['count', 'compare']} />
        </div>
      {/if}
    </div>
  {:else}
    <div class="cols even">
      <div class="stack">
        {#if pasted}
          <h2 class="h">
            {w('pasted')}
            <em>
              <button type="button" class="link" onclick={() => (pasted = false)}>{w('showHtml')}</button>
              <button type="button" class="link" onclick={clearSource}>{w('clear')}</button>
            </em>
          </h2>
          <article class="work preview" data-out="pasted">{@html pastedView}</article>
        {:else}
          <div class="h">
            <label for="markdown-html">{w('source')}</label>
            {#if htmlIn}<em><button type="button" class="link" onclick={clearSource}>{w('clear')}</button></em>{/if}
          </div>
          <textarea
            id="markdown-html"
            class="field code"
            rows="16"
            spellcheck="false"
            autocapitalize="off"
            autocomplete="off"
            placeholder={w('sourcePlaceholder')}
            value={htmlIn}
            onpaste={paste}
            oninput={(e) => (htmlIn = e.currentTarget.value)}
          ></textarea>
          {#if plainPasted}<p class="note" role="status">{w('plainPasted')}</p>{/if}
        {/if}
      </div>

      <section class="stack" aria-label={w('markdown')}>
        <h2 class="h">{w('markdown')} <em>{w('gfm')}</em></h2>
        {#if mdOut}
          <pre class="work mono-out out" data-out="markdown">{mdOut}</pre>
          <div class="acts">
            <CopyButton text={mdOut} variant="button" label={w('copyMarkdown')} />
            <button type="button" class="btn" onclick={openFormatted}>{w('openFormatted')}</button>
          </div>
          {#if /<table/i.test(htmlIn)}<p class="note">{w('tableNote')}</p>{/if}
          <SaveButton outputs={mdOutputs} tool={tool.id} />
          <NextTools items={nextItems} from={tool.id} prefer={['count', 'compare']} />
        {:else}
          <p class="work none note">{w('resultEmpty')}</p>
        {/if}
      </section>
    </div>
  {/if}
</div>

<style>
  .md {
    display: grid;
    gap: 24px;
    min-width: 0;
  }

  /* On a phone the two views are tabs: ink under the one that shows. From 760 px they sit side by side. */
  .tabs {
    display: flex;
    border-bottom: 1px solid var(--rule);
    margin-bottom: -8px;
  }

  .tabs button {
    flex: 1;
    min-height: 44px;
    font: 600 14px/1 var(--sans);
    color: var(--ink-2);
    border-bottom: 2px solid transparent;
    margin-bottom: -1px;
  }

  .tabs button[aria-selected='true'] {
    color: var(--ink);
    border-bottom-color: var(--ink);
  }

  @media (max-width: 759.98px) {
    .pane.off {
      display: none;
    }
  }

  @media (min-width: 760px) {
    .tabs {
      display: none;
    }
  }

  .h em {
    display: flex;
    gap: 14px;
  }

  .h .link {
    font-size: 13px;
    text-transform: none;
    letter-spacing: 0;
    padding: 11px 0;
    margin: -11px 0;
  }

  textarea.code {
    font-family: var(--mono);
    font-size: 13px;
    min-height: 280px;
  }

  .out {
    margin: 0;
    padding: 12px 14px;
    max-height: min(70dvh, 640px);
    overflow: auto;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .none {
    margin: 0;
    padding: 14px;
  }

  .acts {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  /* The preview: the document's own typography, calm, inside the work frame. */
  .preview {
    margin: 0;
    padding: 4px 16px 12px;
    min-height: 280px;
    max-height: min(80dvh, 900px);
    overflow: auto;
    font: 15px/1.6 var(--sans);
    overflow-wrap: anywhere;
    /* The typeface has no italic of its own: the browser slants it, here only. */
    font-synthesis: style;
  }

  .preview :global(:where(h1, h2, h3, h4, h5, h6)) {
    line-height: 1.25;
    margin: 1.1em 0 0.4em;
    letter-spacing: -0.01em;
  }

  .preview :global(h1) {
    font-size: 26px;
  }

  .preview :global(h2) {
    font-size: 21px;
  }

  .preview :global(h3) {
    font-size: 17px;
  }

  .preview :global(:where(p, ul, ol, pre, blockquote, table)) {
    margin: 0.7em 0;
  }

  .preview :global(:where(ul, ol)) {
    padding-left: 1.4em;
  }

  .preview :global(li:has(> input[type='checkbox'])) {
    list-style: none;
    margin-left: -1.4em;
  }

  /* Task boxes drawn in ink, not greyed out as the browser draws a box that can't be ticked. */
  .preview :global(input[type='checkbox']) {
    appearance: none;
    -webkit-appearance: none;
    display: inline-grid;
    place-content: center;
    width: 14px;
    height: 14px;
    margin: 0 8px 0 0;
    vertical-align: -2px;
    border: 1.5px solid var(--ink);
    background: var(--card);
    opacity: 1;
  }

  .preview :global(input[type='checkbox']:checked::before) {
    content: '';
    width: 8px;
    height: 8px;
    background: var(--ink);
    clip-path: polygon(14% 44%, 0 65%, 50% 100%, 100% 16%, 80% 0%, 43% 62%);
  }

  .preview :global(a) {
    color: var(--ink);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .preview :global(code) {
    font-family: var(--mono);
    font-size: 0.88em;
    background: var(--sunk);
    padding: 1px 4px;
  }

  .preview :global(pre) {
    background: var(--sunk);
    padding: 10px 12px;
    overflow: auto;
  }

  .preview :global(pre code) {
    background: none;
    padding: 0;
  }

  .preview :global(blockquote) {
    margin-left: 0;
    padding-left: 14px;
    border-left: 3px solid var(--rule);
    color: var(--ink-2);
  }

  .preview :global(table) {
    border-collapse: collapse;
    display: block;
    max-width: 100%;
    overflow-x: auto;
    font-variant-numeric: tabular-nums;
  }

  .preview :global(:where(th, td)) {
    border: 1px solid var(--rule);
    padding: 5px 9px;
  }

  .preview :global(th) {
    background: var(--sunk);
  }

  /* A column without its own alignment reads from the start, as GitHub shows it. */
  .preview :global(th:not([align])) {
    text-align: start;
  }

  .preview :global(img) {
    max-width: 100%;
    height: auto;
  }

  .preview :global(hr) {
    border: 0;
    border-top: 1px solid var(--rule);
  }

  .preview :global([data-alt]) {
    font-family: var(--mono);
    font-size: 12px;
    color: var(--ink-2);
    border: 1px dashed var(--rule);
    padding: 1px 5px;
  }
</style>
