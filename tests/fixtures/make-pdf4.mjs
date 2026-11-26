// Round 4's PDF group (Redact, Stamp, Booklet, Shrink a PDF): its sample files, all named pdf4-*.
// `node tests/fixtures/make.mjs --only pdf4`. The photos come from the main run's photo.jpg and
// mid.jpg (made from macOS's wallpaper); the rest is drawn with pdf-lib, a few image streams by hand.
//
// - pdf4-personal.pdf: three pages with a name, an IBAN and a date of birth to black out (the name
//   split over two text runs on one line, a street that starts with the same name, the last page
//   turned 90°), and the name in the file's details and its XMP.
// - pdf4-photos.pdf: big JPEG photos with text (one drawn small, one across the page, a grey one) and a
//   16-bit image Shrink must leave as it is.
// - pdf4-png.pdf: Flate images: an RGB one as pdf-lib's embedPng writes it, one with an alpha channel
//   (its SMask), and one filtered with a PNG predictor, written by hand.
// - pdf4-text.pdf: four pages of text and nothing else.
// - pdf4-six.pdf: six numbered pages for the booklet, the fourth turned 90°.
// - pdf4-scan.pdf: a page that is only a photo, as a scanner makes it: no text to find.
// - pdf4-deep.pdf: a photo beside a big 16-bit scan Shrink can't touch, so it can't reach 500 KB.

import { readFile, writeFile, rm } from 'node:fs/promises';
import { zlibSync } from 'fflate';
import { PDFDocument, PDFName, StandardFonts, rgb, degrees, pushGraphicsState, popGraphicsState, concatTransformationMatrix, drawObject } from 'pdf-lib';

const A4 = [595.28, 841.89];

/** Lines of text from (x, y) down, one size, one gap. */
function lines(page, font, x, y, size, rows, gap = size * 1.6) {
  rows.forEach((row, i) => page.drawText(row, { x, y: y - i * gap, size, font, color: rgb(0.1, 0.1, 0.1) }));
}

/** Draws an image stream we made ourselves (`ref`) at (x, y), `w` × `h` points. */
function drawRaw(page, ref, x, y, w, h) {
  const name = page.node.newXObject('Raw', ref);
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(w, 0, 0, h, x, y), drawObject(name), popGraphicsState());
}

/** PNG's Up filter on every row (filter byte 2), as a PDF writer with /Predictor 15 would. */
function upFiltered(pixels, width, height, channels) {
  const row = width * channels;
  const out = new Uint8Array((row + 1) * height);
  for (let y = 0; y < height; y++) {
    out[y * (row + 1)] = 2;
    for (let i = 0; i < row; i++) {
      const above = y ? pixels[(y - 1) * row + i] : 0;
      out[y * (row + 1) + 1 + i] = (pixels[y * row + i] - above) & 255;
    }
  }
  return out;
}

async function personal() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  doc.setTitle('Tenancy for Erika Mustermann');
  doc.setAuthor('Erika Mustermann');
  doc.setSubject('Flat 3, Mustermannweg 5');
  doc.setKeywords(['tenancy', 'Mustermann']);
  doc.setCreator('Fundus test samples');
  // An XMP packet that names her too.
  const xmp = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator><rdf:Seq><rdf:li>Erika Mustermann</rdf:li></rdf:Seq></dc:creator></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;
  const meta = doc.context.stream(xmp, { Type: 'Metadata', Subtype: 'XML' });
  doc.catalog.set(PDFName.of('Metadata'), doc.context.register(meta));

  const one = doc.addPage(A4);
  one.drawText('Tenancy agreement', { x: 60, y: 760, size: 26, font: bold });
  // The name as two runs on one line, as many writers split it.
  one.drawText('Tenant:', { x: 60, y: 700, size: 13, font: bold });
  one.drawText('Erika', { x: 130, y: 700, size: 13, font });
  one.drawText('Mustermann', { x: 166.5, y: 700, size: 13, font });
  lines(one, font, 60, 676, 13, ['Address: Mustermannweg 5, 12345 Berlin', 'IBAN: DE89 3704 0044 0532 0130 00', 'Date of birth: 12.08.1964', 'Signed by Erika Mustermann on 01.10.2026.']);
  lines(one, font, 60, 560, 11, ['The flat is let from the first of November for an open term.', 'Either side may end it with three months’ notice in writing.']);

  const two = doc.addPage(A4);
  two.drawText('Terms', { x: 60, y: 760, size: 26, font: bold });
  lines(two, font, 60, 710, 12, ['The tenant pays the rent on the first day of each month.', 'Pets are allowed with the landlord’s consent.', 'The deposit is three months’ rent.']);

  const three = doc.addPage(A4);
  three.drawText('Annex for Erika Mustermann', { x: 60, y: 760, size: 22, font: bold });
  lines(three, font, 60, 715, 12, ['Inventory list: two keys, one fridge, a kitchen table.']);
  three.setRotation(degrees(90));
  return doc.save({ updateFieldAppearances: false });
}

async function photos(p) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const big = await doc.embedJpg(await readFile(p('photo.jpg')));
  const mid = await doc.embedJpg(await readFile(p('mid.jpg')));
  const grey = await doc.embedJpg(await readFile(p('pdf4-grey.jpg')));

  const one = doc.addPage(A4);
  one.drawText('Holiday report', { x: 60, y: 770, size: 26, font: bold });
  lines(one, font, 60, 735, 12, ['Day one: the coast at sunrise, from the hill above the harbour.']);
  // 3840 px drawn 240 pt wide: 1152 dpi, far more than paper needs.
  one.drawImage(big, { x: 60, y: 560, width: 240, height: 135 });
  lines(one, font, 60, 530, 12, ['The same light the evening before, from the beach.']);

  const two = doc.addPage(A4);
  two.drawText('Day two', { x: 60, y: 770, size: 26, font: bold });
  two.drawImage(mid, { x: 40, y: 380, width: 515, height: (515 * mid.height) / mid.width });
  lines(two, font, 60, 340, 12, ['Across the page: the bay from the ferry.']);

  const three = doc.addPage(A4);
  three.drawText('Day three', { x: 60, y: 770, size: 26, font: bold });
  three.drawImage(grey, { x: 60, y: 420, width: 300, height: (300 * grey.height) / grey.width });
  // A 16-bit image (a scanner's), which Shrink leaves as it is.
  const deep = new Uint8Array(64 * 64 * 3 * 2);
  for (let i = 0; i < deep.length; i += 2) deep[i] = (i / 2) % 256;
  const ref = doc.context.register(doc.context.flateStream(deep, { Type: 'XObject', Subtype: 'Image', Width: 64, Height: 64, ColorSpace: 'DeviceRGB', BitsPerComponent: 16 }));
  drawRaw(three, ref, 400, 420, 96, 96);
  lines(three, font, 60, 380, 12, ['In grey: the lighthouse. Beside it, the scanner’s colour chart.']);
  return doc.save();
}

async function png(p) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const photo = await doc.embedPng(await readFile(p('photo.png')));
  const alpha = await doc.embedPng(await readFile(p('pdf4-alpha.png')));

  const one = doc.addPage(A4);
  one.drawText('Screens and scans', { x: 60, y: 770, size: 26, font: bold });
  one.drawImage(photo, { x: 40, y: 420, width: 515, height: (515 * photo.height) / photo.width });
  lines(one, font, 60, 390, 12, ['A PNG put in as it is: Flate, RGB, 8 bits.']);
  one.drawImage(alpha, { x: 60, y: 160, width: 240, height: 135 });
  lines(one, font, 320, 200, 12, ['Beside it: one with an alpha channel.']);

  // A 600 × 400 gradient filtered with PNG's Up predictor, written as a PDF writer would.
  const [w, h] = [600, 400];
  const px = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      px[i] = (x * 255) / w;
      px[i + 1] = (y * 255) / h;
      px[i + 2] = 128 + 100 * Math.sin((x + y) / 37);
    }
  // Grain, as a scan has: without it a gradient packs so small Shrink would leave it alone.
  let seed = 3;
  for (let i = 0; i < px.length; i++) {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    px[i] = Math.max(0, Math.min(255, px[i] + (seed >>> 27) - 16));
  }
  const stream = doc.context.stream(zlibSync(upFiltered(px, w, h, 3)), {
    Type: 'XObject', Subtype: 'Image', Width: w, Height: h, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, Filter: 'FlateDecode',
    DecodeParms: { Predictor: 15, Colors: 3, BitsPerComponent: 8, Columns: w },
  });
  const two = doc.addPage(A4);
  two.drawText('A filtered one', { x: 60, y: 770, size: 26, font: bold });
  drawRaw(two, doc.context.register(stream), 60, 380, 450, 300);
  lines(two, font, 60, 350, 12, ['Flate with the PNG Up predictor.']);
  return doc.save();
}

async function text() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  for (let n = 1; n <= 4; n++) {
    const page = doc.addPage(A4);
    page.drawText(`Chapter ${n}`, { x: 60, y: 770, size: 24, font });
    lines(page, font, 60, 730, 12, Array.from({ length: 30 }, (_, i) => `Line ${i + 1} of chapter ${n}: nothing here but words, set in Times.`));
  }
  return doc.save();
}

async function six() {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  for (let n = 1; n <= 6; n++) {
    const page = doc.addPage(A4);
    page.drawRectangle({ x: 30, y: 30, width: A4[0] - 60, height: A4[1] - 60, borderColor: rgb(0, 0, 0), borderWidth: 3 });
    page.drawText(`Page ${n}`, { x: 70, y: 700, size: 64, font: bold });
    page.drawText(String(n), { x: 220, y: 280, size: 220, font: bold, color: rgb(0.6, 0.6, 0.6) });
  }
  doc.getPage(3).setRotation(degrees(90));
  // A title the booklet carries along.
  doc.setTitle('Six pages');
  // Without object streams, so the home can count its pages from the bytes (detect.ts).
  return doc.save({ useObjectStreams: false });
}

async function scan(p) {
  const doc = await PDFDocument.create();
  const photo = await doc.embedJpg(await readFile(p('mid.jpg')));
  doc.addPage(A4).drawImage(photo, { x: 0, y: 0, width: A4[0], height: A4[1] });
  return doc.save();
}

async function deep(p) {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const photo = await doc.embedJpg(await readFile(p('mid.jpg')));
  const page = doc.addPage(A4);
  page.drawText('A scanner’s raw file', { x: 60, y: 770, size: 26, font: bold });
  page.drawImage(photo, { x: 60, y: 520, width: 300, height: (300 * photo.height) / photo.width });
  // 400 × 400 pixels of noise at 16 bits per colour: about 960 KB that nothing compresses.
  const noise = new Uint8Array(400 * 400 * 3 * 2);
  let seed = 7;
  for (let i = 0; i < noise.length; i++) {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    noise[i] = seed >>> 24;
  }
  const ref = doc.context.register(doc.context.flateStream(noise, { Type: 'XObject', Subtype: 'Image', Width: 400, Height: 400, ColorSpace: 'DeviceRGB', BitsPerComponent: 16 }));
  drawRaw(page, ref, 60, 120, 360, 360);
  return doc.save();
}

export default async function make({ p, ffmpeg }) {
  // A grey JPEG and a PNG with an alpha channel, for the photos inside the samples.
  ffmpeg('-i', p('mid.jpg'), '-vf', 'format=gray,scale=1200:-1', '-q:v', '3', p('pdf4-grey.jpg'));
  // A photo fading out at its edges: a radial gradient as its alpha channel.
  ffmpeg('-i', p('mid.jpg'), '-f', 'lavfi', '-i', 'gradients=s=640x360:c0=white:c1=black:type=radial:x0=320:y0=180:x1=0:y1=0', '-filter_complex', '[0]scale=640:360,format=rgba[a];[1]format=gray[m];[a][m]alphamerge', '-frames:v', '1', '-pix_fmt', 'rgba', p('pdf4-alpha.png'));
  await writeFile(p('pdf4-personal.pdf'), await personal());
  await writeFile(p('pdf4-photos.pdf'), await photos(p));
  await writeFile(p('pdf4-png.pdf'), await png(p));
  await writeFile(p('pdf4-text.pdf'), await text());
  await writeFile(p('pdf4-six.pdf'), await six());
  await writeFile(p('pdf4-scan.pdf'), await scan(p));
  await writeFile(p('pdf4-deep.pdf'), await deep(p));
  await rm(p('pdf4-grey.jpg'));
  await rm(p('pdf4-alpha.png'));
}
