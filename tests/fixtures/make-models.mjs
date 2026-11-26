// Sample files for the photo-model tools (F-111 Remove background, F-112 Text from a photo, F-113
// Upscale a photo): `node tests/fixtures/make.mjs --only models`. Every picture is drawn here, in
// Playwright's Chromium, or cut from macOS's own wallpaper (the one make.mjs uses), so their source
// is known. Each name starts with `models-`.
//
//   models-mug.png     a red mug and its shadow on a pale studio gradient (1200 × 900)
//   models-ball.jpg    a blue ball on a darker gradient (1000 × 750, JPG)
//   models-huge.jpg    the mug again at 5000 × 2800, over Remove background's 4096 px cap
//   models-text.png    a banking app's screenshot in German: umlauts, an IBAN and a price
//   models-side.png    models-text.png lying on its side (a quarter turn anticlockwise)
//   models-note.png    a small English screenshot (620 px wide), small enough to be scaled up first
//   models-dark.png    an English phone screenshot in dark mode: light text on near-black, a card
//   models-small.jpg   the wallpaper at 240 × 135, for upscaling
//   models-small-gps.jpg  the same with a camera, a time and a place in its EXIF (a Pixel 9)
//   models-alpha.png   a yellow badge on transparency, 120 × 90 (smaller than one tile)

import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { exifBlock, withExif } from './exif-block.mjs';

export default async ({ p, sips }) => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const draw = async (name, fn, arg) => {
    const b64 = await page.evaluate(fn, arg);
    await writeFile(p(name), Buffer.from(b64, 'base64'));
  };
  // In the page: a canvas drawn by `scene`, encoded as `type`, handed back as base64.
  await page.evaluate(() => {
    window.out = async (canvas, type, quality) => {
      const blob = await canvas.convertToBlob({ type, quality });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(s);
    };
    // A glazed mug, its handle to the right, standing on a soft shadow; `k` scales from 1200 × 900.
    window.mug = (g, W, H) => {
      const k = Math.min(W / 1200, H / 900);
      const cx = W / 2 - 40 * k;
      const top = H / 2 - 230 * k;
      const w = 360 * k;
      const h = 420 * k;
      const ground = g.createLinearGradient(0, 0, 0, H);
      ground.addColorStop(0, '#f4f1ec');
      ground.addColorStop(1, '#d9d4cc');
      g.fillStyle = ground;
      g.fillRect(0, 0, W, H);
      // The shadow.
      const sh = g.createRadialGradient(cx, top + h + 6 * k, 10 * k, cx, top + h + 6 * k, 280 * k);
      sh.addColorStop(0, 'rgba(60, 50, 40, 0.45)');
      sh.addColorStop(1, 'rgba(60, 50, 40, 0)');
      g.save();
      g.scale(1, 0.18);
      g.fillStyle = sh;
      g.beginPath();
      g.arc(cx, (top + h + 6 * k) / 0.18, 280 * k, 0, Math.PI * 2);
      g.fill();
      g.restore();
      // The handle: a thick ring behind the body's right side.
      g.lineWidth = 46 * k;
      g.strokeStyle = '#a3161c';
      g.beginPath();
      g.ellipse(cx + w / 2 + 10 * k, top + h * 0.45, 95 * k, 120 * k, 0, -Math.PI / 2, Math.PI / 2);
      g.stroke();
      // The body, lit from the left.
      const body = g.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
      body.addColorStop(0, '#e3434a');
      body.addColorStop(0.35, '#d1222b');
      body.addColorStop(1, '#7d0c12');
      g.fillStyle = body;
      g.beginPath();
      g.moveTo(cx - w / 2, top);
      g.lineTo(cx + w / 2, top);
      g.lineTo(cx + w / 2, top + h - 50 * k);
      g.quadraticCurveTo(cx + w / 2, top + h, cx + w / 2 - 50 * k, top + h);
      g.lineTo(cx - w / 2 + 50 * k, top + h);
      g.quadraticCurveTo(cx - w / 2, top + h, cx - w / 2, top + h - 50 * k);
      g.closePath();
      g.fill();
      // The rim and a highlight.
      g.fillStyle = '#5c080d';
      g.beginPath();
      g.ellipse(cx, top, w / 2, 26 * k, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255, 255, 255, 0.35)';
      g.fillRect(cx - w / 2 + 40 * k, top + 50 * k, 26 * k, h - 140 * k);
    };
  });

  await draw('models-mug.png', async () => {
    const c = new OffscreenCanvas(1200, 900);
    window.mug(c.getContext('2d'), 1200, 900);
    return window.out(c, 'image/png');
  });
  await draw('models-huge.jpg', async () => {
    const c = new OffscreenCanvas(5000, 2800);
    window.mug(c.getContext('2d'), 5000, 2800);
    return window.out(c, 'image/jpeg', 0.85);
  });
  await draw('models-ball.jpg', async () => {
    const c = new OffscreenCanvas(1000, 750);
    const g = c.getContext('2d');
    const ground = g.createLinearGradient(0, 0, 1000, 750);
    ground.addColorStop(0, '#5d6670');
    ground.addColorStop(1, '#2f353b');
    g.fillStyle = ground;
    g.fillRect(0, 0, 1000, 750);
    const ball = g.createRadialGradient(440, 300, 20, 500, 380, 230);
    ball.addColorStop(0, '#9fd0ff');
    ball.addColorStop(0.5, '#2f7fd8');
    ball.addColorStop(1, '#0b2d63');
    g.fillStyle = ball;
    g.beginPath();
    g.arc(500, 380, 220, 0, Math.PI * 2);
    g.fill();
    return window.out(c, 'image/jpeg', 0.9);
  });

  // A banking app's confirmation, as a phone screenshot is read: dark bar, plain sans text.
  await draw('models-text.png', async () => {
    const c = new OffscreenCanvas(1080, 900);
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 1080, 900);
    g.fillStyle = '#1f2a37';
    g.fillRect(0, 0, 1080, 140);
    g.fillStyle = '#ffffff';
    g.font = '600 46px Helvetica, Arial, sans-serif';
    g.fillText('Überweisung bestätigt', 60, 92);
    g.fillStyle = '#111111';
    const lines = [
      ['500 38px Helvetica, Arial, sans-serif', 'Empfänger: Bäckerei Müller GmbH'],
      ['400 38px Helvetica, Arial, sans-serif', 'IBAN: DE89 3704 0044 0532 0130 00'],
      ['400 38px Helvetica, Arial, sans-serif', 'Betrag: 1.234,56 €'],
      ['400 38px Helvetica, Arial, sans-serif', 'Verwendungszweck: Brötchen für das Büro'],
      ['400 38px Helvetica, Arial, sans-serif', 'Ausgeführt am 26.11.2026 in Köln'],
    ];
    lines.forEach(([font, text], i) => {
      g.font = font;
      g.fillText(text, 60, 260 + i * 110);
    });
    window.textUrl = URL.createObjectURL(await c.convertToBlob({ type: 'image/png' }));
    return window.out(c, 'image/png');
  });
  // The same screenshot lying on its side (turned a quarter anticlockwise), as a photo of a letter may.
  await draw('models-side.png', async () => {
    const bmp = await createImageBitmap(await (await fetch(window.textUrl)).blob());
    const c = new OffscreenCanvas(bmp.height, bmp.width);
    const g = c.getContext('2d');
    g.translate(0, bmp.width);
    g.rotate(-Math.PI / 2);
    g.drawImage(bmp, 0, 0);
    return window.out(c, 'image/png');
  });
  await draw('models-note.png', async () => {
    const c = new OffscreenCanvas(620, 260);
    const g = c.getContext('2d');
    g.fillStyle = '#fafafa';
    g.fillRect(0, 0, 620, 260);
    g.fillStyle = '#111111';
    g.font = '600 26px Helvetica, Arial, sans-serif';
    g.fillText('Meeting notes', 30, 60);
    g.font = '400 22px Helvetica, Arial, sans-serif';
    g.fillText('Thursday at 3 pm in room 4.12', 30, 120);
    g.fillText('Bring the printed invoices', 30, 170);
    return window.out(c, 'image/png');
  });
  // A phone screenshot in dark mode: light text on a near-black ground, a lighter card in it.
  await draw('models-dark.png', async () => {
    const c = new OffscreenCanvas(750, 520);
    const g = c.getContext('2d');
    g.fillStyle = '#121212';
    g.fillRect(0, 0, 750, 520);
    g.fillStyle = '#ececec';
    g.font = '600 30px Helvetica, Arial, sans-serif';
    g.fillText('Order confirmed', 36, 70);
    g.font = '400 24px Helvetica, Arial, sans-serif';
    g.fillText('Parcel 4417 leaves the depot today', 36, 140);
    g.fillText('Delivery between 9 and 12', 36, 190);
    g.fillStyle = '#2a2a2a';
    g.fillRect(24, 250, 702, 200);
    g.fillStyle = '#ececec';
    g.fillText('Track it with the code ZX-209', 48, 330);
    g.fillText('Thank you for shopping with us', 48, 390);
    return window.out(c, 'image/png');
  });

  await draw('models-alpha.png', async () => {
    const c = new OffscreenCanvas(120, 90);
    const g = c.getContext('2d');
    g.fillStyle = '#ffd400';
    g.beginPath();
    g.arc(60, 45, 34, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#121212';
    g.fillRect(44, 38, 32, 14);
    return window.out(c, 'image/png');
  });
  await browser.close();

  // A small, soft photo: the wallpaper cut down to 240 × 135.
  sips('-s', 'format', 'jpeg', '-s', 'formatOptions', '80', '-Z', '240', '/System/Library/CoreServices/DefaultDesktop.heic', '--out', p('models-small.jpg'));
  await writeFile(p('models-small-gps.jpg'), withExif(await readFile(p('models-small.jpg')), exifBlock({ model: 'Pixel 9' })));
};
