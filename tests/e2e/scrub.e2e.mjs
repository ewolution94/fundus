// F-510 Clean before a chatbot: the German letter dropped, its placeholders by kind, Copy, the
// chatbot's answer put back; a kind switched off and a finding kept; the switches remembered and
// the text not; the English e-mail pasted on the home.

import { LANGS, LINE, NAME, WORD, dropNamed, fits, language } from './text-long.mjs';

const clean = (page) => page.locator('pre[data-out="clean"]');

const LETTER_CLEAN = `[PERSON 1]
[ADDRESS 1]

Hamburg, 3. März 2026

Sehr geehrte Frau Dr. [PERSON 2],

meine Steuer-ID ist [TAX ID 1], bitte überweisen Sie die Erstattung auf
IBAN [IBAN 1] (BIC COBADEFFXXX). Sie erreichen mich unter [PHONE 1] oder
[PHONE 2], per Mail an [E-MAIL 1].

Meine Kreditkarte [CARD 1] wurde am 01.02.2026 belastet. Mein Kollege [PERSON 3]
([ADDRESS 2]) hat das gleiche Problem. Frau [PERSON 1] aus der Buchhaltung weiß Bescheid,
[TERM 1] auch.

Mit freundlichen Grüßen
[PERSON 1]
Server: [IP 1], siehe https://example.com/fall?id=42.`;

export default {
  async 'the German letter: placeholders by kind, Copy, and the answer put back'({ open, drop, fill, sees, page, assert, clipboard, engine, shot }) {
    await open('/clean-before-a-chatbot');
    await drop('text4-letter.txt');
    await sees('text4-letter.txt opened');
    await fill('Also hide', 'Projekt Falke');
    await sees('13 things hidden');
    assert.equal((await clean(page).innerText()).trimEnd(), LETTER_CLEAN);
    // The list: each finding with its placeholder.
    const list = page.getByRole('region', { name: 'What’s hidden' });
    assert.equal(await list.getByRole('switch').count(), 13);
    await list.getByRole('switch', { name: /Anna Müller.*\[PERSON 1\].*3 times.*also as Müller/ }).waitFor();
    await page.getByRole('button', { name: 'Copy the clean text' }).click();
    if (engine === 'chromium') assert.equal((await clipboard()).trimEnd(), LETTER_CLEAN);
    await shot('letter-1280', 1280);
    await shot('letter-390', 390);
    // The chatbot's answer, its placeholders written as chatbots write them.
    await fill('The chatbot’s answer', 'Dear **[PERSON 1]**, I wrote to [person 2] about TAX ID 1 and IBAN [IBAN 1]. Call [PHONE 2] or ask [PERSON 9].');
    await sees('5 placeholders put back');
    await sees('Not yours, left as they are: [PERSON 9]');
    assert.equal(
      await page.locator('pre[data-out="back"]').innerText(),
      'Dear **Anna Müller**, I wrote to Schmidt about 86 095 742 719 and IBAN DE89 3704 0044 0532 0130 00. Call +49 (0)171 234 56 78 or ask [PERSON 9].',
    );
    await page.getByRole('button', { name: 'Copy the answer' }).click();
    if (engine === 'chromium') assert.match(await clipboard(), /^Dear \*\*Anna Müller\*\*/);
    await shot('back-390', 390);
  },

  async 'a kind switched off, a finding kept as it is'({ open, fill, check, sees, page, assert }) {
    await open('/clean-before-a-chatbot');
    await fill('Text', 'Write to Paul Becker at paul.becker@example.com or Lena on 0171 2345678.');
    await sees('4 things hidden');
    assert.equal(await clean(page).innerText(), 'Write to [PERSON 1] at [E-MAIL 1] or [PERSON 2] on [PHONE 1].');
    await check('E-mail addresses', false);
    assert.equal(await clean(page).innerText(), 'Write to [PERSON 1] at paul.becker@example.com or [PERSON 2] on [PHONE 1].');
    // Lena is a friend everyone knows: keep her.
    await page.getByRole('region', { name: 'What’s hidden' }).getByRole('switch', { name: /^Lena/ }).click();
    await sees('1 kept as it is');
    assert.equal(await clean(page).innerText(), 'Write to [PERSON 1] at paul.becker@example.com or Lena on [PHONE 1].');
    // Dates and links are off from the start, and come in when switched on.
    await fill('Text', 'Born 01.02.1985, see https://example.com/me.');
    await sees('Nothing found to hide.');
    await check('Dates', true);
    await check('Links', true);
    assert.equal(await clean(page).innerText(), 'Born [DATE 1], see [URL 1].');
  },

  async 'the switches are kept; the text, the words and the answer are not'({ open, fill, check, page, assert }) {
    await open('/clean-before-a-chatbot');
    await check('Phone numbers', false);
    await fill('Text', 'Anna Müller, 030 1234567');
    await fill('Also hide', 'Falke');
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await page.getByRole('switch', { name: /^Phone numbers/ }).getAttribute('aria-checked'), 'false');
    assert.equal(await page.getByLabel('Text', { exact: true }).inputValue(), '');
    assert.equal(await page.getByLabel('Also hide', { exact: true }).inputValue(), '');
    const stored = await page.evaluate(() => JSON.stringify(localStorage));
    assert.ok(!/Müller|Falke|1234567/.test(stored), 'nothing typed is stored');
  },

  async 'the English e-mail, pasted on the home'({ open, page, assert, bytes, sees }) {
    const email = new TextDecoder().decode(await bytes('text4-email.txt'));
    await open('/');
    await page.evaluate((text) => {
      const data = new DataTransfer();
      data.setData('text/plain', text);
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
    }, email);
    await page.getByRole('link', { name: /Clean before a chatbot/ }).first().click();
    await page.waitForSelector('main[data-ready]');
    await sees('things hidden');
    const out = await clean(page).innerText();
    for (const gone of ['jen.obrien@acme.co.uk', '+44 20 7946 0958', '221B Baker Street', '(555) 123-4567', '5500-0000-0000-0004', "O'Brien", 'Grace Hopper', 'Jones']) {
      assert.ok(!out.includes(gone), `${gone} is hidden`);
    }
    assert.match(out, /^Hi \[PERSON 1\],/);
    assert.match(out, /send the contract to \[PERSON 1\] at \[E-MAIL 1\]/);
    assert.match(out, /May I ask, will \[PERSON \d\] join\?/);
  },

  async 'German words, English placeholders'({ open, page, fill, sees, assert }) {
    await page.addInitScript(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await open('/clean-before-a-chatbot');
    await fill('Text', 'Frau Dr. Weber, Tel. 030 1234567');
    await sees('2 Angaben verborgen');
    await sees('Die Platzhalter sind in beiden Sprachen englisch');
    assert.equal(await clean(page).innerText(), 'Frau Dr. [PERSON 1], Tel. [PHONE 1]');
  },

  async 'a file from the home it can’t read says so'({ open, drop, page, assert }) {
    await open('/');
    await drop('photo.png');
    await page.locator('a[href="/clean-before-a-chatbot"]').first().click();
    await page.waitForSelector('main[data-ready]');
    await page.getByRole('alert').filter({ hasText: 'photo.png isn’t a text file.' }).waitFor();
    assert.equal(await page.getByLabel('Text', { exact: true }).inputValue(), '');
  },

  async 'fits the phone'({ open, fill, fitsPhone }) {
    await open('/clean-before-a-chatbot');
    await fill('Text', 'Anna Müller, Musterstraße 12, 10115 Berlin, IBAN DE89 3704 0044 0532 0130 00, anna.mueller@example.de, a-very-long-unbroken-word-that-must-wrap-somewhere-inside-the-column-of-the-phone');
    await fitsPhone();
  },


  async 'fits a phone with long words, lines and a long file name, in English and German'(t) {
    const { open, page, sees, shot } = t;
    const text = `Sehr geehrte Frau Dr. Anna-Katharina Müller-Lüdenscheidt-Wolkenstein,\nIBAN DE89 3704 0044 0532 0130 00, anna-katharina.mueller-luedenscheidt-wolkenstein@${WORD.toLowerCase()}.example.de, +49 170 1234567,\nGrundstücksverkehrsgenehmigungsstraße 123, 10115 Berlin\n${LINE}\n`;
    for (const lang of LANGS) {
      await language(page, lang);
      await open('/clean-before-a-chatbot');
      await dropNamed(page, `${NAME}.txt`, text);
      await sees(NAME);
      await page.locator('#scrub-also').fill(`${WORD}, Donaudampfschifffahrtsgesellschaft`);
      await page.locator('pre[data-out="clean"]').waitFor();
      await page.locator('#scrub-answer').fill((await page.locator('pre[data-out="clean"]').innerText()) + `\n${WORD}`);
      await page.locator('pre[data-out="back"]').waitFor();
      await fits(t);
      await shot(`long-${lang}-390`, 390);
    }
  },
};
