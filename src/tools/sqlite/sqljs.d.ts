// sql.js ships no types: the part of its API this tool uses (sql.js 1.16, https://sql.js.org).

declare module 'sql.js' {
  export type SqlValue = number | string | Uint8Array | bigint | null;
  export type BindParams = SqlValue[] | Record<string, SqlValue> | null;

  export interface Statement {
    bind(values?: BindParams): boolean;
    step(): boolean;
    get(params?: BindParams | null, config?: { useBigInt?: boolean }): SqlValue[];
    getColumnNames(): string[];
    getSQL(): string;
    reset(): void;
    free(): boolean;
  }

  export interface StatementIterator extends Iterator<Statement>, Iterable<Statement> {
    getRemainingSQL(): string;
  }

  export interface QueryExecResult {
    columns: string[];
    values: SqlValue[][];
  }

  export interface Database {
    /** The sqlite3* pointer, for the C functions the module exports. */
    db: number;
    run(sql: string, params?: BindParams): Database;
    exec(sql: string, params?: BindParams): QueryExecResult[];
    prepare(sql: string, params?: BindParams): Statement;
    iterateStatements(sql: string): StatementIterator;
    getRowsModified(): number;
    export(): Uint8Array;
    close(): void;
  }

  export interface SqlJsStatic {
    Database: new (data?: ArrayLike<number> | Buffer | null) => Database;
    _sqlite3_backup_init(dest: number, destName: number, source: number, sourceName: number): number;
    _sqlite3_backup_step(backup: number, pages: number): number;
    _sqlite3_backup_finish(backup: number): number;
    stringToNewUTF8(text: string): number;
    _free(pointer: number): void;
  }

  export interface Config {
    locateFile?: (file: string) => string;
    wasmBinary?: ArrayBuffer | Uint8Array;
  }

  export default function initSqlJs(config?: Config): Promise<SqlJsStatic>;
}
