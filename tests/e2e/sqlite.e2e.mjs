// F-914 Open a database: the sample shop (tables, a view, indexes, a BLOB, a number past 2^53),
// browsed a page at a time and sorted; SQL run with Ctrl/Cmd + Enter, several statements, errors in
// SQLite's words, a runaway query stopped; CSV (the shared separator) and JSON out, ready before the
// tap and on into the next tool; the database saved with its changes (and refused while a
// transaction is open); an empty one; a file that isn't one; German. Settings go in before the page
// loads: a reload after the worker started trips WebKit's COEP check on Vite's dev server.

import initSqlJs from 'sql.js';
import { longNamed, phoneTests } from './preview.mjs';

const decode = (bytes) => new TextDecoder().decode(bytes);
const SQL = await initSqlJs();
const reopen = (bytes) => new SQL.Database(bytes);
const range = (page) => page.locator('.sql-range').innerText();
const run = async (page, sql, label = 'SQL to run') => {
  const box = page.getByLabel(label, { exact: true });
  await box.fill(sql);
  await box.press(process.platform === 'darwin' ? 'Meta+Enter' : 'Control+Enter');
  await page.locator('.sql-status').waitFor();
  await page.waitForFunction(() => !document.querySelector('.sql-run .btn.ink')?.disabled || !document.querySelector('.sql-run textarea')?.value.trim());
};
const settings = (page, value) => page.addInitScript((v) => localStorage.setItem('fundus:shared', v), JSON.stringify(value));

export default {
  async 'the sample: tables, a view and indexes, counted, with their CREATE statements'({ open, drop, page, sees, assert }) {
    await open('/open-a-database');
    await drop('dev-shop.sqlite');
    await sees('5 tables, 1 view, 2 indexes');
    const picks = await page.locator('.sql-things li').allInnerTexts();
    assert.deepEqual(
      picks.map((t) => t.replace(/\s+/g, ' ').replace(/ CREATE$/, '').trim()),
      ['TABLE customers 250 ROWS', 'TABLE delivery notes 2 ROWS', 'TABLE orders 1200 ROWS', 'TABLE products 12 ROWS', 'TABLE returns 0 ROWS', 'VIEW order_totals 249 ROWS', 'INDEX idx_orders_customer ON ORDERS', 'INDEX idx_orders_date ON ORDERS'],
    );
    await page.locator('.sql-things li', { hasText: 'orders' }).first().locator('summary').click();
    await sees('REFERENCES customers(id)');
    // The first table is browsed: 100 rows of 250.
    assert.equal(await page.getByRole('button', { name: 'Browse customers' }).getAttribute('aria-pressed'), 'true');
    assert.equal(await range(page), '1–100 of 250');
    assert.equal(await page.locator('.sql-browse tbody tr').count(), 100);
  },

  async 'a page at a time, sorted by a column'({ open, drop, page, assert }) {
    await open('/open-a-database');
    await drop('dev-shop.sqlite');
    await page.locator('.sql-browse tbody tr').first().waitFor();
    await page.getByRole('button', { name: 'Next page' }).click();
    await page.waitForFunction(() => document.querySelector('.sql-browse tbody td')?.textContent === '101');
    assert.equal(await range(page), '101–200 of 250');
    await page.getByRole('button', { name: 'Next page' }).click();
    await page.waitForFunction(() => document.querySelectorAll('.sql-browse tbody tr').length === 50);
    assert.equal(await range(page), '201–250 of 250');
    assert.equal(await page.getByRole('button', { name: 'Next page' }).isDisabled(), true);
    // Sorting starts again at the first page: Berlin first, then Nürnberg first.
    const city = () => page.locator('.sql-browse tbody tr').first().locator('td').nth(4).innerText();
    await page.getByRole('button', { name: 'Sort by city' }).click();
    await page.waitForFunction(() => document.querySelector('.sql-browse th[aria-sort="ascending"]'));
    assert.equal(await range(page), '1–100 of 250');
    await page.waitForFunction(() => document.querySelector('.sql-browse tbody tr td:nth-child(5)')?.textContent === 'Berlin');
    await page.getByRole('button', { name: 'Sort by city' }).click();
    await page.waitForFunction(() => document.querySelector('.sql-browse tbody tr td:nth-child(5)')?.textContent === 'Nürnberg');
    assert.equal(await city(page), 'Nürnberg');
    assert.equal(await page.locator('.sql-browse th[aria-sort="descending"]').count(), 1);
  },

  async 'a BLOB, NULL and a number past 2^53, exact'({ open, drop, page, assert }) {
    await open('/open-a-database');
    await drop('dev-shop.sqlite');
    await page.getByRole('button', { name: 'Browse products' }).click();
    await page.waitForFunction(() => document.querySelector('.sql-browse th:nth-child(5)')?.textContent.includes('barcode'));
    const first = await page.locator('.sql-browse tbody tr').first().locator('td').allInnerTexts();
    assert.deepEqual(first.slice(1, 2), ['1']);
    assert.equal(first[4], '9007199254740993');
    assert.equal(first[5], 'BLOB · 79 B · PNG');
    const third = await page.locator('.sql-browse tbody tr').nth(2).locator('td').allInnerTexts();
    assert.equal(third[5], 'NULL');
  },

  async 'SQL: a query, several statements, an error, the schema after a change'({ open, drop, page, sees, assert }) {
    await open('/open-a-database');
    await drop('dev-shop.sqlite');
    await page.locator('.sql-browse tbody tr').first().waitFor();
    await run(page, 'SELECT city, count(*) AS n FROM customers GROUP BY city ORDER BY n DESC, city');
    assert.deepEqual(await page.locator('.sql-run thead th').allInnerTexts(), ['#', 'city', 'n']);
    const counts = await page.locator('.sql-run tbody tr td:nth-child(3)').allInnerTexts();
    assert.equal(counts.length, 8);
    assert.equal(counts.reduce((s, n) => s + Number(n), 0), 250);
    await sees('8 rows');
    await sees('0 changed');

    await run(page, 'SELEC 1');
    await sees('Statement 1: near "SELEC": syntax error');

    await run(page, "UPDATE products SET price = price * 2 WHERE id <= 3;\nCREATE TABLE tags (id INTEGER PRIMARY KEY, name TEXT);\nINSERT INTO tags (name) VALUES ('new'), ('sale');\nSELECT count(*) AS products FROM products");
    await sees('4 statements');
    await sees('5 changed');
    await sees('Changed here. Save the database to keep it');
    await page.getByRole('button', { name: 'Browse tags' }).waitFor();
    await sees('6 tables, 1 view, 2 indexes');
    // An error stops the run; what ran before it stays.
    await run(page, "INSERT INTO tags (name) VALUES ('one'); INSERT INTO nope VALUES (1); INSERT INTO tags (name) VALUES ('never')");
    await sees('Statement 2: no such table: nope');
    await page.getByRole('button', { name: 'Browse tags' }).click();
    await page.waitForFunction(() => document.querySelector('.sql-range')?.textContent === '1–3 of 3');
  },

  async 'CSV with the shared separator, JSON exact, a result out, ready before the tap'({ open, drop, page, assert, save, choose }) {
    await settings(page, { csv: 'semicolon' });
    await open('/open-a-database');
    await drop('dev-shop.sqlite');
    await page.locator('.sql-browse tbody tr').first().waitFor();
    // The table shown, made as soon as it's chosen: Save names it.
    await page.getByRole('button', { name: 'Save customers.csv' }).waitFor();
    const csv = await save();
    assert.equal(csv.name, 'customers.csv');
    const lines = decode(csv.bytes).trimEnd().split('\n');
    assert.equal(lines.length, 251);
    assert.equal(lines[0], 'id;name;email;city;joined');
    assert.ok(decode(csv.bytes).includes('Größe') || decode(csv.bytes).includes('Müller'));

    await page.getByRole('button', { name: 'Browse products' }).click();
    await page.waitForFunction(() => document.querySelector('.sql-browse h2')?.textContent.startsWith('products'));
    await choose('Format', 'JSON');
    assert.equal(await page.getByRole('radiogroup', { name: 'Separator' }).count(), 0, 'no separator for JSON');
    await page.getByRole('button', { name: 'Save products.json' }).waitFor();
    const json = decode((await save()).bytes);
    assert.match(json, /"barcode": 9007199254740993,/, 'the digits as they are, no rounding');
    const parsed = JSON.parse(json);
    assert.equal(parsed.length, 12);
    assert.equal(parsed[0].picture.slice(0, 12), 'iVBORw0KGgoA');
    assert.equal(parsed[2].picture, null);

    // A query's result is what goes out next.
    await run(page, "SELECT name, quantity, note FROM orders JOIN products ON products.id = product_id WHERE note IS NOT NULL ORDER BY orders.id LIMIT 3");
    assert.equal(await page.getByRole('radiogroup', { name: 'Export' }).getByRole('radio', { name: 'Result', exact: true }).getAttribute('aria-checked'), 'true');
    await choose('Format', 'CSV');
    await page.getByRole('button', { name: 'Save result.csv' }).waitFor();
    const result = await save();
    assert.equal(result.name, 'result.csv');
    const rows = decode(result.bytes).trimEnd().split('\n');
    assert.equal(rows[0], 'name;quantity;note');
    assert.equal(rows.length, 4);
    assert.match(rows[1], /;"Leave at the door; ""fragile"""$/);
    // Browsing a table takes the export back to it.
    await page.getByRole('button', { name: 'Browse customers' }).click();
    await page.getByRole('button', { name: 'Save customers.csv' }).waitFor();
  },

  async 'the export goes on to CSV & Excel'({ open, drop, page, sees, assert }) {
    await open('/open-a-database');
    await drop('dev-shop.sqlite');
    await page.getByRole('button', { name: 'Save customers.csv' }).waitFor();
    const next = page.getByRole('navigation', { name: 'Go on with the result' });
    await next.getByRole('link', { name: /CSV & Excel/ }).click();
    await page.waitForSelector('main[data-tool="csv"][data-ready]');
    await sees('customers.csv');
    assert.ok(await page.getByText('Müller').first().isVisible() || (await page.getByText('Berlin').count()) > 0);
  },

  async 'a big table is made only when asked'({ open, page, save, assert }) {
    await open('/open-a-database');
    await page.getByRole('button', { name: 'Start an empty database' }).click();
    await run(page, 'CREATE TABLE big AS WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c LIMIT 100001) SELECT x FROM c');
    await page.getByRole('button', { name: 'Browse big' }).click();
    await page.waitForFunction(() => document.querySelector('.sql-range')?.textContent.endsWith('of 100,001'));
    assert.equal(await page.locator('button.save').isDisabled(), true, 'nothing made yet');
    await page.getByRole('button', { name: 'Make big.csv' }).click();
    const file = await save();
    assert.equal(file.name, 'big.csv');
    assert.equal(decode(file.bytes).trimEnd().split('\n').length, 100_002);
  },

  async 'saved with its changes; not while a transaction is open'({ open, drop, page, sees, assert, save }) {
    await open('/open-a-database');
    await drop('dev-shop.sqlite');
    await page.locator('.sql-browse tbody tr').first().waitFor();
    await run(page, 'BEGIN; DELETE FROM orders WHERE id > 1000');
    await page.getByRole('button', { name: 'Save database' }).click();
    await sees('A transaction is open: run COMMIT or ROLLBACK first');
    await run(page, 'COMMIT');
    const got = new Promise((resolve) => page.once('download', async (d) => resolve({ name: d.suggestedFilename(), bytes: new Uint8Array(await (await import('node:fs/promises')).readFile(await d.path())) })));
    await page.getByRole('button', { name: 'Save database' }).click();
    const file = await got;
    void save;
    assert.equal(file.name, 'dev-shop-edited.sqlite');
    assert.equal(decode(file.bytes.slice(0, 15)), 'SQLite format 3');
    const db = reopen(file.bytes);
    assert.equal(db.exec('SELECT count(*) FROM orders')[0].values[0][0], 1000);
    assert.equal(db.exec('SELECT count(*) FROM customers')[0].values[0][0], 250);
    assert.equal(db.exec("SELECT count(*) FROM sqlite_master WHERE type = 'index' AND name NOT LIKE 'sqlite%'")[0].values[0][0], 2);
    assert.equal(db.exec('PRAGMA integrity_check')[0].values[0][0], 'ok');
    db.close();
  },

  async 'an empty database, made with SQL and saved'({ open, page, sees, assert }) {
    await open('/open-a-database');
    await page.getByRole('button', { name: 'Start an empty database' }).click();
    await sees('No tables yet');
    await run(page, "CREATE TABLE notes (id INTEGER PRIMARY KEY, text TEXT NOT NULL);\nINSERT INTO notes (text) VALUES ('first'), ('zweite Notiz: Größe');");
    await page.getByRole('button', { name: 'Browse notes' }).waitFor();
    await page.waitForFunction(() => document.querySelector('.sql-range')?.textContent === '1–2 of 2');
    const got = new Promise((resolve) => page.once('download', async (d) => resolve({ name: d.suggestedFilename(), bytes: new Uint8Array(await (await import('node:fs/promises')).readFile(await d.path())) })));
    await page.getByRole('button', { name: 'Save database' }).click();
    const file = await got;
    assert.equal(file.name, 'database.sqlite');
    const db = reopen(file.bytes);
    assert.deepEqual(db.exec('SELECT text FROM notes ORDER BY id')[0].values, [['first'], ['zweite Notiz: Größe']]);
    db.close();
  },

  async 'a runaway query is stopped; the file opens again as it was'({ open, drop, page, sees, assert }) {
    await open('/open-a-database');
    await drop('dev-shop.sqlite');
    await page.locator('.sql-browse tbody tr').first().waitFor();
    await run(page, 'DELETE FROM returns; CREATE TABLE gone (x)');
    await page.getByRole('button', { name: 'Browse gone' }).waitFor();
    const box = page.getByLabel('SQL to run', { exact: true });
    await box.fill('WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c) SELECT count(*) FROM c');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await page.getByRole('button', { name: 'Cancel' }).click({ timeout: 10_000 });
    await sees('Stopped. The database is back as it was opened');
    await sees('5 tables, 1 view, 2 indexes');
    assert.equal(await page.getByRole('button', { name: 'Browse gone' }).count(), 0);
    assert.equal(await box.inputValue(), 'WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c) SELECT count(*) FROM c', 'the SQL stays');
    // And it works again.
    await run(page, 'SELECT count(*) AS n FROM orders');
    assert.equal(await page.locator('.sql-run tbody td').nth(1).innerText(), '1200');
  },

  async 'a file that isn’t a database says so'({ open, drop, sees, page, assert }) {
    await open('/open-a-database');
    await drop('dev-not.sqlite');
    await sees('dev-not.sqlite isn’t a SQLite database (file is not a database).');
    assert.equal(await page.locator('.sql-things').count(), 0);
  },

  async 'the WebAssembly is our own file, loaded when a database opens'({ open, drop, page, assert, sees }) {
    const wasm = [];
    page.on('request', (r) => {
      if (r.url().includes('.wasm')) wasm.push(new URL(r.url()));
    });
    await open('/open-a-database');
    assert.equal(wasm.length, 0, 'nothing before a database opens');
    await drop('dev-shop.sqlite');
    await sees('5 tables');
    assert.ok(wasm.length >= 1 && wasm.every((u) => u.origin === new URL(page.url()).origin && /sql-wasm-browser.*\.wasm$/.test(u.pathname)), wasm.map(String).join(', '));
  },

  async 'a database dropped on the home opens here'({ open, page, drop, sees }) {
    await settings(page, { dev: true });
    await open('/');
    await drop('dev-shop.sqlite');
    await page.getByRole('link', { name: /Open a database/ }).first().click();
    await page.waitForSelector('main[data-ready]');
    await sees('5 tables, 1 view, 2 indexes');
  },

  async 'in German'({ open, page, drop, sees }) {
    await page.addInitScript(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await open('/open-a-database');
    await sees('SQLite-Datenbank hier ablegen');
    await drop('dev-shop.sqlite');
    await sees('5 Tabellen, 1 View, 2 Indizes');
    await sees('1–100 von 250');
    await run(page, 'SELEC', 'Auszuführendes SQL');
    await sees('Anweisung 1:');
  },

  async 'looks'({ open, drop, page, shot }) {
    await open('/open-a-database');
    await shot('empty-390', 390);
    await drop('dev-shop.sqlite');
    await page.locator('.sql-browse tbody tr').first().waitFor();
    await run(page, 'SELECT city, count(*) AS customers FROM customers GROUP BY city ORDER BY 2 DESC');
    await shot('shop-390', 390);
    await shot('shop-1280', 1280);
  },

  async 'fits a phone'({ open, drop, page, fitsPhone }) {
    await open('/open-a-database');
    await drop('dev-shop.sqlite');
    await page.locator('.sql-browse tbody tr').first().waitFor();
    await run(page, 'SELECT * FROM orders LIMIT 20');
    await fitsPhone();
  },

  ...phoneTests('a long German file name fits a phone', async (t) => {
    await t.open('/open-a-database');
    await t.page.locator('input[type=file]').first().setInputFiles([await longNamed(t, 'dev-shop.sqlite', 'sqlite', 'application/vnd.sqlite3')]);
    await t.page.locator('.sql-browse tbody tr').first().waitFor();
    await t.fitsPhone();
  }),
};
