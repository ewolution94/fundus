// F-918 Test data: people made in the page (a seed gives the same ones, blank new ones), the three
// countries' phone ranges, e-mail domains and test IBANs in what's saved, the fields by switches
// (kept), CSV with the shared separator, JSON and SQL, 10,000 rows, Copy, German.

const decode = (bytes) => new TextDecoder().decode(bytes);
const firstRow = (page) => page.locator('table.rows tbody tr').first().innerText();

/** An IBAN passes when its rearranged digits leave 1 (ISO 13616). */
function ibanValid(iban) {
  const moved = iban.slice(4) + iban.slice(0, 4);
  const digits = [...moved].map((ch) => (/\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55))).join('');
  let r = 0;
  for (const ch of digits) r = (r * 10 + Number(ch)) % 97;
  return r === 1;
}

export default {
  async 'a hundred people by default, new ones on a tap, the same ones for a seed'({ open, fill, assert, page, sees }) {
    await open('/test-data');
    await sees('First 20 of 100');
    assert.equal(await page.locator('table.rows tbody tr').count(), 20);
    const before = await firstRow(page);
    await page.getByRole('button', { name: 'New people' }).click();
    assert.notEqual(await firstRow(page), before);
    await fill('Seed', 'fundus');
    await sees('The same seed gives the same people.');
    const seeded = await firstRow(page);
    await fill('Seed', 'other');
    assert.notEqual(await firstRow(page), seeded);
    await fill('Seed', 'fundus');
    assert.equal(await firstRow(page), seeded);
    assert.equal(await page.getByRole('button', { name: 'New people' }).isDisabled(), true, 'a seed fixes them');
  },

  async 'Germany as CSV: the shared separator, Berlin numbers, example domains, IBANs that pass'({ open, fill, choose, save, assert, page }) {
    await open('/test-data');
    await page.evaluate(() => localStorage.setItem('fundus:shared', JSON.stringify({ csv: 'semicolon' })));
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    await choose('Country', 'Germany');
    await fill('Seed', 'csv');
    await page.getByLabel('How many', { exact: true }).fill('250');
    const saved = await save();
    assert.equal(saved.name, 'people.csv');
    const lines = decode(saved.bytes).trimEnd().split('\n');
    assert.equal(lines.length, 251);
    assert.equal(lines[0], 'id;first_name;last_name;email;phone;street;house_number;postcode;city;birthday;username;uuid;company;iban');
    for (const line of lines.slice(1)) {
      const cols = line.split(';');
      assert.equal(cols.length, 14, line);
      assert.match(cols[3], /^[a-z0-9.]+@example\.(com|org|net)$/);
      assert.match(cols[4], /^030 0\d{7}$/);
      assert.match(cols[7], /^\d{5}$/);
      assert.match(cols[13], /^DE\d{2}0\d{17}$/);
      assert.ok(ibanValid(cols[13]), cols[13]);
    }
    // The separator is the shared one: switched here, it's switched for every CSV tool.
    await choose('Separator', 'Comma ,');
    await page.getByText('Every tool that writes a CSV now uses commas').waitFor();
    assert.ok(decode((await save()).bytes).startsWith('id,first_name,'));
    assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('fundus:shared'))).csv, 'comma');
  },

  async 'the UK and the US: drama numbers and 555-01xx'({ open, fill, choose, save, assert, page, sees }) {
    await open('/test-data');
    await fill('Seed', 'abroad');
    await choose('Format', 'JSON');
    await choose('Country', 'UK');
    await sees('Ofcom’s numbers for drama');
    let rows = JSON.parse(decode((await save()).bytes));
    assert.equal(rows.length, 100);
    for (const r of rows) {
      assert.match(r.phone, /^07700 900\d{3}$|^020 7946 0\d{3}$/);
      assert.match(r.postcode, /^[A-Z]{1,2}\d{1,2} \d[A-Z]{2}$/);
    }
    await choose('Country', 'US');
    await sees('555-0100 to 555-0199');
    rows = JSON.parse(decode((await save()).bytes));
    for (const r of rows) {
      assert.match(r.phone, /^\(\d{3}\) 555-01\d{2}$/);
      assert.match(r.city, /, [A-Z]{2}$/);
      assert.ok(ibanValid(r.iban));
    }
    assert.equal(typeof rows[0].id, 'number');
  },

  async 'fields by switches, kept for next time; ages kept too'({ open, check, assert, page, save, fill }) {
    await open('/test-data');
    for (const f of ['Phone', 'Street', 'House number', 'Postcode', 'City', 'Username', 'UUID', 'Company', 'IBAN']) await check(f, false);
    await fill('Seed', 'ages');
    await page.getByLabel('From age', { exact: true }).fill('30');
    await page.getByLabel('To age', { exact: true }).fill('31');
    const csv = decode((await save()).bytes);
    const lines = csv.trimEnd().split('\n');
    const sep = lines[0].includes(';') ? ';' : ',';
    assert.equal(lines[0], ['id', 'first_name', 'last_name', 'email', 'birthday'].join(sep));
    const now = new Date();
    for (const line of lines.slice(1)) {
      const born = new Date(`${line.split(sep)[4]}T00:00:00Z`);
      const age = (now - born) / (365.2425 * 864e5);
      assert.ok(age >= 29.99 && age < 32.01, `${line}: ${age}`);
    }
    assert.deepEqual(await page.locator('table.rows th').allInnerTexts(), ['ID', 'FIRST_NAME', 'LAST_NAME', 'EMAIL', 'BIRTHDAY']);
    await page.waitForTimeout(100);
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await page.getByRole('switch', { name: 'IBAN', exact: true }).getAttribute('aria-checked'), 'false');
    assert.equal(await page.getByRole('switch', { name: 'E-mail', exact: true }).getAttribute('aria-checked'), 'true');
    assert.equal(await page.getByLabel('From age', { exact: true }).inputValue(), '30');
    assert.equal(await page.getByLabel('Seed', { exact: true }).inputValue(), '', 'the seed isn’t kept');
    for (const f of ['Number', 'First name', 'Last name', 'E-mail', 'Birthday']) await check(f, false);
    await page.getByText('Switch on at least one field.').waitFor();
    assert.equal(await page.locator('button.save').count(), 0);
  },

  async 'SQL INSERTs with a table name, quotes doubled'({ open, fill, choose, save, assert, page }) {
    await open('/test-data');
    await choose('Format', 'SQL');
    await choose('Country', 'UK');
    await fill('Seed', 'sql');
    await page.getByLabel('Table', { exact: true }).fill('Test Customers');
    await page.getByText('INSERT INTO test_customers …').waitFor();
    const saved = await save();
    assert.equal(saved.name, 'test_customers.sql');
    const lines = decode(saved.bytes).trimEnd().split('\n');
    assert.equal(lines.length, 100);
    for (const line of lines) assert.match(line, /^INSERT INTO test_customers \(id, first_name, last_name, email, phone, street, house_number, postcode, city, birthday, username, uuid, company, iban\) VALUES \(\d+, '.*'\);$/);
    // An apostrophe (O'Connor, St John’s Road) never ends a text early.
    for (const line of lines) {
      const body = line.slice(line.indexOf('VALUES (') + 8, -2);
      assert.equal((body.replace(/''/g, '').match(/'/g) ?? []).length % 2, 0, line);
    }
  },

  async 'ten thousand rows, and Copy'({ open, fill, assert, page, sees, clipboard, engine, save }) {
    await open('/test-data');
    await page.getByLabel('How many', { exact: true }).fill('25000');
    await sees('From 1 to 10,000: making 10,000.');
    await sees('First 20 of 10,000');
    const saved = await save();
    assert.equal(decode(saved.bytes).trimEnd().split('\n').length, 10001);
    await fill('How many', '3');
    await page.getByRole('button', { name: 'Copy all' }).click();
    if (engine === 'chromium') assert.equal((await clipboard()).trimEnd().split('\n').length, 4);
  },

  async 'numbers written with the shared decimal mark'({ open, page, sees }) {
    await page.addInitScript(() => localStorage.setItem('fundus:shared', JSON.stringify({ decimal: 'comma' })));
    await open('/test-data');
    await page.getByLabel('How many', { exact: true }).fill('25000');
    await sees('From 1 to 10.000: making 10.000.');
    await sees('First 20 of 10.000');
  },

  async 'in German'({ open, page, sees, choose }) {
    await open('/test-data');
    await page.evaluate(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    await sees('Die ersten 20 von 100');
    await choose('Land', 'Deutschland');
    await sees('Berliner Nummern (030)');
    await sees('Bankleitzahl beginnt mit 0');
  },

  async 'looks'({ open, fill, page, shot, choose }) {
    await open('/test-data');
    await fill('Seed', 'looks');
    await shot('csv-390', 390);
    await shot('csv-1280', 1280);
    await choose('Format', 'SQL');
    await shot('sql-390', 390);
    await page.getByRole('radio', { name: 'CSV' }).waitFor();
  },

  async 'fits a phone'({ open, fill, page, fitsPhone }) {
    await open('/test-data');
    await fill('Seed', 'x'.repeat(200));
    await page.getByLabel('How many', { exact: true }).fill('10000');
    await fitsPhone();
  },
};
