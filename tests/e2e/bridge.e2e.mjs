// F-610 Bridge days: the year from July on, a state's holidays, one list of breaks best first with
// the plan ticked, ticks that change the plan (and the line on top, Copy and the .ics with it), a
// break that overlaps a ticked one stepping aside, the year and the holidays in folds, part-time
// and a partial holiday, the shared week setting, German words, a phone.

const at = (page, iso) => page.clock.setFixedTime(new Date(iso));
/** A break's row by its first and last day. */
const row = (page, start, end) => page.locator(`.breaks li[data-break="${start}/${end}"]`);
/** Ticks or unticks a row (the whole row is its label). */
const tick = async (r, on) => {
  if ((await r.getByRole('checkbox').isChecked()) !== on) await r.locator('label').click();
};

export default {
  async 'Baden-Württemberg in 2026: the plan ticked, ticks that change it, Copy and the .ics'({ page, open, fill, assert, save, shot, text, clipboard, engine }) {
    await at(page, '2026-03-10T10:00:00Z');
    await open('/bridge-days');
    // Until June the year is this one.
    assert.equal(await text('.year output'), '2026');
    await page.getByLabel('State', { exact: true }).selectOption('BW');
    await fill('Leave days to plan', '2');
    const list = page.getByRole('region', { name: 'Breaks' });
    // The planner's choice comes ticked: two four-day breaks for one leave day each.
    await page.waitForFunction(() => document.querySelectorAll('.breaks input:checked').length === 2);
    assert.equal(await text('.sum'), '8 days off for 2 leave days in 2 breaks');
    // One list, best first: the ratio as a chip, never rising down the list.
    assert.equal(await list.locator('li').count(), 12);
    const ratios = (await list.locator('.chip').allInnerTexts()).map((r) => parseFloat(r));
    assert.equal(ratios[0], 4);
    assert.ok(ratios.every((r, i) => i === 0 || ratios[i - 1] >= r), ratios.join(' '));
    // Ascension: Thursday to Sunday, take the Friday; the holiday named short.
    const asc = row(page, '2026-05-14', '2026-05-17');
    const ascText = await asc.innerText();
    assert.match(ascText, /May 14\s*–\s*17/);
    assert.match(ascText, /4 days off/);
    assert.match(ascText, /take May 15 · 1 leave day · Ascension/);
    // Easter's two holidays as one; two runs of leave around New Year and Epiphany.
    assert.match(await row(page, '2026-03-28', '2026-04-06').innerText(), /take Mar 30\s*–\s*Apr 2 · 4 leave days · Easter$/);
    assert.match(await row(page, '2026-01-01', '2026-01-06').innerText(), /take Jan 2, Jan 5 · 2 leave days · New Year, Epiphany$/);

    // Untick everything: the line asks for ticks, and Save waits.
    while (await list.locator('li.on').count()) await tick(list.locator('li.on').first(), false);
    assert.equal(await text('.sum'), 'Tick the breaks you want.');
    assert.ok(await page.locator('button.save').isDisabled());
    // Ascension alone: one leave day left.
    await tick(asc, true);
    assert.equal(await text('.sum'), '4 days off for 1 leave day in 1 break · 1 left');
    // A break that overlaps it steps aside: shown, not tickable, saying which one it meets.
    const aside = list.locator('li.aside').first();
    assert.ok(await aside.getByRole('checkbox').isDisabled());
    assert.match(await aside.innerText(), /overlaps May 14\s*–\s*17/);
    // More than the leave there is: the line says how much more.
    await tick(row(page, '2026-06-04', '2026-06-07'), true);
    await tick(row(page, '2026-01-01', '2026-01-04'), true);
    assert.equal(await text('.sum'), '12 days off for 3 leave days in 3 breaks · 1 more than your 2');
    assert.ok(await page.locator('.rest.over').isVisible());

    // The .ics: an all-day event per run of the ticked leave, in date order.
    const ics = await save();
    assert.equal(ics.name, 'leave-2026-bw.ics');
    const body = new TextDecoder().decode(ics.bytes);
    assert.match(body, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/);
    assert.equal(body.split('BEGIN:VEVENT').length - 1, 3);
    assert.deepEqual([...body.matchAll(/DTSTART;VALUE=DATE:(\d{8})/g)].map((m) => m[1]), ['20260102', '20260515', '20260605']);
    assert.match(body, /DTSTART;VALUE=DATE:20260515\r\nDTEND;VALUE=DATE:20260516\r\nSUMMARY:Leave\r\n/);
    assert.match(body, /DESCRIPTION:4 days off\\, /);
    assert.ok(body.endsWith('END:VCALENDAR\r\n'));
    // The plan as text, the ticked breaks only.
    await page.getByRole('button', { name: 'Copy the plan' }).click();
    if (engine === 'chromium') {
      const copied = await clipboard();
      assert.match(copied, /^Leave 2026 · Baden-Württemberg\n12 days off for 3 leave days\n\n/);
      assert.equal(copied.trim().split('\n').length, 6);
      assert.match(copied, /May 14\s*–\s*17: 4 days off for 1 leave day \(leave May 15\)/);
    }

    // The year folds below, closed; open, it shows the ticked leave under the highlighter.
    assert.equal(await page.locator('table.month').count(), 0);
    await page.getByRole('button', { name: 'The year 2026' }).click();
    assert.equal(await page.locator('table.month').count(), 12);
    for (const iso of ['2026-01-02', '2026-05-15', '2026-06-05']) assert.match(await page.locator(`td[data-iso="${iso}"]`).getAttribute('class'), /leave/, iso);
    assert.match(await page.locator('td[data-iso="2026-05-14"]').getAttribute('class'), /hol/);
    assert.match(await page.locator('td[data-iso="2026-05-16"]').getAttribute('class'), /off/, 'a Saturday');
    assert.match(await page.locator('td[data-iso="2026-06-04"]').getAttribute('class'), /hol/, 'Corpus Christi in BW');
    await tick(asc, false);
    assert.doesNotMatch(await page.locator('td[data-iso="2026-05-15"]').getAttribute('class'), /leave/, 'unticked, gone from the year');
    await tick(asc, true);
    await shot('bw-1280', 1280);
    await shot('bw-390', 390);
  },

  async 'from July on, the next year; the state, the leave, the workdays and the folds are kept'({ page, open, fill, assert, text }) {
    await at(page, '2026-11-26T10:00:00Z');
    await open('/bridge-days');
    assert.equal(await text('.year output'), '2027');
    await page.getByLabel('State', { exact: true }).selectOption('SN');
    await fill('Leave days to plan', '12');
    await page.getByRole('group', { name: 'The days you work' }).getByRole('button', { name: 'Friday' }).click();
    await page.getByRole('button', { name: /^Holidays \(\d+\)$/ }).click();
    await page.getByRole('button', { name: 'The year 2027' }).click();
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await page.getByLabel('State', { exact: true }).inputValue(), 'SN');
    assert.equal(await page.getByLabel('Leave days to plan', { exact: true }).inputValue(), '12');
    assert.equal(await page.getByRole('button', { name: 'Friday' }).getAttribute('aria-pressed'), 'false');
    // Both folds stayed open. Saxony's own: the Day of Repentance, 17 November 2027.
    assert.equal(await page.getByRole('button', { name: 'The year 2027' }).getAttribute('aria-expanded'), 'true');
    await page.getByRole('region', { name: /^Holidays/ }).getByText('Day of Repentance and Prayer').waitFor();
    assert.match(await page.locator('td[data-iso="2027-11-17"]').getAttribute('class'), /hol/);
    // Part-time, Monday to Thursday: every Friday is free.
    assert.match(await page.locator('td[data-iso="2027-01-08"]').getAttribute('class'), /off/);
    // Twelve days, ticked by the planner, all spent or one or two left.
    assert.match(await text('.sum'), /days off for 1[012] leave days in \d+ breaks/);
    await page.getByRole('button', { name: 'Year before' }).click();
    assert.equal(await text('.year output'), '2026');
    assert.equal(await page.getByRole('button', { name: 'The year 2026' }).getAttribute('aria-expanded'), 'true');
  },

  async 'Bavaria: the partial holidays count only when ticked'({ page, open, check, assert }) {
    await at(page, '2026-03-10T10:00:00Z');
    await open('/bridge-days');
    await page.getByLabel('State', { exact: true }).selectOption('BY');
    await page.getByRole('button', { name: 'The year 2026' }).click();
    const assumption = page.locator('td[data-iso="2026-08-15"]');
    assert.match(await assumption.getAttribute('class'), /part/);
    await check('Assumption Day', true);
    assert.match(await assumption.getAttribute('class'), /hol/);
    assert.match(await page.locator('td[data-iso="2026-08-08"]').getAttribute('class'), /part/, 'Augsburg’s, still off');
    await page.getByText('only in the city of Augsburg').first().waitFor();
  },

  async 'leave only in summer, and the US weeks shared with every tool'({ page, open, fill, check, choose, assert, sees }) {
    await at(page, '2026-03-10T10:00:00Z');
    await open('/bridge-days');
    await page.getByLabel('State', { exact: true }).selectOption('NW');
    await fill('Leave days to plan', '1');
    await check('Only part of the year', true);
    await fill('From', '2026-06-01');
    await fill('To', '2026-08-31');
    // From and To, full height, To under From (the slider's class once squeezed them to 44 px).
    const fromBox = await page.getByLabel('From', { exact: true }).boundingBox();
    const toBox = await page.getByLabel('To', { exact: true }).boundingBox();
    assert.ok(toBox.y >= fromBox.y + fromBox.height, 'To under From');
    // The one leave day goes on Corpus Christi's Friday; every break's leave is in the summer.
    await page.waitForFunction(() => document.querySelectorAll('.breaks input:checked').length === 1);
    assert.match(await page.locator('.breaks li.on b').first().innerText(), /Jun 4\s*–\s*7/);
    for (const r of await page.locator('.breaks li').all()) assert.doesNotMatch(await r.locator('small').innerText(), /take (Jan|Feb|Mar|Apr|May|Sep|Oct|Nov|Dec) /);
    // Week numbers sit with the year: ISO puts 1 January 2026 (a Thursday) in week 1, starting
    // Monday. (An American browser starts with US weeks.)
    await page.getByRole('button', { name: 'The year 2026' }).click();
    await choose('Calendar weeks', 'ISO, from Monday');
    const jan = page.locator('table.month').first();
    assert.equal(await jan.locator('tbody tr').first().locator('td.wk').innerText(), '1');
    assert.equal(await jan.locator('thead th').nth(1).innerText(), 'Mo');
    await choose('Calendar weeks', 'US, from Sunday');
    await sees('Every tool now counts US weeks from Sunday');
    assert.equal(await jan.locator('thead th').nth(1).innerText(), 'Su');
    assert.equal(await jan.locator('tbody tr').first().locator('td.wk').innerText(), '1');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fundus:shared')).week), 'us');
  },

  async 'German'({ page, open, fill, assert, sees, shot, text }) {
    await at(page, '2026-03-10T10:00:00Z');
    await page.addInitScript(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await open('/bridge-days');
    await page.getByLabel('Bundesland', { exact: true }).selectOption('BE');
    await fill('Urlaubstage zum Planen', '4');
    await page.waitForFunction(() => document.querySelectorAll('.breaks input:checked').length > 0);
    assert.match(await text('.sum'), /^\d+ Tage frei für \d Urlaubstage? in \d (Block|Blöcken)/);
    const first = await page.getByRole('region', { name: 'Blöcke' }).locator('li').first().innerText();
    assert.match(first, /\d,\d×/, 'the ratio with the decimal comma');
    assert.match(first, /nimm .+ · \d Urlaubstage?/);
    assert.match(await page.locator('.breaks').innerText(), /Himmelfahrt|Pfingstmontag|Tag der Arbeit|1\. Mai/);
    await page.getByRole('button', { name: /^Feiertage \(\d+\)$/ }).click();
    await sees('Internationaler Frauentag');
    await page.getByRole('button', { name: 'Das Jahr 2026' }).click();
    await shot('de-390', 390);
    await shot('de-1280', 1280);
  },

  async 'fits the phone: a long plan, both folds open, too many days, in German too'({ page, open, fill, fitsPhone, assert, sees, shot }) {
    await at(page, '2026-03-10T10:00:00Z');
    await open('/bridge-days');
    await page.getByLabel('State', { exact: true }).selectOption('MV');
    await fill('Leave days to plan', '30');
    await page.getByRole('button', { name: 'The year 2026' }).click();
    await page.getByRole('button', { name: /^Holidays/ }).click();
    await fitsPhone();
    // Far more leave than a year holds: planned with sixty, and said so; nothing hangs.
    await fill('Leave days to plan', '333333333333333');
    await sees('60 at most: planning 60.');
    assert.ok((await page.locator('.breaks li').count()) >= 16);
    await fitsPhone();
    await shot('many-390', 390);
    await page.evaluate(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    await page.getByLabel('Bundesland', { exact: true }).selectOption('SN');
    await fill('Urlaubstage zum Planen', '45');
    await page.getByRole('switch', { name: /Fronleichnam/ }).click();
    await fitsPhone();
  },
};
