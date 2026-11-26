// The database lives here, away from the page: a big file opens, a slow query runs, and the page
// stays free (and can stop a query that never ends by ending the worker). sql.js's WebAssembly is
// our own hashed asset (Vite's ?url), fetched from our origin when the tool opens. Changes stay in
// this worker's memory until the database is saved.

import initSqlJs, { type Database } from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import type { Separator } from '../../lib/csv.ts';
import { all, backup, page, problemOpening, quote, run, schema, toCsv, toJson, type PageOf, type Ran, type Row } from './sqlite.ts';

export type Job =
  | { op: 'open'; bytes: ArrayBuffer | null }
  | { op: 'schema' }
  | { op: 'page'; page: PageOf }
  | { op: 'run'; sql: string }
  | { op: 'export'; table: string | null; format: 'csv' | 'json'; sep: Separator }
  | { op: 'save' }
  | { op: 'close' };

export type Reply = { id: number; ok: true; value: unknown } | { id: number; ok: false; message: string };

const ready = initSqlJs({ locateFile: () => wasmUrl });
let db: Database | null = null;
/** The last result's rows, for its export. */
let kept: { columns: string[]; rows: Row[] } | null = null;

const scope = globalThis as unknown as { postMessage(message: Reply, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent<Job & { id: number }>) => void) | null };

async function handle(job: Job): Promise<[unknown, Transferable[]?]> {
  const SQL = await ready;
  if (job.op === 'open') {
    db?.close();
    kept = null;
    db = new SQL.Database(job.bytes ? new Uint8Array(job.bytes) : null);
    const problem = problemOpening(db);
    if (problem) {
      db.close();
      db = null;
      return [{ problem }];
    }
    return [{ problem: null, schema: schema(db) }];
  }
  if (job.op === 'close') {
    db?.close();
    db = null;
    kept = null;
    return [null];
  }
  if (!db) throw new Error('no database open');
  if (job.op === 'schema') return [schema(db)];
  if (job.op === 'page') return [page(db, job.page)];
  if (job.op === 'run') {
    const ran: Ran = run(db, job.sql);
    kept = ran.result ? { columns: ran.result.columns, rows: ran.kept } : null;
    return [{ ...ran, kept: undefined, schema: schema(db) }];
  }
  if (job.op === 'export') {
    const data = job.table === null ? kept : all(db, `SELECT * FROM ${quote(job.table)}`);
    if (!data) throw new Error('nothing to export');
    return [job.format === 'json' ? toJson(data.columns, data.rows) : toCsv(data.columns, data.rows, job.sep)];
  }
  const bytes = backup(SQL, db);
  if (bytes === 'busy') return [{ busy: true }];
  return [{ busy: false, bytes }, [bytes.buffer]];
}

scope.onmessage = (e) => {
  const { id, ...job } = e.data;
  handle(job as Job).then(
    ([value, transfer]) => scope.postMessage({ id, ok: true, value }, transfer ?? []),
    (error) => scope.postMessage({ id, ok: false, message: (error as Error)?.message ?? String(error) }),
  );
};
