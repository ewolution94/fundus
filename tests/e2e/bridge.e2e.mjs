// F-510 Bridge days: the year from July on, a state's holidays, the bridges ranked, the plan with
// its .ics, part-time and a partial holiday, the shared week setting, German words.

const at = (page, iso) => page.clock.setFixedTime(new Date(iso));

export default {
  async 'Baden-Württemberg in 2026: Ascension’s Friday, the plan, the .ics'({ page, open, fill, assert, save, sees, shot, text, clipboard, engine }) {
    await at(page, '2026-03-10T10:00:00Z');
    await open('/bridge-days');
    // Until June the year is this one.
    assert.equal(await text('.year output'), '2026');
    await page.getByLabel('State', { exact: true }).selectOption('BW');
    await fill('Leave days to plan', '2');
    // The best bridges: four days off for one leave day.
    const best = page.getByRole('region', { name: 'Bridges' });
    await best.getByText('Thu, May 14 – Sun, May 17').waitFor();
    assert.match(await best.locator('li').first().innerText(), /4\.0 ×/);
    // The plan: two of them, eight days off.
    assert.equal(await text('.line.total .val'), '8');
    assert.equal(await text('.line:has(.lab:text-is("Leave days")) .val'), '2 of 2');
    assert.equal(await page.locator('ol.plan li').count(), 2);
    assert.match(await page.locator('ol.plan li').first().innerText(), /4 days off for 1 leave day/);
    // The calendar: Friday 15 May is leave (the yellow), Thursday 14 May a holiday.
    const may15 = page.locator('td[data-iso="2026-05-15"]');
    const may14 = page.locator('td[data-iso="2026-05-14"]');
    const plan = await page.locator('ol.plan').innerText();
    if (/May 15|May 14/.test(plan)) {
      assert.match(await may15.getAttribute('class'), /leave/);
      assert.match(await may14.getAttribute('class'), /hol/);
    }
    assert.match(await page.locator('td[data-iso="2026-06-04"]').getAttribute('class'), /hol/, 'Corpus Christi in BW');
    assert.match(await page.locator('td[data-iso="2026-05-16"]').getAttribute('class'), /off/, 'a Saturday');
    await shot('bw-1280', 1280);
    await shot('bw-390', 390);
    // The .ics: an all-day event per run of leave days.
    const ics = await save();
    assert.equal(ics.name, 'leave-2026-bw.ics');
    const body = new TextDecoder().decode(ics.bytes);
    assert.match(body, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/);
    assert.equal(body.split('BEGIN:VEVENT').length - 1, 2);
    assert.match(body, /DTSTART;VALUE=DATE:\d{8}\r\nDTEND;VALUE=DATE:\d{8}\r\nSUMMARY:Leave\r\n/);
    assert.match(body, /DESCRIPTION:4 days off\\, /);
    assert.ok(body.endsWith('END:VCALENDAR\r\n'));
    // The plan as text.
    await page.getByRole('button', { name: 'Copy the plan' }).click();
    if (engine === 'chromium') assert.match(await clipboard(), /^Leave 2026 · Baden-Württemberg\n8 days off for 2 leave days\n\n/);
  },

  async 'from July on, the next year; the state, the leave and the workdays are kept'({ page, open, fill, assert, text }) {
    await at(page, '2026-11-26T10:00:00Z');
    await open('/bridge-days');
    assert.equal(await text('.year output'), '2027');
    await page.getByLabel('State', { exact: true }).selectOption('SN');
    await fill('Leave days to plan', '12');
    await page.getByRole('group', { name: 'The days you work' }).getByRole('button', { name: 'Fri' }).click();
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await page.getByLabel('State', { exact: true }).inputValue(), 'SN');
    assert.equal(await page.getByLabel('Leave days to plan', { exact: true }).inputValue(), '12');
    assert.equal(await page.getByRole('button', { name: 'Fri' }).getAttribute('aria-pressed'), 'false');
    // Saxony's own: the Day of Repentance, 17 November 2027.
    await page.getByRole('region', { name: 'Holidays' }).getByText('Day of Repentance and Prayer').waitFor();
    assert.match(await page.locator('td[data-iso="2027-11-17"]').getAttribute('class'), /hol/);
    // Part-time, Monday to Thursday: every Friday is free.
    assert.match(await page.locator('td[data-iso="2027-01-08"]').getAttribute('class'), /off/);
    await page.getByRole('button', { name: 'Year before' }).click();
    assert.equal(await text('.year output'), '2026');
  },

  async 'Bavaria: the partial holidays count only when ticked'({ page, open, check, assert }) {
    await at(page, '2026-03-10T10:00:00Z');
    await open('/bridge-days');
    await page.getByLabel('State', { exact: true }).selectOption('BY');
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
    await check('Leave only in part of the year', true);
    await fill('From', '2026-06-01');
    await fill('To', '2026-08-31');
    // From and To, then the note under them (the slider's class once held them to 44 px, under it).
    const to = await page.getByLabel('To', { exact: true }).boundingBox();
    const note = await page.getByText('The leave goes inside the year').boundingBox();
    assert.ok(note.y >= to.y + to.height, 'the note under the dates');
    await sees('Thu, Jun 4 – Sun, Jun 7');
    assert.equal(await page.locator('ol.plan li b').first().innerText(), 'Thu, Jun 4 – Sun, Jun 7');
    // Week numbers: ISO puts 1 January 2026 (a Thursday) in week 1, starting Monday. (An American
    // browser starts with US weeks.)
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

  async 'German'({ page, open, fill, assert, sees, shot }) {
    await at(page, '2026-03-10T10:00:00Z');
    await page.addInitScript(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await open('/bridge-days');
    await page.getByLabel('Bundesland', { exact: true }).selectOption('BE');
    await fill('Urlaubstage zum Planen', '4');
    await sees('Internationaler Frauentag');
    await sees('Brückentage');
    assert.match(await page.getByRole('region', { name: 'Brückentage' }).locator('li').first().innerText(), /\d,\d ×/, 'the ratio with the decimal comma');
    await shot('de-390', 390);
    assert.ok(await page.getByText('freie Tage pro Urlaubstag').isVisible());
  },

  async 'fits the phone'({ page, open, fill, fitsPhone }) {
    await at(page, '2026-03-10T10:00:00Z');
    await open('/bridge-days');
    await page.getByLabel('State', { exact: true }).selectOption('MV');
    await fill('Leave days to plan', '30');
    await fitsPhone();
  },
};
