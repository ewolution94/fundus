// Open a database: what the tool asks of SQLite (sql.js), with no DOM: the schema with row counts,
// a page of a table sorted by a column, SQL run statement by statement, the values as text, CSV and
// JSON, and the whole database written out. The worker (sqlite.worker.ts) holds the database and
// calls these; the tests run them in node on sql.js's node build.

import type { Database, SqlJsStatic, SqlValue, Statement } from 'sql.js';
import { writeCsv, type Separator } from '../../lib/csv.ts';

/** Rows a page of a table shows. */
export const PAGE = 100;
/** Rows of a result sent to the page to show. */
export const SHOW = 500;
/** Rows of a result kept for its export. */
export const KEEP = 100_000;

/** A value as the page gets it: integers past 2^53 stay exact as BigInt. */
export type Value = SqlValue;
export type Row = Value[];

/** "name" for SQL, quotes inside doubled. */
export const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;

/** The first 16 bytes of every SQLite 3 file. */
export function isSqlite(head: Uint8Array): boolean {
  const magic = 'SQLite format 3\0';
  if (head.length < 16) return false;
  for (let i = 0; i < 16; i++) if (head[i] !== magic.charCodeAt(i)) return false;
  return true;
}

/** An integer within JavaScript's exact range as a number; past it, a BigInt. */
const norm = (v: SqlValue): Value => (typeof v === 'bigint' && v <= BigInt(Number.MAX_SAFE_INTEGER) && v >= BigInt(Number.MIN_SAFE_INTEGER) ? Number(v) : v);

function rowOf(stmt: Statement): Row {
  return stmt.get(null, { useBigInt: true }).map(norm);
}

/** Every row a query gives, as arrays. */
export function all(db: Database, sql: string, params: SqlValue[] = []): { columns: string[]; rows: Row[] } {
  const stmt = db.prepare(sql);
  try {
    if (params.length) stmt.bind(params);
    const rows: Row[] = [];
    while (stmt.step()) rows.push(rowOf(stmt));
    return { columns: stmt.getColumnNames(), rows };
  } finally {
    stmt.free();
  }
}

/** null when the bytes open as a database; SQLite's own words when they don't. */
export function problemOpening(db: Database): string | null {
  try {
    db.exec('SELECT count(*) FROM sqlite_master');
    return null;
  } catch (error) {
    return (error as Error).message;
  }
}

export interface Column {
  name: string;
  type: string;
  pk: boolean;
  notNull: boolean;
}

export interface Thing {
  type: 'table' | 'view' | 'index' | 'trigger';
  name: string;
  /** The table an index or trigger belongs to. */
  table: string;
  /** The CREATE statement (null for an index SQLite made itself). */
  sql: string | null;
  /** Rows in a table or view; null for the rest, or when counting failed (a view on a missing table). */
  rows: number | null;
  columns: Column[];
  /** A table with a rowid, so a sorted page has a tiebreak. */
  rowid: boolean;
}

const ORDER: Record<string, number> = { table: 0, view: 1, index: 2, trigger: 3 };

/** Tables, views, indexes and triggers, SQLite's own left out; rows counted, columns read. */
export function schema(db: Database): Thing[] {
  const { rows } = all(db, "SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite\\_%' ESCAPE '\\'");
  const things: Thing[] = rows.map(([type, name, table, sql]) => {
    const t = String(type) as Thing['type'];
    const s = sql === null ? null : String(sql);
    const browsable = t === 'table' || t === 'view';
    let count: number | null = null;
    let columns: Column[] = [];
    if (browsable) {
      try {
        count = Number(all(db, `SELECT count(*) FROM ${quote(String(name))}`).rows[0][0]);
      } catch {
        count = null;
      }
      try {
        columns = all(db, 'SELECT name, type, pk, "notnull" FROM pragma_table_info(?)', [String(name)]).rows.map(([n, ty, pk, nn]) => ({ name: String(n), type: String(ty ?? ''), pk: Number(pk) > 0, notNull: Number(nn) === 1 }));
      } catch {
        columns = [];
      }
    }
    const rowid = t === 'table' && !!s && !/\)\s*(strict\s*,\s*)?without\s+rowid/i.test(s) && !/^\s*create\s+virtual/i.test(s);
    return { type: t, name: String(name), table: String(table), sql: s, rows: count, columns, rowid };
  });
  return things.sort((a, b) => ORDER[a.type] - ORDER[b.type] || a.name.localeCompare(b.name, 'en'));
}

export interface PageOf {
  name: string;
  offset: number;
  sort: string | null;
  desc: boolean;
  rowid: boolean;
}

/** A page of a table or view: PAGE rows from `offset`, sorted by a column (then the rowid). */
export function page(db: Database, p: PageOf, size = PAGE): { columns: string[]; rows: Row[] } {
  const order = p.sort ? ` ORDER BY ${quote(p.sort)} ${p.desc ? 'DESC' : 'ASC'}${p.rowid ? `, rowid ${p.desc ? 'DESC' : 'ASC'}` : ''}` : '';
  return all(db, `SELECT * FROM ${quote(p.name)}${order} LIMIT ? OFFSET ?`, [size, Math.max(0, p.offset)]);
}

export interface Result {
  columns: string[];
  /** The first rows, to show. */
  rows: Row[];
  /** How many there were. */
  total: number;
}

export interface Ran {
  /** The last statement that gave rows, or null. */
  result: Result | null;
  /** Its rows for an export, up to KEEP. */
  kept: Row[];
  /** Rows inserted, changed or deleted, triggers included. */
  changed: number;
  statements: number;
  ms: number;
  /** SQLite's message, and which statement (1 is the first). */
  error: { message: string; statement: number } | null;
}

/** SQL run as written, statement by statement; it stops at the first error, what ran before stays. */
export function run(db: Database, sql: string, clock: () => number = () => performance.now(), show = SHOW, keep = KEEP): Ran {
  const totalChanges = () => Number(all(db, 'SELECT total_changes()').rows[0][0]);
  const before = totalChanges();
  const started = clock();
  let result: Result | null = null;
  let kept: Row[] = [];
  let statements = 0;
  let error: Ran['error'] = null;
  const it = db.iterateStatements(sql);
  let current: Statement | null = null;
  try {
    for (const stmt of it) {
      current = stmt;
      statements++;
      const columns = stmt.getColumnNames();
      const rows: Row[] = [];
      const keeping: Row[] = [];
      let total = 0;
      while (stmt.step()) {
        total++;
        if (keeping.length < keep) {
          const row = rowOf(stmt);
          keeping.push(row);
          if (rows.length < show) rows.push(row);
        }
      }
      if (columns.length) {
        result = { columns, rows, total };
        kept = keeping;
      }
      current = null;
    }
  } catch (e) {
    // A statement that failed while stepping is the one counted; one that failed to compile isn't yet.
    error = { message: (e as Error).message, statement: current ? statements : statements + 1 };
    try {
      current?.free();
    } catch {
      // Freed already.
    }
  }
  const ms = clock() - started;
  return { result, kept, changed: totalChanges() - before, statements, ms, error };
}

/** Base64 of bytes, for a BLOB in CSV or JSON. */
export function base64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** A value in a CSV cell: NULL empty, a BLOB in base64. */
export function textOf(v: Value): string {
  if (v === null) return '';
  if (v instanceof Uint8Array) return base64(v);
  return String(v);
}

export function toCsv(columns: string[], rows: Row[], sep: Separator): string {
  return writeCsv([columns, ...rows.map((r) => r.map(textOf))], sep, '\n');
}

/** An array of objects; a BigInt as its digits (JSON numbers have no limit), a BLOB in base64. */
export function toJson(columns: string[], rows: Row[]): string {
  const big: string[] = [];
  const body = JSON.stringify(
    rows.map((r) => Object.fromEntries(columns.map((c, i) => [c, r[i]]))),
    (_key, v) => {
      if (typeof v === 'bigint') {
        big.push(v.toString());
        return `\u0000big${big.length - 1}\u0000`;
      }
      if (v instanceof Uint8Array) return base64(v);
      return v;
    },
    2,
  );
  return `${body.replace(/"\\u0000big(\d+)\\u0000"/g, (_, i) => big[Number(i)])}\n`;
}

/** What a BLOB's first bytes say it is. */
export function sniffBlob(b: Uint8Array): string | null {
  const s = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b.length >= 8 && b[0] === 0x89 && s(1, 4) === 'PNG') return 'PNG';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'JPEG';
  if (s(0, 4) === 'GIF8') return 'GIF';
  if (s(0, 4) === 'RIFF' && s(8, 12) === 'WEBP') return 'WebP';
  if (s(0, 5) === '%PDF-') return 'PDF';
  if (s(0, 4) === 'PK\u0003\u0004') return 'ZIP';
  if (isSqlite(b)) return 'SQLite';
  return null;
}

export type Cell = { kind: 'null' | 'num' | 'text' | 'blob'; text: string };

/** A value as a table cell shows it: long texts cut, a BLOB by its size and kind. */
export function cell(v: Value, words: { blob: string } = { blob: 'BLOB' }, max = 160): Cell {
  if (v === null) return { kind: 'null', text: 'NULL' };
  if (typeof v === 'number' || typeof v === 'bigint') return { kind: 'num', text: String(v) };
  if (v instanceof Uint8Array) {
    const kind = sniffBlob(v);
    return { kind: 'blob', text: `${words.blob} · ${v.length} B${kind ? ` · ${kind}` : ''}` };
  }
  const t = String(v);
  return { kind: 'text', text: t.length > max ? `${t.slice(0, max)}…` : t };
}

/**
 * The whole database as a file, by SQLite's backup into a fresh one: unlike `export()`, it leaves
 * the open database as it is (export closes and reopens it, which ends a transaction). 'busy' while
 * a transaction is open.
 */
export function backup(SQL: SqlJsStatic, db: Database): Uint8Array | 'busy' {
  const copy = new SQL.Database();
  const main = SQL.stringToNewUTF8('main');
  try {
    const b = SQL._sqlite3_backup_init(copy.db, main, db.db, main);
    if (!b) throw new Error('backup could not start');
    const rc = SQL._sqlite3_backup_step(b, -1);
    SQL._sqlite3_backup_finish(b);
    // 101 is SQLITE_DONE; 5 and 6 (BUSY, LOCKED) mean a transaction holds it.
    if (rc === 5 || rc === 6) return 'busy';
    if (rc !== 101) throw new Error(`backup stopped (${rc})`);
    return copy.export();
  } finally {
    SQL._free(main);
    copy.close();
  }
}

/** "0.4 ms", "12 ms", "1.3 s". */
export function duration(ms: number): string {
  if (ms < 1) return `${Math.max(0.1, Math.round(ms * 10) / 10)} ms`;
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${Math.round(ms / 100) / 10} s`;
}
