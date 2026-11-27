<!--
  F-914 Open a database: a SQLite file (or an empty one) opened in a worker with sql.js: its tables,
  views, indexes and triggers with row counts and CREATE statements; a table browsed 100 rows a page,
  sorted by a column; SQL run (Ctrl or Cmd + Enter, several statements, the result with its time and
  the rows changed, errors in SQLite's words); changes in memory only until the database is saved;
  a table or a result out as CSV (the shared separator) or JSON, made as soon as it's chosen so Save
  hands it over straight from the tap, and on into the next tool. Nothing kept (sqlite.ts).
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Database as DbIcon, Play, Square, ChevronLeft, ChevronRight } from '@lucide/svelte';
  import DropWell from '../../components/kit/DropWell.svelte';
  import SharedNote from '../../components/kit/SharedNote.svelte';
  import FileRow from '../../components/kit/FileRow.svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import NextTools from '../../components/kit/NextTools.svelte';
  import Grid from './Grid.svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { shared, setShared } from '../../lib/settings.svelte.ts';
  import { files as filesOf, type Item } from '../../lib/inbox.svelte.ts';
  import { formatBytes, outName } from '../../lib/files.ts';
  import { formatNumber } from '../../lib/numbers.ts';
  import { save } from '../../lib/save.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import { PAGE, SHOW, KEEP, duration, type Thing, type Row, type Result } from './sqlite.ts';
  import type { Job, Reply } from './sqlite.worker.ts';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      drop: 'Drop a SQLite database here, or choose one',
      dropHint: '.sqlite, .db or .db3.',
      empty: 'Start an empty database',
      opening: 'Opening {name} ({size})…',
      big: 'A big file: opening takes a moment, and every change is held in this tab’s memory.',
      huge: 'Over a gigabyte: it may not fit in the browser’s memory.',
      notDb: '{name} isn’t a SQLite database ({why}).',
      blank: 'Empty database',
      meta: '{size} · {things}',
      'tables.one': '{n} table',
      'tables.other': '{n} tables',
      'views.one': '{n} view',
      'views.other': '{n} views',
      'indexes.one': '{n} index',
      'indexes.other': '{n} indexes',
      'triggers.one': '{n} trigger',
      'triggers.other': '{n} triggers',
      nothing: 'No tables yet. Make one with SQL below.',
      schema: 'Tables and more',
      table: 'table',
      view: 'view',
      index: 'index',
      trigger: 'trigger',
      'rows.one': '{n} row',
      'rows.other': '{n} rows',
      uncounted: 'can’t be counted',
      create: 'CREATE',
      browse: 'Browse {name}',
      on: 'on {table}',
      file: 'File',
      changes: 'Changes',
      inMemory: 'Changes stay in this tab’s memory: the file you opened isn’t touched. Save the database to keep them.',
      changed: 'Changed here. Save the database to keep it; closing the tab loses it.',
      saveDb: 'Save database',
      busy: 'A transaction is open: run COMMIT or ROLLBACK first, then save.',
      separator: 'Separator',
      sep_semicolon: 'Semicolon',
      sep_comma: 'Comma',
      nowSemicolon: 'Every tool that writes a CSV now uses semicolons',
      nowComma: 'Every tool that writes a CSV now uses commas',
      rowsOf: '{from}–{to} of {total}',
      noRows: 'No rows.',
      prev: 'Previous page',
      next: 'Next page',
      sortBy: 'Sort by {column}',
      export: 'Export',
      exportTable: 'Table',
      exportResult: 'Result',
      format: 'Format',
      blobs: 'BLOBs come out in base64; NULL is an empty CSV field.',
      prepare: 'Make {name}',
      bigTable: 'A big table: its file is made when you ask, so browsing stays quick.',
      exportFailed: 'Couldn’t make {name}: {message}',
      rowsLabel: 'Rows of {name}',
      sql: 'SQL',
      sqlLabel: 'SQL to run',
      sqlPh: "SELECT * FROM customers WHERE city = 'Berlin';",
      run: 'Run',
      runHint: 'Ctrl or ⌘ + Enter runs it. Several statements, separated by semicolons, run in turn.',
      running: 'Running…',
      stop: 'Cancel',
      stopped: 'Stopped. The database is back as it was opened: changes made here since are gone.',
      took: '{ms}',
      resultRows: '{shown} of {total} rows',
      resultAll: '{total} rows',
      cut: 'Showing the first {shown}.',
      keptCut: 'The export holds the first {n}.',
      changedRows: '{n} changed',
      statements: '{n} statements',
      ok: 'Done.',
      error: 'Statement {n}: {message}',
      result: 'Result',
      resultLabel: 'The result',
      resultName: 'result',
      blob: 'BLOB',
    },
    de: {
      drop: 'SQLite-Datenbank hier ablegen oder auswählen',
      dropHint: '.sqlite, .db oder .db3.',
      empty: 'Mit einer leeren Datenbank beginnen',
      opening: '{name} ({size}) wird geöffnet…',
      big: 'Eine große Datei: das Öffnen dauert einen Moment, und jede Änderung liegt im Speicher dieses Tabs.',
      huge: 'Über ein Gigabyte: sie passt vielleicht nicht in den Speicher des Browsers.',
      notDb: '{name} ist keine SQLite-Datenbank ({why}).',
      blank: 'Leere Datenbank',
      'tables.one': '{n} Tabelle',
      'tables.other': '{n} Tabellen',
      'views.one': '{n} View',
      'views.other': '{n} Views',
      'indexes.one': '{n} Index',
      'indexes.other': '{n} Indizes',
      'triggers.one': '{n} Trigger',
      'triggers.other': '{n} Trigger',
      nothing: 'Noch keine Tabellen. Leg unten mit SQL eine an.',
      schema: 'Tabellen und mehr',
      table: 'Tabelle',
      view: 'View',
      index: 'Index',
      trigger: 'Trigger',
      'rows.one': '{n} Zeile',
      'rows.other': '{n} Zeilen',
      uncounted: 'nicht zählbar',
      browse: '{name} ansehen',
      on: 'auf {table}',
      file: 'Datei',
      changes: 'Änderungen',
      inMemory: 'Änderungen bleiben im Speicher dieses Tabs: die geöffnete Datei bleibt unberührt. Sichere die Datenbank, um sie zu behalten.',
      changed: 'Hier geändert. Sichere die Datenbank, um es zu behalten; mit dem Tab ist es weg.',
      saveDb: 'Datenbank speichern',
      busy: 'Eine Transaktion ist offen: erst COMMIT oder ROLLBACK, dann speichern.',
      separator: 'Trennzeichen',
      sep_semicolon: 'Semikolon',
      sep_comma: 'Komma',
      nowSemicolon: 'Jedes Werkzeug, das CSV schreibt, nimmt jetzt Semikolons',
      nowComma: 'Jedes Werkzeug, das CSV schreibt, nimmt jetzt Kommas',
      rowsOf: '{from}–{to} von {total}',
      noRows: 'Keine Zeilen.',
      prev: 'Vorige Seite',
      next: 'Nächste Seite',
      sortBy: 'Nach {column} sortieren',
      export: 'Export',
      exportTable: 'Tabelle',
      exportResult: 'Ergebnis',
      format: 'Format',
      blobs: 'BLOBs kommen als Base64; NULL ist ein leeres CSV-Feld.',
      prepare: '{name} erstellen',
      bigTable: 'Eine große Tabelle: die Datei entsteht erst auf Wunsch, damit das Blättern flott bleibt.',
      exportFailed: '{name} ließ sich nicht erstellen: {message}',
      rowsLabel: 'Zeilen von {name}',
      sqlLabel: 'Auszuführendes SQL',
      sqlPh: "SELECT * FROM customers WHERE city = 'Berlin';",
      run: 'Ausführen',
      runHint: 'Strg oder ⌘ + Enter führt es aus. Mehrere Anweisungen, durch Semikolons getrennt, laufen nacheinander.',
      running: 'Läuft…',
      stop: 'Abbrechen',
      stopped: 'Abgebrochen. Die Datenbank ist wieder wie beim Öffnen: Änderungen seither sind weg.',
      resultRows: '{shown} von {total} Zeilen',
      resultAll: '{total} Zeilen',
      cut: 'Zu sehen sind die ersten {shown}.',
      keptCut: 'Der Export enthält die ersten {n}.',
      changedRows: '{n} geändert',
      statements: '{n} Anweisungen',
      ok: 'Erledigt.',
      error: 'Anweisung {n}: {message}',
      result: 'Ergebnis',
      resultLabel: 'Das Ergebnis',
      resultName: 'ergebnis',
    },
  });

  const mark = $derived(shared.decimal);
  const num = (n: number) => formatNumber(n, mark);
  const sep = $derived(shared.csv === 'semicolon' ? ';' : ',');

  // ── The worker that holds the database ─────────────────────────────────────────────────────
  let worker: Worker | null = null;
  let seq = 0;
  const waiting = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

  function startWorker() {
    worker = new Worker(new URL('./sqlite.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<Reply>) => {
      const job = waiting.get(e.data.id);
      if (!job) return;
      waiting.delete(e.data.id);
      if (e.data.ok) job.resolve(e.data.value);
      else job.reject(new Error(e.data.message));
    };
    worker.onerror = (e) => {
      e.preventDefault();
      for (const job of waiting.values()) job.reject(new Error(e.message || 'the database worker stopped'));
      waiting.clear();
    };
  }

  function ask<T>(job: Job, transfer: Transferable[] = []): Promise<T> {
    if (!worker) startWorker();
    const id = ++seq;
    return new Promise<T>((resolve, reject) => {
      waiting.set(id, { resolve: resolve as (v: unknown) => void, reject });
      worker!.postMessage({ id, ...job }, transfer);
    });
  }

  function stopWorker() {
    worker?.terminate();
    worker = null;
    for (const job of waiting.values()) job.reject(new Error('stopped'));
    waiting.clear();
  }
  $effect(() => () => stopWorker());

  // ── The open database ─────────────────────────────────────────────────────────────────────
  let file = $state<File | null>(null);
  let phase = $state<'none' | 'opening' | 'open'>('none');
  let problem = $state<string | null>(null);
  let things = $state<Thing[]>([]);
  let current = $state<string | null>(null);
  let offset = $state(0);
  let sort = $state<{ column: string | null; desc: boolean }>({ column: null, desc: false });
  let version = $state(0);
  let dirty = $state(false);
  let notice = $state<string | null>(null);

  type Ran = { result: Result | null; total: number; changed: number; statements: number; ms: number; error: { message: string; statement: number } | null; stopped?: boolean };
  let sql = $state('');
  let ran = $state<Ran | null>(null);
  let running = $state(false);
  let slow = $state(false);

  const thing = $derived(things.find((t) => t.name === current && (t.type === 'table' || t.type === 'view')) ?? null);
  const browsable = $derived(things.filter((t) => t.type === 'table' || t.type === 'view'));
  const others = $derived(things.filter((t) => t.type === 'index' || t.type === 'trigger'));

  async function open(f: File | null) {
    stopWorker();
    file = f;
    phase = 'opening';
    problem = null;
    things = [];
    current = null;
    offset = 0;
    sort = { column: null, desc: false };
    ran = null;
    dirty = false;
    notice = null;
    try {
      const bytes = f ? await f.arrayBuffer() : null;
      const r = await ask<{ problem: string | null; schema?: Thing[] }>({ op: 'open', bytes }, bytes ? [bytes] : []);
      if (r.problem) {
        problem = w('notDb', { name: f?.name ?? '', why: r.problem });
        phase = 'none';
        file = null;
        return;
      }
      things = r.schema ?? [];
      current = things.find((t) => t.type === 'table' || t.type === 'view')?.name ?? null;
      phase = 'open';
      version++;
    } catch (error) {
      problem = w('notDb', { name: f?.name ?? '', why: (error as Error).message });
      phase = 'none';
      file = null;
    }
  }

  function close() {
    stopWorker();
    file = null;
    phase = 'none';
    things = [];
    current = null;
    ran = null;
    dirty = false;
    problem = null;
  }

  // A page of the table shown: again on a change of table, page, order, or after SQL ran.
  let rows = $state<{ columns: string[]; rows: Row[] } | null>(null);
  let pageSeq = 0;
  $effect(() => {
    void version;
    const t = thing;
    const p = { name: t?.name ?? '', offset, sort: sort.column, desc: sort.desc, rowid: t?.rowid ?? false };
    if (phase !== 'open' || !t) {
      rows = null;
      return;
    }
    const mine = ++pageSeq;
    ask<{ columns: string[]; rows: Row[] }>({ op: 'page', page: p }).then(
      (v) => {
        if (mine === pageSeq) rows = v;
      },
      () => {
        if (mine === pageSeq) rows = null;
      },
    );
  });

  function show(name: string) {
    current = name;
    offset = 0;
    sort = { column: null, desc: false };
    exportWhat = 'table';
  }

  /** A column head: ascending, then descending, then as stored. */
  function sortBy(column: string) {
    offset = 0;
    if (sort.column !== column) sort = { column, desc: false };
    else if (!sort.desc) sort = { column, desc: true };
    else sort = { column: null, desc: false };
  }

  async function runSql() {
    if (!sql.trim() || running || phase !== 'open') return;
    running = true;
    slow = false;
    notice = null;
    const clock = setTimeout(() => (slow = true), 1200);
    const before = JSON.stringify(things.map((t) => [t.type, t.name, t.sql]));
    try {
      const r = await ask<Ran & { schema: Thing[] }>({ op: 'run', sql });
      ran = { result: r.result, total: r.result?.total ?? 0, changed: r.changed, statements: r.statements, ms: r.ms, error: r.error };
      // What a query gives is what's likely wanted out next.
      exportWhat = r.result ? 'result' : 'table';
      things = r.schema;
      if (r.changed > 0 || JSON.stringify(things.map((t) => [t.type, t.name, t.sql])) !== before) dirty = true;
      if (!thing) current = things.find((t) => t.type === 'table' || t.type === 'view')?.name ?? null;
      version++;
    } catch (error) {
      if ((error as Error).message !== 'stopped') ran = { result: null, total: 0, changed: 0, statements: 0, ms: 0, error: { message: (error as Error).message, statement: 1 } };
    } finally {
      clearTimeout(clock);
      running = false;
      slow = false;
    }
  }

  /** A query that doesn't end: the worker goes, the file opens again as it was. */
  async function stopQuery() {
    const f = file;
    const keepSql = sql;
    await open(f);
    sql = keepSql;
    ran = { result: null, total: 0, changed: 0, statements: 0, ms: 0, error: null, stopped: true };
  }

  function keydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void runSql();
    }
  }

  const safeName = (name: string) => name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').trim() || 'table';

  // ── The export: the table shown or the last result, as CSV or JSON ──────────────────────────
  // Made as soon as it's chosen (and again after SQL ran), so Save hands it over straight from the
  // tap: on the iPhone the share sheet opens only from the tap itself, not after a wait on the
  // worker. A table past BIG rows is made only when asked, so browsing it stays quick.
  const BIG = KEEP;
  let exportWhat = $state<'table' | 'result'>('table');
  let format = $state<'csv' | 'json'>('csv');
  const exporting = $derived(phase !== 'open' ? null : exportWhat === 'result' && ran?.result ? { table: null, name: w('resultName') } : thing ? { table: thing.name, name: safeName(thing.name) } : null);
  const exportName = $derived(exporting ? `${exporting.name}.${format}` : '');
  const exportKey = $derived(exporting ? JSON.stringify([exporting.table, format, sep, version]) : '');
  const bigExport = $derived(!!exporting && exporting.table !== null && (thing?.rows ?? Infinity) > BIG);
  let askedFor = $state('');
  let made = $state<{ key: string; blob: Blob; name: string } | null>(null);
  let making = $state(false);
  let exportProblem = $state<string | null>(null);
  let exportSeq = 0;
  $effect(() => {
    // The key names everything the file depends on: the table or result, the format, the separator,
    // and the data's version (every run of SQL).
    const key = exportKey;
    const wait = bigExport && askedFor !== key;
    const [what, name, fmt, separator] = untrack(() => [exporting, exportName, format, sep] as const);
    exportProblem = null;
    if (!what || wait) {
      exportSeq++;
      made = null;
      making = false;
      return;
    }
    const mine = ++exportSeq;
    making = true;
    ask<string>({ op: 'export', table: what.table, format: fmt, sep: separator }).then(
      (text) => {
        if (mine !== exportSeq) return;
        made = { key, blob: new Blob([text], { type: fmt === 'json' ? 'application/json' : 'text/csv;charset=utf-8' }), name };
        making = false;
      },
      (error) => {
        if (mine !== exportSeq) return;
        made = null;
        making = false;
        if ((error as Error).message !== 'stopped') exportProblem = w('exportFailed', { name, message: (error as Error).message });
      },
    );
  });
  const outputs = $derived(made && made.key === exportKey ? [{ blob: made.blob, name: made.name }] : null);
  const nextItems = $derived(outputs ? [{ file: new File([outputs[0].blob], outputs[0].name, { type: outputs[0].blob.type }) }] : null);

  async function saveDb() {
    notice = null;
    const r = await ask<{ busy: boolean; bytes?: Uint8Array }>({ op: 'save' });
    if (r.busy || !r.bytes) {
      notice = w('busy');
      return;
    }
    const ext = file?.name.match(/\.(sqlite3?|db3?)$/i)?.[1].toLowerCase() ?? 'sqlite';
    const name = file ? outName(file.name, dirty ? 'edited' : '', ext, shared.names) : 'database.sqlite';
    await save([{ blob: new Blob([r.bytes as BlobPart], { type: 'application/vnd.sqlite3' }), name }]);
  }

  // A database dropped on the home, or handed over by another tool, opens once.
  const given = untrack(() => filesOf(items))[0];
  if (given) void open(given);

  const counts = $derived.by(() => {
    const n = (type: Thing['type']) => things.filter((t) => t.type === type).length;
    const parts = [w('tables', { n: n('table') })];
    if (n('view')) parts.push(w('views', { n: n('view') }));
    if (n('index')) parts.push(w('indexes', { n: n('index') }));
    if (n('trigger')) parts.push(w('triggers', { n: n('trigger') }));
    return parts.join(', ');
  });
  const total = $derived(thing?.rows ?? 0);
  const lastOffset = $derived(Math.max(0, Math.floor(Math.max(0, total - 1) / PAGE) * PAGE));
</script>

<div class="cols">
  <div class="stack">
    {#if phase === 'none'}
      <DropWell accept=".sqlite,.sqlite3,.db,.db3,application/vnd.sqlite3,application/x-sqlite3" title={w('drop')} hint={w('dropHint')} onfiles={(f) => open(f[0])} />
      <button type="button" class="btn sql-empty" onclick={() => open(null)}><DbIcon aria-hidden="true" size={16} />{w('empty')}</button>
      {#if problem}<p class="note bad" role="alert">{problem}</p>{/if}
    {:else if phase === 'opening'}
      <p class="note" aria-live="polite">{w('opening', { name: file?.name ?? w('blank'), size: formatBytes(file?.size ?? 0, mark) })}</p>
      {#if file && file.size > 1e9}<p class="note bad">{w('huge')}</p>{:else if file && file.size > 50e6}<p class="note">{w('big')}</p>{/if}
    {:else}
      <FileRow name={file?.name ?? w('blank')} meta={w('meta', { size: formatBytes(file?.size ?? 0, mark), things: counts })} icon={DbIcon} onremove={close} />
      <section class="sql-things" aria-label={w('schema')}>
        <h2 class="h">{w('schema')}</h2>
        {#if !browsable.length}<p class="note">{w('nothing')}</p>{/if}
        <ul>
          {#each browsable as t (t.type + t.name)}
            <li class:on={t.name === current}>
              <button type="button" class="sql-pick" aria-pressed={t.name === current} aria-label={w('browse', { name: t.name })} onclick={() => show(t.name)}>
                <span class="sql-type">{w(t.type)}</span>
                <b>{t.name}</b>
                <span class="sql-count">{t.rows === null ? w('uncounted') : w('rows', { n: t.rows })}</span>
              </button>
              {#if t.sql}
                <details>
                  <summary>{w('create')}</summary>
                  <pre class="mono-out">{t.sql}</pre>
                </details>
              {/if}
            </li>
          {/each}
          {#each others as t (t.type + t.name)}
            <li class="sql-other">
              <div class="sql-pick">
                <span class="sql-type">{w(t.type)}</span>
                <b>{t.name}</b>
                <span class="sql-count">{w('on', { table: t.table })}</span>
              </div>
              {#if t.sql}
                <details>
                  <summary>{w('create')}</summary>
                  <pre class="mono-out">{t.sql}</pre>
                </details>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  </div>

  <div class="stack">
    {#if phase === 'open'}
      <dl class="spec">
        <div>
          <dt>{w('file')}</dt>
          <dd>
            <div class="big"><b>{formatBytes(file?.size ?? 0, mark)}</b></div>
            <span class="note">{counts}</span>
          </dd>
        </div>
        <div>
          <dt>{w('changes')}</dt>
          <dd>
            {#if dirty}<span class="note sql-dirty"><span class="hl">{w('changed')}</span></span>{:else}<span class="note">{w('inMemory')}</span>{/if}
            <button type="button" class="btn ink" onclick={saveDb}>{w('saveDb')}</button>
            {#if notice}<span class="note bad" role="alert">{notice}</span>{/if}
          </dd>
        </div>
        {#if thing || ran?.result}
          <div>
            <dt>{w('export')}</dt>
            <dd>
              <Seg
                label={w('export')}
                value={exportWhat === 'result' && ran?.result ? 'result' : 'table'}
                options={[
                  { value: 'table', label: w('exportTable'), disabled: !thing },
                  { value: 'result', label: w('exportResult'), disabled: !ran?.result },
                ]}
                onchange={(v) => (exportWhat = v)}
              />
            </dd>
          </div>
          <div>
            <dt>{w('format')}</dt>
            <dd>
              <Seg
                label={w('format')}
                value={format}
                options={[
                  { value: 'csv', label: 'CSV' },
                  { value: 'json', label: 'JSON' },
                ]}
                onchange={(v) => (format = v)}
              />
              <span class="note">{w('blobs')}</span>
            </dd>
          </div>
          {#if format === 'csv'}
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
                <SharedNote setting="csv" />
              </dd>
            </div>
          {/if}
        {/if}
      </dl>
      {#if thing || ran?.result}
        {#if bigExport && askedFor !== exportKey}
          <button type="button" class="btn sql-make" onclick={() => (askedFor = exportKey)}>{w('prepare', { name: exportName })}</button>
          <p class="note">{w('bigTable')}</p>
        {/if}
        {#if exportProblem}<p class="note bad" role="alert">{exportProblem}</p>{/if}
        <SaveButton {outputs} busy={making} tool={tool.id} />
        <NextTools items={nextItems} from={tool.id} prefer={format === 'csv' ? ['csv', 'csvjson'] : ['json', 'csvjson', 'yaml']} />
      {/if}
    {/if}
  </div>

  {#if phase === 'open' && thing}
    <section class="wide stack sql-browse" aria-label={w('rowsLabel', { name: thing.name })}>
      <h2 class="h">{thing.name}<em>{thing.rows === null ? w('uncounted') : w('rows', { n: num(thing.rows) })}</em></h2>
      <div class="sql-bar">
        <div class="sql-pager">
          <button type="button" class="btn small" aria-label={w('prev')} disabled={offset === 0} onclick={() => (offset = Math.max(0, offset - PAGE))}><ChevronLeft aria-hidden="true" size={16} /></button>
          <span class="sql-range" aria-live="polite">{total ? w('rowsOf', { from: num(offset + 1), to: num(Math.min(offset + PAGE, total)), total: num(total) }) : w('noRows')}</span>
          <button type="button" class="btn small" aria-label={w('next')} disabled={offset >= lastOffset} onclick={() => (offset = Math.min(lastOffset, offset + PAGE))}><ChevronRight aria-hidden="true" size={16} /></button>
        </div>
      </div>
      {#if rows}
        <Grid columns={rows.columns} rows={rows.rows} from={offset + 1} label={w('rowsLabel', { name: thing.name })} blob={w('blob')} {sort} sortLabel={(c) => w('sortBy', { column: c })} onsort={sortBy} />
      {/if}
    </section>
  {/if}

  {#if phase === 'open'}
    <section class="wide stack sql-run" aria-label={w('sql')}>
      <h2 class="h">{w('sql')}</h2>
      <textarea class="field sql-code" aria-label={w('sqlLabel')} placeholder={w('sqlPh')} rows="5" autocomplete="off" autocapitalize="off" spellcheck="false" bind:value={sql} onkeydown={keydown}></textarea>
      <div class="sql-bar">
        <span class="note">{w('runHint')}</span>
        <div class="sql-out">
          {#if slow}<button type="button" class="btn" onclick={stopQuery}><Square aria-hidden="true" size={14} />{w('stop')}</button>{/if}
          <button type="button" class="btn ink" disabled={!sql.trim() || running} onclick={runSql}><Play aria-hidden="true" size={14} />{running ? w('running') : w('run')}</button>
        </div>
      </div>
      {#if ran}
        <div class="sql-status" aria-live="polite">
          {#if ran.stopped}
            <p class="note bad" role="alert">{w('stopped')}</p>
          {:else}
            <p class="note">
              <span>{duration(ran.ms)}</span>
              {#if ran.statements > 1}<span>{w('statements', { n: ran.statements })}</span>{/if}
              <span>{w('changedRows', { n: num(ran.changed) })}</span>
              {#if ran.result}<span>{ran.result.total > ran.result.rows.length ? w('resultRows', { shown: num(ran.result.rows.length), total: num(ran.result.total) }) : w('resultAll', { total: num(ran.result.total) })}</span>{/if}
            </p>
            {#if ran.error}
              <p class="error" role="alert">{w('error', { n: ran.error.statement, message: ran.error.message })}</p>
            {:else if !ran.result}
              <p class="note">{w('ok')}</p>
            {/if}
          {/if}
        </div>
        {#if ran.result}
          {#if ran.result.total > SHOW}
            <p class="note">
              {w('cut', { shown: num(SHOW) })}
              {#if ran.result.total > KEEP}{' '}{w('keptCut', { n: num(KEEP) })}{/if}
            </p>
          {/if}
          <Grid columns={ran.result.columns} rows={ran.result.rows} label={w('resultLabel')} blob={w('blob')} />
        {/if}
      {/if}
    </section>
  {/if}
</div>

<style>
  .stack {
    grid-template-columns: minmax(0, 1fr);
  }

  .sql-empty,
  .sql-make {
    justify-self: start;
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .sql-things ul {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1.5px solid var(--ink);
  }

  .sql-things li {
    border-bottom: 1px solid var(--rule);
    padding: 4px 0;
  }

  .sql-pick {
    display: grid;
    grid-template-columns: 64px minmax(0, 1fr) auto;
    align-items: baseline;
    gap: 10px;
    width: 100%;
    min-height: 40px;
    padding: 8px 6px;
    text-align: left;
    font: inherit;
    color: var(--ink);
  }

  button.sql-pick:hover b {
    text-decoration: underline;
  }

  li.on button.sql-pick {
    background: var(--mark);
    color: var(--mark-ink);
  }

  li.on button.sql-pick .sql-type,
  li.on button.sql-pick .sql-count {
    color: var(--mark-ink);
  }

  .sql-pick b {
    overflow-wrap: anywhere;
  }

  .sql-type,
  .sql-count {
    font-family: var(--mono);
    font-size: 10px;
    text-transform: uppercase;
    color: var(--ink-2);
  }

  .sql-count {
    text-align: right;
  }

  .sql-other .sql-pick {
    min-height: 0;
  }

  details {
    padding: 0 6px 6px 80px;
  }

  summary {
    font-family: var(--mono);
    font-size: 10px;
    color: var(--ink-2);
    cursor: pointer;
    padding: 4px 0;
  }

  details pre {
    font-size: 12px;
    background: var(--sunk);
    padding: 8px 10px;
    margin: 4px 0 0;
  }

  .sql-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px 12px;
  }

  .sql-pager,
  .sql-out {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .sql-out {
    margin-left: auto;
  }

  .sql-out .btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .sql-range {
    font-family: var(--mono);
    font-size: 12px;
    min-width: 13ch;
    text-align: center;
  }

  .sql-code {
    font-family: var(--mono);
    font-size: 16px;
    line-height: 1.5;
    resize: vertical;
  }

  .sql-status .note {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    font-family: var(--mono);
    font-size: 12px;
  }

  .sql-status .error {
    margin-top: 8px;
    font-family: var(--mono);
    font-size: 13px;
    overflow-wrap: anywhere;
  }

  .sql-dirty {
    display: block;
  }

  @media (max-width: 520px) {
    details {
      padding-left: 6px;
    }
  }
</style>
