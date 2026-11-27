// F-511 Sun & moon: Berlin's longest day against NOAA, the curve and the moon; Tromsø's midnight
// sun and polar night; typed coordinates with a guessed zone and the home time beside; a date
// pasted on the home; German; the city kept, coordinates not. The place finder is Time zones' too.

const at = (page, iso) => page.clock.setFixedTime(new Date(iso));
const val = (text, label) => text(`.line:has(.lab:text-is("${label}")) .val`);

export default {
  async 'Berlin on 21 June 2026: NOAA’s times, the curve, the moon'({ page, open, fill, assert, text, shot, clipboard, engine }) {
    await at(page, '2026-06-21T08:00:00Z');
    await open('/sun-and-moon');
    assert.equal(await text('.here'), 'Berlin');
    assert.equal(await page.getByLabel('Day', { exact: true }).inputValue(), '2026-06-21');
    assert.equal(await val(text, 'Sunrise'), '4:43 AM');
    assert.equal(await val(text, 'Sunset'), '9:33 PM');
    assert.equal(await val(text, 'Solar noon'), '1:08 PM · 60.9° high');
    assert.equal(await val(text, 'Daylight'), '16 h 50 min');
    assert.match(await val(text, 'Golden hour, evening'), /^8:\d\d PM – (9|10):\d\d PM$/);
    assert.equal(await val(text, 'Twilight: Astronomical'), 'never dark enough');
    // The moon: its first quarter comes late that evening (21:55 UTC).
    assert.equal(await val(text, 'Phase'), 'First quarter');
    assert.match(await val(text, 'Exactly at'), /^11:5\d PM$/);
    assert.match(await val(text, 'Lit'), /^4\d % · 6\.\d days old$/);
    assert.match(await val(text, 'Next full moon'), /^Jun 30, 1:5\d AM$/);
    // The curve: two golden spans, the sun's line, the moon's.
    const curve = page.locator('[data-out="curve"]');
    assert.equal(await curve.locator('rect.gold').count(), 2);
    assert.equal(await curve.locator('path.sunline').count(), 1);
    await shot('berlin-1280', 1280);
    await shot('berlin-390', 390);
    await page.getByRole('button', { name: 'Copy the times' }).click();
    if (engine === 'chromium') assert.match(await clipboard(), /^Berlin · Sun, Jun 21 · Europe\/Berlin\nSunrise: 4:43 AM\nSunset: 9:33 PM/);
    // The day after, by its button.
    await page.getByRole('button', { name: 'Day after' }).click();
    assert.equal(await page.getByLabel('Day', { exact: true }).inputValue(), '2026-06-22');
    await fill('Day', '2026-12-21');
    assert.equal(await val(text, 'Sunrise'), '8:15 AM');
    assert.equal(await val(text, 'Sunset'), '3:54 PM');
  },

  async 'Tromsø: the midnight sun, the polar night'({ page, open, fill, assert, sees, text, shot }) {
    await at(page, '2026-06-21T08:00:00Z');
    await open('/sun-and-moon');
    await fill('A city, or coordinates', 'troms');
    await page.getByRole('button', { name: /^Tromsø/ }).click();
    assert.equal(await text('.here'), 'Tromsø');
    await sees('The sun doesn’t set: midnight sun.');
    assert.equal(await val(text, 'Daylight'), '24 h 0 min');
    await fill('Day', '2026-12-21');
    await sees('The sun doesn’t rise: polar night.');
    assert.equal(await val(text, 'Sunrise'), '— polar night');
    assert.equal(await val(text, 'Daylight'), '0 h 0 min');
    assert.match(await val(text, 'Twilight: Civil'), /^\d+:\d\d AM and \d+:\d\d PM$/);
    await shot('tromso-night-390', 390);
    // The city is kept.
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await text('.here'), 'Tromsø');
  },

  async 'typed coordinates: the zone guessed, the home time beside, nothing kept'({ page, open, fill, assert, text }) {
    await at(page, '2026-06-21T08:00:00Z');
    await open('/sun-and-moon');
    await fill('A city, or coordinates', '-33.87, 151.21');
    await page.getByRole('button', { name: 'Use 33.87° S, 151.21° E' }).click();
    assert.equal(await text('.here'), '33.87° S, 151.21° E');
    assert.equal(await page.getByLabel('Time zone', { exact: true }).inputValue(), 'Australia/Sydney');
    await page.getByText('zone guessed from Sydney').first().waitFor();
    await fill('Day', '2026-06-21');
    // Sydney's sunrise, and Berlin's clock beside it.
    assert.equal(await val(text, 'Sunrise'), '7:00 AM · 11:00 PM your time');
    assert.equal(await val(text, 'Sunset'), '4:54 PM · 8:54 AM your time');
    // Another zone for the same place: the times follow it.
    await page.getByLabel('Time zone', { exact: true }).selectOption('America/New_York');
    assert.equal(await val(text, 'Sunrise'), '5:00 PM · 11:00 PM your time');
    await page.getByLabel('Time zone', { exact: true }).selectOption('UTC');
    assert.equal(await val(text, 'Sunrise'), '9:00 PM (the day before) · 11:00 PM your time');
    // Coordinates are never stored.
    assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage))).includes('151.21'));
  },

  async 'the cities Time zones knows, and other names'({ page, open, fill, assert, text, sees }) {
    await at(page, '2026-06-21T08:00:00Z');
    await open('/sun-and-moon');
    await fill('A city, or coordinates', 'seattle');
    await page.getByLabel('A city, or coordinates', { exact: true }).press('Enter');
    assert.equal(await text('.here'), 'Seattle');
    await sees('United States · 47.61° N, 122.33° W');
    await fill('A city, or coordinates', 'bombay');
    await page.getByRole('button', { name: /^Mumbai/ }).click();
    assert.equal(await text('.here'), 'Mumbai');
    assert.equal(await page.getByLabel('A city, or coordinates', { exact: true }).inputValue(), '', 'the field empties');
  },

  async 'a day pasted on the home'({ page, open, assert }) {
    await at(page, '2026-10-01T08:00:00Z');
    await open('/');
    await page.evaluate(() => {
      const data = new DataTransfer();
      data.setData('text/plain', '24.12.2026');
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
    });
    await page.getByRole('link', { name: /Sun & moon/ }).first().click();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await page.getByLabel('Day', { exact: true }).inputValue(), '2026-12-24');
  },

  async 'German'({ page, open, assert, text, sees, shot }) {
    await at(page, '2026-06-21T08:00:00Z');
    await page.addInitScript(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await open('/sun-and-moon');
    assert.equal(await val(text, 'Sonnenaufgang'), '04:43');
    assert.equal(await val(text, 'Phase'), 'Erstes Viertel');
    assert.match(await val(text, 'Genau um'), /^23:5\d$/);
    await page.getByRole('button', { name: 'Tag davor' }).click();
    assert.equal(await val(text, 'Phase'), 'Zunehmende Sichel');
    await sees('Einen „Mein Standort“ gibt es hier nicht');
    await sees('Deutschland · 52,52° N, 13,40° O');
    await shot('de-1280', 1280);
  },

  async 'fits the phone'({ page, open, fill, fitsPhone }) {
    await at(page, '2026-06-21T08:00:00Z');
    await open('/sun-and-moon');
    await fill('A city, or coordinates', 'São');
    await fitsPhone();
  },

  async 'the curve and the moon open large, drawn as on the page'({ page, open, assert }) {
    await at(page, '2026-06-21T08:00:00Z');
    await open('/sun-and-moon');
    await page.locator('.curvebox').getByRole('button', { name: 'Enlarge' }).click();
    const img = page.locator('dialog.lightbox img');
    await img.waitFor();
    await page.waitForFunction(() => document.querySelector('dialog.lightbox img')?.naturalWidth > 0);
    assert.match(await page.locator('dialog.lightbox .what').innerText(), /1 of 2[\s\S]*The sun’s height through the day/);
    // The picture carries its own paint: the golden hours yellow on the card's white, not the black
    // of an unstyled SVG on nothing (read from its pixels: the CSP lets no fetch read the blob).
    const paint = await img.evaluate((el) => {
      const c = document.createElement('canvas');
      c.width = el.naturalWidth;
      c.height = el.naturalHeight;
      const g = c.getContext('2d');
      g.drawImage(el, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let gold = 0;
      let clear = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] > 200 && d[i + 1] > 180 && d[i + 2] < 170 && d[i + 3] > 200) gold++;
        if (d[i + 3] < 200) clear++;
      }
      return { gold, clear };
    });
    assert.ok(paint.gold > 200, `the golden hours are yellow (${paint.gold} px)`);
    assert.equal(paint.clear, 0, 'the ground is painted');
    await page.getByRole('button', { name: 'Next' }).click();
    assert.match(await page.locator('dialog.lightbox .what').innerText(), /2 of 2[\s\S]*Moon/);
    await page.keyboard.press('Escape');
    await page.locator('dialog.lightbox').waitFor({ state: 'hidden' });
    assert.equal(new URL(page.url()).pathname, '/sun-and-moon');
  },

  async 'fits a phone at the pole in the year 9999 with a long word searched, in English and German'({ page, open, fill, fitsPhone, shot }) {
    await at(page, '2026-06-21T08:00:00Z');
    for (const lang of ['en', 'de']) {
      await open('/sun-and-moon');
      await page.evaluate((language) => localStorage.setItem('fundus:prefs', JSON.stringify({ language })), lang);
      await page.reload();
      await page.waitForSelector('main[data-ready]');
      const de = lang === 'de';
      const search = de ? 'Eine Stadt oder Koordinaten' : 'A city, or coordinates';
      await fill(search, '-89.99, -179.99');
      await page.getByRole('button', { name: /^Use \d|^\d.+° W nehmen/ }).click();
      await fill(de ? 'Tag' : 'Day', '9999-12-31');
      await fitsPhone();
      await fill(search, 'Grundstücksverkehrsgenehmigungszuständigkeitsübertragungsverordnung');
      await page.waitForTimeout(200);
      await fitsPhone();
      await shot(`pole-${lang}-390`, 390);
    }
  },
};
