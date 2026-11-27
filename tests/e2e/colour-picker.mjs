// Helpers for Folio's <ewo-colour-picker> in the tools' e2e files (Colours inline, Colour scale and
// Remove background through ColourIn). Not a test file itself (no .e2e.mjs). Playwright's CSS
// locators reach into the picker's shadow root: `.area`, `.hue .ring`, `[data-axis="s"]`, `input.field`.

/** A mouse drag over the picker's area, from one point to another given as shares of its size. */
export async function dragArea(page, picker, [x1, y1], [x2, y2]) {
  const box = await picker.locator('.area').boundingBox();
  const at = (fx, fy) => [box.x + box.width * fx, box.y + box.height * fy];
  await page.mouse.move(...at(x1, y1));
  await page.mouse.down();
  for (let k = 1; k <= 6; k++) await page.mouse.move(...at(x1 + ((x2 - x1) * k) / 6, y1 + ((y2 - y1) * k) / 6));
  await page.mouse.up();
}

/** A finger on the area: touch pointer events, as a phone sends them. */
export async function touchArea(picker, [x1, y1], [x2, y2]) {
  const area = picker.locator('.area');
  const box = await area.boundingBox();
  const at = (fx, fy) => ({ clientX: box.x + box.width * fx, clientY: box.y + box.height * fy });
  const ev = (type, p) => area.dispatchEvent(type, { pointerType: 'touch', pointerId: 9, isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, composed: true, ...p });
  await ev('pointerdown', at(x1, y1));
  for (let k = 1; k <= 4; k++) await ev('pointermove', at(x1 + ((x2 - x1) * k) / 4, y1 + ((y2 - y1) * k) / 4));
  await ev('pointerup', at(x2, y2));
}

/** One of the area's two sliders: 's' (saturation, across) or 'v' (brightness, up). */
export const axis = (picker, a) => picker.locator(`[data-axis="${a}"]`);

/** What the picker holds, '#rrggbb'. */
export const valueOf = (picker) => picker.evaluate((el) => el.value);

/** '#rrggbb' as [r, g, b]. */
export const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Each channel within `by` of the one wanted. */
export function near(assert, hex, want, by = 2) {
  const got = rgbOf(hex);
  for (let k = 0; k < 3; k++) assert.ok(Math.abs(got[k] - want[k]) <= by, `${hex} against rgb(${want})`);
}

/**
 * ColourIn's button, by the start of its name ("Pick the colour" for "Pick the colour: #3B82F6"),
 * and its panel once a tap opens it.
 */
export async function openColourIn(page, name) {
  const button = page.getByRole('button', { name: new RegExp(`^${name}: #[0-9A-F]{6}$`) });
  await button.click();
  const panel = page.getByRole('dialog', { name: new RegExp(`^${name}: #`) });
  await panel.waitFor();
  return { button, panel, picker: panel.locator('ewo-colour-picker') };
}

/** The open panel's box lies on the screen (it floats over the page, so the layout audit skips it). */
export async function panelOnScreen(page, assert, panel) {
  const width = await page.evaluate(() => document.documentElement.clientWidth);
  const box = await panel.boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= width + 0.5, `the panel spans ${Math.round(box.x)} to ${Math.round(box.x + box.width)} on a ${width} px screen`);
  const inner = await panel.locator('ewo-colour-picker').boundingBox();
  assert.ok(inner.x >= box.x && inner.x + inner.width <= box.x + box.width + 0.5, 'the picker inside its panel');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, 'the page no wider than the screen');
}
