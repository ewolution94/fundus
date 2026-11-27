<!--
  F-915 Optimise an SVG: SVGO's preset-default in a worker, with switches for ids, colours, styles,
  width and height, title and description, the numbers' precision and several passes. Before and
  after side by side as pictures (blob URLs in <img>, never put into the page), the sizes, the
  markup with Copy, a data URI (URL-encoded or base64) for CSS. Files dropped or picked, or markup
  pasted; several give a ZIP. Only the choices are kept (svgo.ts).
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import DropWell from '../../components/kit/DropWell.svelte';
  import FileRow from '../../components/kit/FileRow.svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import Check from '../../components/kit/Check.svelte';
  import CopyButton from '../../components/kit/CopyButton.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import NextTools from '../../components/kit/NextTools.svelte';
  import Enlarge from '../../components/kit/Enlarge.svelte';
  import type { Piece } from '../../lib/lightbox.svelte.ts';
  import { words } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { files as filesOf, texts, type Item } from '../../lib/inbox.svelte.ts';
  import { perFile } from '../../lib/jobs.svelte.ts';
  import { formatBytes, outName, isSvg } from '../../lib/files.ts';
  import { formatNumber } from '../../lib/numbers.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import { DEFAULTS, PRECISIONS, looksLikeSvg, saved, idsKept, dataUriUrl, dataUriBase64, type Options, type Problem } from './svgo.ts';
  import type { Job, Answer } from './svgo.worker.ts';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      drop: 'Drop SVG files here, or choose them',
      dropHint: 'Several at once.',
      add: 'Add more SVGs',
      pasteLabel: 'SVG markup',
      pastePh: 'Or paste the markup: <svg …>…</svg>',
      pasteUse: 'Optimise this',
      pasteHint: 'Markup pasted anywhere on the page comes in too.',
      notSvg: '{name} isn’t an SVG.',
      unreadable: 'Line {line}, column {column}: {reason}.',
      unreadableName: '{name} can’t be read: line {line}, column {column}, {reason}.',
      failed: 'Couldn’t optimise {name}.',
      working: 'Optimising {name}…',
      show: 'Show {name}',
      before: 'Before',
      after: 'After',
      result: 'Result',
      all: '{n} files: {before} → {after}',
      precision: 'Precision',
      precisionNote: 'Decimal places in numbers. Fewer is smaller; too few and curves go out of shape.',
      passes: 'Passes',
      multipass: 'Again until nothing changes',
      keep: 'Keep',
      keepMeta: 'Title and description',
      keepMetaHint: 'What a screen reader says about it',
      viewBox: 'The viewBox always stays, so it still scales.',
      clean: 'Clean up',
      cleanupIds: 'Shorten ids',
      cleanupIdsHint: 'And drop unused ones. Off when CSS or a script outside looks them up.',
      idsKept: 'Ids kept as they are: the file has a stylesheet that may use them.',
      convertColors: 'Shorter colours',
      convertColorsHint: '#ff0000 becomes red, rgb() becomes hex',
      inlineStyles: 'Styles onto the elements',
      inlineStylesHint: 'A <style> block’s rules moved where they apply',
      removeDimensions: 'Without width and height',
      removeDimensionsHint: 'CSS sizes it; a viewBox is added if it had none',
      layout: 'Layout',
      pretty: 'Indented',
      prettyHint: 'One element a line: readable, a little bigger',
      markup: 'Markup',
      markupOf: 'The optimised markup',
      cut: 'Showing the first {size}; Copy and Save have all of it.',
      uri: 'Data URI',
      uriOf: 'The data URI',
      url: 'URL-encoded',
      base64: 'Base64',
      urlNote: '{n} characters. For CSS: background: url("…"); the quotes inside are single.',
      base64Note: '{n} characters. A third longer, nothing in it escaped.',
      copyUri: 'Copy URI',
      pasted: 'pasted',
    },
    de: {
      drop: 'SVG-Dateien hier ablegen oder auswählen',
      dropHint: 'Mehrere auf einmal.',
      add: 'Weitere SVGs hinzufügen',
      pasteLabel: 'SVG-Code',
      pastePh: 'Oder den Code einfügen: <svg …>…</svg>',
      pasteUse: 'Das optimieren',
      pasteHint: 'Code, der irgendwo auf der Seite eingefügt wird, kommt auch an.',
      notSvg: '{name} ist kein SVG.',
      unreadable: 'Zeile {line}, Spalte {column}: {reason}.',
      unreadableName: '{name} lässt sich nicht lesen: Zeile {line}, Spalte {column}, {reason}.',
      failed: '{name} ließ sich nicht optimieren.',
      working: '{name} wird optimiert…',
      show: '{name} zeigen',
      before: 'Vorher',
      after: 'Nachher',
      result: 'Ergebnis',
      all: '{n} Dateien: {before} → {after}',
      precision: 'Genauigkeit',
      precisionNote: 'Nachkommastellen in Zahlen. Weniger ist kleiner; zu wenige, und Kurven verziehen sich.',
      passes: 'Durchgänge',
      multipass: 'Wiederholen, bis sich nichts mehr ändert',
      keep: 'Behalten',
      keepMeta: 'Titel und Beschreibung',
      keepMetaHint: 'Was ein Screenreader darüber sagt',
      viewBox: 'Die viewBox bleibt immer, damit es weiter skaliert.',
      clean: 'Aufräumen',
      cleanupIds: 'IDs kürzen',
      cleanupIdsHint: 'Und unbenutzte entfernen. Aus, wenn CSS oder ein Skript von außen sie sucht.',
      idsKept: 'IDs bleiben, wie sie sind: die Datei hat ein Stylesheet, das sie nutzen kann.',
      convertColors: 'Kürzere Farben',
      convertColorsHint: '#ff0000 wird red, rgb() wird Hex',
      inlineStyles: 'Stile an die Elemente',
      inlineStylesHint: 'Die Regeln eines <style>-Blocks dorthin, wo sie gelten',
      removeDimensions: 'Ohne width und height',
      removeDimensionsHint: 'CSS bestimmt die Größe; fehlt eine viewBox, kommt eine dazu',
      layout: 'Layout',
      pretty: 'Eingerückt',
      prettyHint: 'Ein Element pro Zeile: lesbar, etwas größer',
      markup: 'Code',
      markupOf: 'Der optimierte Code',
      cut: 'Zu sehen sind die ersten {size}; Kopieren und Speichern haben alles.',
      uri: 'Data-URI',
      uriOf: 'Die Data-URI',
      url: 'URL-kodiert',
      base64: 'Base64',
      urlNote: '{n} Zeichen. Für CSS: background: url("…"); die Anführungszeichen darin sind einfache.',
      base64Note: '{n} Zeichen. Ein Drittel länger, nichts darin maskiert.',
      copyUri: 'URI kopieren',
      pasted: 'eingefügt',
    },
  });

  // The choices are kept; the drawings are not.
  const o = remember('svgo', { ...DEFAULTS, uri: 'url' as 'url' | 'base64' });
  const options = $derived<Options>({
    precision: o.precision,
    multipass: o.multipass,
    cleanupIds: o.cleanupIds,
    convertColors: o.convertColors,
    inlineStyles: o.inlineStyles,
    removeDimensions: o.removeDimensions,
    keepMeta: o.keepMeta,
    pretty: o.pretty,
  });
  const mark = $derived(shared.decimal);

  interface Entry {
    file: File;
    text: string;
    /** The original as a picture (an object URL of an image/svg+xml blob). */
    url: string;
  }
  let entries = $state<Entry[]>([]);
  let chosen = $state<File | null>(null);
  let errors = $state<string[]>([]);
  let adding = $state(0);
  let typed = $state('');
  let pastedCount = 0;

  async function add(list: File[]) {
    errors = [];
    adding++;
    const fresh: Entry[] = [];
    for (const file of list) {
      const text = await file.text().catch(() => '');
      if (!isSvg(file) && !looksLikeSvg(text.slice(0, 4096))) {
        errors = [...errors, w('notSvg', { name: file.name })];
        continue;
      }
      fresh.push({ file, text, url: URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' })) });
    }
    entries = [...entries, ...fresh];
    if (fresh.length && !chosen) chosen = fresh[0].file;
    adding--;
  }

  /** Markup typed or pasted becomes a file like a dropped one. */
  function addText(text: string) {
    pastedCount++;
    const name = `${w('pasted')}${pastedCount > 1 ? `-${pastedCount}` : ''}.svg`;
    void add([new File([text], name, { type: 'image/svg+xml' })]);
  }

  function remove(i: number) {
    const e = entries[i];
    URL.revokeObjectURL(e.url);
    jobs.forget(e.file);
    entries = entries.filter((_, k) => k !== i);
    if (chosen === e.file) chosen = entries[0]?.file ?? null;
  }

  $effect(() => () => {
    for (const e of untrack(() => entries)) URL.revokeObjectURL(e.url);
  });

  // Markup pasted on the page (not into a field) comes in like a file.
  $effect(() => {
    const paste = (e: ClipboardEvent) => {
      if (e.target instanceof Element && e.target.closest('input, textarea, [contenteditable]')) return;
      if (e.clipboardData?.files.length) return;
      const text = e.clipboardData?.getData('text/plain') ?? '';
      if (!looksLikeSvg(text)) return;
      e.preventDefault();
      addText(text);
    };
    addEventListener('paste', paste);
    return () => removeEventListener('paste', paste);
  });

  // The worker, started with the first drawing; answers come back by id.
  let worker: Worker | null = null;
  let seq = 0;
  const waiting = new Map<number, { resolve: (a: Answer['result']) => void; reject: (e: Error) => void }>();
  function optimise(svg: string, opts: Options): Promise<Answer['result']> {
    if (!worker) {
      worker = new Worker(new URL('./svgo.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<Answer>) => {
        waiting.get(e.data.id)?.resolve(e.data.result);
        waiting.delete(e.data.id);
      };
      // A worker that fails lets every waiting file go with a failure; the next one starts afresh.
      worker.onerror = () => {
        for (const job of waiting.values()) job.reject(new Error('worker'));
        waiting.clear();
        worker?.terminate();
        worker = null;
      };
    }
    const id = ++seq;
    return new Promise((resolve, reject) => {
      waiting.set(id, { resolve, reject });
      worker!.postMessage({ id, svg, options: $state.snapshot(opts) } satisfies Job);
    });
  }
  $effect(() => () => worker?.terminate());

  interface Made {
    data: string;
    blob: Blob;
    name: string;
  }

  const key = () => `${JSON.stringify(options)}|${shared.names}`;
  const jobs = perFile<Made>(
    () => entries.map((e) => e.file),
    key,
    async (file) => {
      const entry = entries.find((e) => e.file === file);
      if (!entry) throw new Error('gone');
      const names = shared.names;
      const result = await optimise(entry.text, options);
      if (result.problem) throw result.problem;
      return { data: result.data, blob: new Blob([result.data], { type: 'image/svg+xml' }), name: outName(file.name, 'min', 'svg', names) };
    },
  );

  // The given ones (a file or markup from the home, or another tool's result) come in once.
  const givenFiles = untrack(() => filesOf(items));
  const givenTexts = untrack(() => texts(items)).filter(looksLikeSvg);
  if (givenFiles.length) void add(givenFiles);
  for (const t of givenTexts) addText(t);

  const outputs = $derived(adding ? null : (jobs.values?.map((m) => ({ blob: m.blob, name: m.name })) ?? null));
  const current = $derived(entries.find((e) => e.file === chosen) ?? entries[0]);
  const done = $derived(current ? jobs.get(current.file) : undefined);
  const made = $derived(done?.value);
  const problem = $derived(done?.error && 'line' in (done.error as object) ? (done.error as Problem) : undefined);
  const beforeBytes = $derived(current ? current.file.size : 0);

  let afterUrl = $state<string | null>(null);
  $effect(() => {
    const m = made;
    if (!m) {
      afterUrl = null;
      return;
    }
    const url = URL.createObjectURL(m.blob);
    afterUrl = url;
    return () => URL.revokeObjectURL(url);
  });

  const totals = $derived.by(() => {
    const values = jobs.values;
    if (!values || values.length < 2) return null;
    return { before: entries.reduce((s, e) => s + e.file.size, 0), after: values.reduce((s, m) => s + m.blob.size, 0) };
  });

  const LIMIT = 100_000;
  const shownCode = $derived(made ? (made.data.length > LIMIT ? made.data.slice(0, LIMIT) : made.data) : '');
  const uri = $derived(made ? (o.uri === 'base64' ? dataUriBase64(made.data) : dataUriUrl(made.data)) : '');
  const shownUri = $derived(uri.length > LIMIT ? uri.slice(0, LIMIT) : uri);
  const nextItems = $derived(outputs?.length === 1 ? [{ file: new File([outputs[0].blob], outputs[0].name, { type: 'image/svg+xml' }) }] : null);
  /** Before and after of the one shown, for Enlarge (after only once it's made). */
  function pair(index: number): { pieces: Piece[]; index: number } | null {
    if (!current) return null;
    const pieces: Piece[] = [{ source: current.url, label: `${w('before')} · ${current.file.name}` }];
    if (afterUrl) pieces.push({ source: afterUrl, label: `${w('after')} · ${current.file.name}` });
    return { pieces, index: Math.min(index, pieces.length - 1) };
  }

  const meta = (e: Entry) => {
    const d = jobs.get(e.file);
    if (d?.value) return `${formatBytes(e.file.size, mark)} → ${formatBytes(d.value.blob.size, mark)} · −${saved(e.file.size, d.value.blob.size)} %`;
    if (d?.error) {
      const p = d.error as Problem;
      return w('unreadable', { line: p.line, column: p.column, reason: p.reason });
    }
    return formatBytes(e.file.size, mark);
  };
</script>

<div class="cols">
  <div class="stack">
    {#if current}
      <div class="svgo-pair">
        <figure class="plate">
          <div class="frame"><img src={current.url} alt={w('before')} /><Enlarge of={() => pair(0)} /></div>
          <figcaption><code>{w('before')}</code><span>{formatBytes(beforeBytes, mark)}</span></figcaption>
        </figure>
        <figure class="plate">
          <div class="frame">{#if afterUrl}<img src={afterUrl} alt={w('after')} /><Enlarge of={() => pair(1)} />{/if}</div>
          <figcaption><code>{w('after')}</code><span>{made ? formatBytes(made.blob.size, mark) : '…'}</span></figcaption>
        </figure>
      </div>
    {/if}
    {#each entries as e, i (e.file)}
      {#if entries.length > 1}
        <FileRow name={e.file.name} meta={meta(e)} thumb={e.url} onremove={() => remove(i)} onpick={() => (chosen = e.file)} chosen={current?.file === e.file} pickLabel={w('show', { name: e.file.name })} />
      {:else}
        <FileRow name={e.file.name} meta={meta(e)} thumb={e.url} onremove={() => remove(i)} />
      {/if}
    {/each}
    {#if entries.length}
      <DropWell accept=".svg,image/svg+xml" multiple compact title={w('add')} onfiles={add} />
    {:else}
      <DropWell accept=".svg,image/svg+xml" multiple title={w('drop')} hint={w('dropHint')} onfiles={add} />
      <div class="svgo-paste">
        <textarea class="field svgo-code" aria-label={w('pasteLabel')} placeholder={w('pastePh')} rows="4" autocomplete="off" autocapitalize="off" spellcheck="false" bind:value={typed}></textarea>
        <div class="svgo-paste-bar">
          <span class="note">{w('pasteHint')}</span>
          <button
            type="button"
            class="btn"
            disabled={!looksLikeSvg(typed)}
            onclick={() => {
              addText(typed);
              typed = '';
            }}>{w('pasteUse')}</button
          >
        </div>
      </div>
    {/if}
    {#each errors as err (err)}<p class="note bad" role="alert">{err}</p>{/each}
  </div>

  <div class="stack">
    <dl class="spec">
      {#if current}
        <div>
          <dt>{w('result')}</dt>
          <dd>
            {#if made}
              <div class="big">
                <b>{formatBytes(made.blob.size, mark)}</b>
                <s>{formatBytes(beforeBytes, mark)}</s>
                {#if made.blob.size < beforeBytes}<em>−{saved(beforeBytes, made.blob.size)} %</em>{/if}
              </div>
              {#if totals}<span class="note">{w('all', { n: entries.length, before: formatBytes(totals.before, mark), after: formatBytes(totals.after, mark) })}</span>{/if}
              {#if idsKept(made.data, options)}<span class="note">{w('idsKept')}</span>{/if}
            {:else if problem}
              <span class="note bad" role="alert">{w('unreadableName', { name: current.file.name, line: problem.line, column: problem.column, reason: problem.reason })}</span>
            {:else if done?.error}
              <span class="note bad" role="alert">{w('failed', { name: current.file.name })}</span>
            {:else}
              <span class="note" aria-live="polite">{w('working', { name: current.file.name })}</span>
            {/if}
          </dd>
        </div>
      {/if}
      <div>
        <dt>{w('precision')}</dt>
        <dd>
          <Seg label={w('precision')} value={o.precision} options={PRECISIONS.map((p) => ({ value: p, label: String(p) }))} onchange={(v) => (o.precision = v)} />
          <span class="note">{w('precisionNote')}</span>
        </dd>
      </div>
      <div>
        <dt>{w('passes')}</dt>
        <dd><Check checked={o.multipass} label={w('multipass')} onchange={(v) => (o.multipass = v)} /></dd>
      </div>
      <div>
        <dt>{w('keep')}</dt>
        <dd>
          <Check checked={o.keepMeta} label={w('keepMeta')} hint={w('keepMetaHint')} onchange={(v) => (o.keepMeta = v)} />
          <span class="note">{w('viewBox')}</span>
        </dd>
      </div>
      <div>
        <dt>{w('clean')}</dt>
        <dd class="svgo-checks">
          <Check checked={o.cleanupIds} label={w('cleanupIds')} hint={w('cleanupIdsHint')} onchange={(v) => (o.cleanupIds = v)} />
          <Check checked={o.convertColors} label={w('convertColors')} hint={w('convertColorsHint')} onchange={(v) => (o.convertColors = v)} />
          <Check checked={o.inlineStyles} label={w('inlineStyles')} hint={w('inlineStylesHint')} onchange={(v) => (o.inlineStyles = v)} />
          <Check checked={o.removeDimensions} label={w('removeDimensions')} hint={w('removeDimensionsHint')} onchange={(v) => (o.removeDimensions = v)} />
        </dd>
      </div>
      <div>
        <dt>{w('layout')}</dt>
        <dd><Check checked={o.pretty} label={w('pretty')} hint={w('prettyHint')} onchange={(v) => (o.pretty = v)} /></dd>
      </div>
    </dl>

    {#if entries.length}
      <SaveButton {outputs} busy={jobs.busy || adding > 0} zipName="svgs" tool={tool.id} />
      <NextTools items={nextItems} from={tool.id} prefer={['convert', 'icons']} />
    {/if}
  </div>

  {#if made}
    <section class="wide stack svgo-out" aria-label={w('markup')}>
      <h2 class="h">{w('markup')}<em>{current?.file.name}</em></h2>
      <div class="svgo-bar">
        {#if made.data.length > LIMIT}<p class="note">{w('cut', { size: formatBytes(LIMIT, mark) })}</p>{/if}
        <CopyButton variant="button" text={made.data} />
      </div>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex: a frame that scrolls is reached by the keyboard -->
      <div class="work svgo-work" role="region" aria-label={w('markupOf')} tabindex="0"><pre class="mono-out">{shownCode}</pre></div>
    </section>

    <section class="wide stack svgo-out" aria-label={w('uri')}>
      <h2 class="h">{w('uri')}</h2>
      <Seg
        label={w('uri')}
        value={o.uri}
        options={[
          { value: 'url', label: w('url') },
          { value: 'base64', label: w('base64') },
        ]}
        onchange={(v) => (o.uri = v)}
      />
      <div class="svgo-bar">
        <p class="note">{w(o.uri === 'base64' ? 'base64Note' : 'urlNote', { n: formatNumber(uri.length, mark) })}</p>
        <CopyButton variant="button" text={uri} label={w('copyUri')} />
      </div>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex: a frame that scrolls is reached by the keyboard -->
      <div class="work svgo-work" role="region" aria-label={w('uriOf')} tabindex="0"><pre class="mono-out svgo-uri">{shownUri}</pre></div>
    </section>
  {/if}
</div>

<style>
  .stack {
    grid-template-columns: minmax(0, 1fr);
  }

  .svgo-pair {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 12px;
  }

  /* The frame's usual 160 px floor would, through the ratio, make each half 213 px wide. */
  .svgo-pair .frame {
    aspect-ratio: 4 / 3;
    min-height: 0;
  }

  /* Out of the flow, so a drawing's own size never widens its half. */
  .svgo-pair .frame img {
    position: absolute;
    inset: 10px;
    width: calc(100% - 20px);
    height: calc(100% - 20px);
    max-height: none;
    object-fit: contain;
  }

  .svgo-paste {
    display: grid;
    gap: 8px;
  }

  .svgo-code {
    font-family: var(--mono);
    font-size: 16px;
    resize: vertical;
  }

  .svgo-paste-bar,
  .svgo-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px 12px;
  }

  .svgo-bar > :global(.btn) {
    margin-left: auto;
  }

  .svgo-checks {
    gap: 10px;
  }

  .svgo-work {
    max-height: 320px;
    overflow: auto;
  }

  .svgo-work pre {
    margin: 0;
    padding: 12px 14px;
  }
</style>
