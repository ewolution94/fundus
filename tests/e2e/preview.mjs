// Helpers for the feedback round of 2026-11-27, shared by the tools' own e2e files (not a test file:
// the runner only picks up *.e2e.mjs).
//
// - `longNamed(t, fixture, ext, mimeType)`: a sample file under a long German name, for
//   setInputFiles; `inLanguage(page, 'de')` before `open()` sets the language the page starts in.
// - `phoneTests(title, run)`: the same test in English and in German, as two named tests.
// - `enlarged(page, nth)`: taps the nth Enlarge button, waits for the lightbox's picture, reads what
//   it says ("2 of 2", the label, "1600 × 900") and the picture's size, and closes it with Esc. Given
//   the test's `shot`, it takes the lightbox open at 1280 and 390 px first (lightbox-1280, -390).

export const LONG = 'Grundstücksverkehrsgenehmigungszuständigkeitsübertragungsverordnung_Scan_2026-11-27';

export const longNamed = async (t, fixture, ext, mimeType) => ({ name: `${LONG}.${ext}`, mimeType, buffer: Buffer.from(await t.bytes(fixture)) });

export const inLanguage = (page, language) => page.addInitScript((l) => localStorage.setItem('fundus:prefs', JSON.stringify({ language: l })), language);

/** `run(t, language)` as two tests, "<title> (en)" and "<title> (de)", each starting in that language. */
export const phoneTests = (title, run) =>
  Object.fromEntries(
    ['en', 'de'].map((language) => [
      `${title} (${language})`,
      async (t) => {
        await inLanguage(t.page, language);
        await run(t, language);
      },
    ]),
  );

export async function enlarged(page, nth = 0, shot = null) {
  await page.locator('main button.enlarge').nth(nth).click();
  const box = page.locator('dialog.lightbox');
  await box.locator('img').waitFor();
  await page.waitForFunction(() => document.querySelector('dialog.lightbox img')?.naturalWidth > 0);
  const what = (await box.locator('.what').innerText()).replace(/\s+/g, ' ').trim();
  const size = await box.locator('img').evaluate((img) => [img.naturalWidth, img.naturalHeight]);
  if (shot) {
    await shot('lightbox-1280', 1280);
    await shot('lightbox-390', 390);
  }
  await page.keyboard.press('Escape');
  await box.waitFor({ state: 'hidden' });
  return { what, size };
}
