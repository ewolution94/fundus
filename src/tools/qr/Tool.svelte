<!--
  F-401 Make a QR code: a link, guest Wi-Fi, a contact card or plain text, with its error correction;
  black on white, its small modules square, rounded, round or joined in lines, its finder corners
  square, rounded or round, a photo or an emoji in the middle if wanted (error correction H then);
  shown big (and in the lightbox), read back with jsQR before it's saved ("Scans", or what to change),
  saved as PNG (with its quiet zone) or SVG (both made before Save is tapped), the SVG copied. Scan: from a photo (jsQR) or the camera (BarcodeDetector where the browser has it, jsQR
  on the frames elsewhere). A scanned code is shown, never opened. The camera stops when the tool
  closes, Make is picked, or the page is hidden (and says so).
-->
<script lang="ts">
  import { untrack, tick } from 'svelte';
  import { CircleCheck } from '@lucide/svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import Check from '../../components/kit/Check.svelte';
  import DropWell from '../../components/kit/DropWell.svelte';
  import FileRow from '../../components/kit/FileRow.svelte';
  import CopyButton from '../../components/kit/CopyButton.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import NextTools from '../../components/kit/NextTools.svelte';
  import Enlarge from '../../components/kit/Enlarge.svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { formatBytes } from '../../lib/files.ts';
  import { texts, files, type Item } from '../../lib/inbox.svelte.ts';
  import type { Output } from '../../lib/save.ts';
  import { isPhoto, decode, draw, fit, makeCanvas, toBlob } from '../../lib/images.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import {
    link,
    looksLikeLink,
    wifi,
    vcard,
    matrix,
    lookPath,
    lookSvgFile,
    logoArea,
    squareEdges,
    pixels,
    scaleFor,
    parseScanned,
    scannedText,
    wellFormed,
    TooLong,
    type Ecc,
    type Auth,
    type Matrix,
    type Scanned,
    type Dots,
    type Corners,
    type Look,
  } from './qr.ts';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      mode: 'Mode',
      make: 'Make',
      scan: 'Scan',
      kind: 'Holds',
      link: 'Link',
      wifi: 'Wi-Fi',
      contact: 'Contact',
      text: 'Text',
      linkHolder: 'example.com',
      network: 'Network',
      password: 'Password',
      security: 'Security',
      wpa: 'WPA',
      wep: 'WEP',
      open: 'Open',
      hidden: 'Hidden network',
      hiddenHint: 'It doesn’t show in the list of networks',
      first: 'First name',
      last: 'Last name',
      phone: 'Phone',
      email: 'Email',
      org: 'Organisation',
      textHolder: 'Any text',
      ecc: 'Error correction',
      eccL: 'L 7 %',
      eccM: 'M 15 %',
      eccQ: 'Q 25 %',
      eccH: 'H 30 %',
      eccHint: 'More survives a smudge or a logo on top; the code gets denser.',
      emptyLink: 'Type a link: its code appears here.',
      emptyWifi: 'Type the network’s name and password: guests point their camera at the code and join.',
      emptyContact: 'Fill in a name, a number or an email: the code saves the contact on a phone.',
      emptyText: 'Type a text: its code appears here.',
      notLink: 'That doesn’t look like a link. For other words, choose Text.',
      shortWpa: 'A WPA password has 8 to 63 characters: phones won’t join with this one.',
      tooLong: 'Too much for one QR code: shorten it, or choose less error correction.',
      figure: 'Version {v} · {n} × {n} modules',
      format: 'Format',
      copySvg: 'Copy SVG',
      codeFor: 'QR code: {what}',
      dropScan: 'Drop a photo of a QR code here, or choose one',
      dropScanHint: 'A screenshot, a photo, a saved code. It stays on this device.',
      camera: 'Use the camera',
      cameraAgain: 'Scan again',
      paused: 'The camera stopped while the page was hidden.',
      stop: 'Stop the camera',
      pointAt: 'Point the camera at a QR code.',
      reading: 'Looking for a code in {name}…',
      none: 'No QR code found in {name}. Try a sharper photo, closer to the code.',
      notPicture: '{name} isn’t a picture this browser can open.',
      denied: 'The camera wasn’t allowed. Allow it for this site in the browser’s settings, or scan a photo instead.',
      noCamera: 'No camera found. Scan a photo instead.',
      cameraFailed: 'The camera didn’t start. Scan a photo instead.',
      noCameraHere: 'This browser can’t use a camera on this page. Scan a photo instead.',
      result: 'It says',
      fromFile: 'Read from {name}',
      fromCamera: 'Read by the camera',
      notOpened: 'Not opened: copy it if you trust where it leads.',
      yes: 'Yes',
      no: 'No',
      name: 'Name',
      title: 'Title',
      address: 'Address',
      url: 'Website',
      note: 'Note',
      again: 'Scan another',
      scanned: 'What it holds',
      dots: 'Dots',
      corners: 'Corners',
      square: 'Square',
      rounded: 'Rounded',
      round: 'Round',
      lines: 'Lines',
      logo: 'Logo',
      noLogo: 'None',
      photo: 'Photo',
      emoji: 'Emoji',
      dropLogo: 'Drop a photo here, or choose one',
      emojiField: 'Emoji for the middle',
      emojiHolder: 'Type an emoji',
      emojiHint: 'One emoji or letter; the last one typed counts.',
      opening: 'Opening {name}…',
      logoPhoto: 'Logo: {name}',
      eccLogo: 'H while a logo is in the middle: it restores the modules the logo covers.',
      tooLongLogo: 'Too much for one QR code with a logo: shorten it, or remove the logo.',
      test: 'Test scan',
      checking: 'Reading it back…',
      scans: 'Scans',
      scansHint: 'Read back on this device just now.',
      badBoth: 'It doesn’t scan like this: choose Square for {what}, or remove the logo.',
      badStyle: 'It doesn’t scan like this: choose Square for {what}.',
      badLogo: 'It doesn’t scan like this: remove the logo, or shorten what it holds.',
      badPlain: 'It doesn’t scan like this: shorten what it holds, or choose less error correction.',
      theDots: 'the dots',
      theCorners: 'the corners',
      dotsAndCorners: 'the dots and corners',
    },
    de: {
      mode: 'Modus',
      make: 'Erstellen',
      scan: 'Lesen',
      kind: 'Inhalt',
      link: 'Link',
      wifi: 'WLAN',
      contact: 'Kontakt',
      text: 'Text',
      linkHolder: 'beispiel.de',
      network: 'Netzwerk',
      password: 'Passwort',
      security: 'Sicherheit',
      wpa: 'WPA',
      wep: 'WEP',
      open: 'Offen',
      hidden: 'Verstecktes Netzwerk',
      hiddenHint: 'Es steht nicht in der Liste der Netzwerke',
      first: 'Vorname',
      last: 'Nachname',
      phone: 'Telefon',
      email: 'E-Mail',
      org: 'Firma',
      textHolder: 'Beliebiger Text',
      ecc: 'Fehlerkorrektur',
      eccL: 'L 7 %',
      eccM: 'M 15 %',
      eccQ: 'Q 25 %',
      eccH: 'H 30 %',
      eccHint: 'Mehr übersteht einen Fleck oder ein Logo darauf; der Code wird dichter.',
      emptyLink: 'Tipp einen Link: sein Code erscheint hier.',
      emptyWifi: 'Tipp Name und Passwort des Netzwerks: Gäste halten die Kamera auf den Code und sind drin.',
      emptyContact: 'Trag einen Namen, eine Nummer oder eine E-Mail ein: der Code speichert den Kontakt im Telefon.',
      emptyText: 'Tipp einen Text: sein Code erscheint hier.',
      notLink: 'Das sieht nicht nach einem Link aus. Für andere Wörter wähl Text.',
      shortWpa: 'Ein WPA-Passwort hat 8 bis 63 Zeichen: mit diesem verbinden sich Telefone nicht.',
      tooLong: 'Zu viel für einen QR-Code: kürz es, oder wähl weniger Fehlerkorrektur.',
      figure: 'Version {v} · {n} × {n} Module',
      format: 'Format',
      copySvg: 'SVG kopieren',
      codeFor: 'QR-Code: {what}',
      dropScan: 'Foto eines QR-Codes hier ablegen oder auswählen',
      dropScanHint: 'Ein Screenshot, ein Foto, ein gespeicherter Code. Es bleibt auf diesem Gerät.',
      camera: 'Kamera benutzen',
      cameraAgain: 'Noch mal lesen',
      paused: 'Die Kamera wurde angehalten, während die Seite verdeckt war.',
      stop: 'Kamera stoppen',
      pointAt: 'Halte die Kamera auf einen QR-Code.',
      reading: 'Suche einen Code in {name}…',
      none: 'Kein QR-Code in {name} gefunden. Versuch ein schärferes Foto, näher am Code.',
      notPicture: '{name} ist kein Bild, das dieser Browser öffnen kann.',
      denied: 'Die Kamera wurde nicht erlaubt. Erlaub sie für diese Seite in den Browser-Einstellungen, oder lies ein Foto.',
      noCamera: 'Keine Kamera gefunden. Lies stattdessen ein Foto.',
      cameraFailed: 'Die Kamera ist nicht angegangen. Lies stattdessen ein Foto.',
      noCameraHere: 'Dieser Browser kann auf dieser Seite keine Kamera benutzen. Lies stattdessen ein Foto.',
      result: 'Er sagt',
      fromFile: 'Gelesen aus {name}',
      fromCamera: 'Mit der Kamera gelesen',
      notOpened: 'Nicht geöffnet: kopier es, wenn du dem Ziel traust.',
      yes: 'Ja',
      no: 'Nein',
      name: 'Name',
      title: 'Titel',
      address: 'Adresse',
      url: 'Website',
      note: 'Notiz',
      again: 'Noch einen lesen',
      scanned: 'Was er enthält',
      dots: 'Punkte',
      corners: 'Ecken',
      square: 'Eckig',
      rounded: 'Abgerundet',
      round: 'Rund',
      lines: 'Linien',
      logo: 'Logo',
      noLogo: 'Keins',
      photo: 'Foto',
      emoji: 'Emoji',
      dropLogo: 'Foto hier ablegen oder auswählen',
      emojiField: 'Emoji für die Mitte',
      emojiHolder: 'Emoji tippen',
      emojiHint: 'Ein Emoji oder ein Buchstabe; das zuletzt getippte zählt.',
      opening: 'Öffne {name}…',
      logoPhoto: 'Logo: {name}',
      eccLogo: 'H, solange ein Logo in der Mitte ist: es stellt die Module wieder her, die das Logo verdeckt.',
      tooLongLogo: 'Zu viel für einen QR-Code mit Logo: kürz es, oder entferne das Logo.',
      test: 'Testscan',
      checking: 'Wird zurückgelesen…',
      scans: 'Lesbar',
      scansHint: 'Eben auf diesem Gerät zurückgelesen.',
      badBoth: 'So lässt er sich nicht lesen: wähl „Eckig“ für {what}, oder entferne das Logo.',
      badStyle: 'So lässt er sich nicht lesen: wähl „Eckig“ für {what}.',
      badLogo: 'So lässt er sich nicht lesen: entferne das Logo, oder kürz, was er enthält.',
      badPlain: 'So lässt er sich nicht lesen: kürz, was er enthält, oder wähl weniger Fehlerkorrektur.',
      theDots: 'die Punkte',
      theCorners: 'die Ecken',
      dotsAndCorners: 'Punkte und Ecken',
    },
  });

  type Kind = 'link' | 'wifi' | 'contact' | 'text';
  // What it makes and how are kept; what's typed into it is not.
  const o = remember('qr', {
    mode: 'make' as 'make' | 'scan',
    kind: 'link' as Kind,
    ecc: 'M' as Ecc,
    auth: 'WPA' as Auth,
    format: 'png' as 'png' | 'svg',
    dots: 'square' as Dots,
    corners: 'square' as Corners,
    logo: 'none' as 'none' | 'photo' | 'emoji',
  });
  untrack(() => {
    if (o.format !== 'png' && o.format !== 'svg') o.format = 'png';
    if (!['square', 'rounded', 'dots', 'lines'].includes(o.dots)) o.dots = 'square';
    if (!['square', 'rounded', 'round'].includes(o.corners)) o.corners = 'square';
    if (!['none', 'photo', 'emoji'].includes(o.logo)) o.logo = 'none';
  });

  let url = $state('');
  let net = $state({ ssid: '', password: '', hidden: false });
  let card = $state({ first: '', last: '', phone: '', email: '', org: '' });
  let plain = $state('');

  // ── Make ──────────────────────────────────────────────────────────────────────────────────

  /** What goes into the code, a problem with it, and a name for its files. */
  const payload = $derived.by((): { text: string; problem: string; name: string; label: string } => {
    if (o.kind === 'link') {
      if (!url.trim()) return { text: '', problem: '', name: '', label: '' };
      if (!looksLikeLink(url)) return { text: '', problem: w('notLink'), name: '', label: '' };
      const full = link(url);
      let host = 'link';
      try {
        host = new URL(full).hostname || 'link';
      } catch {}
      return { text: full, problem: '', name: host, label: full };
    }
    if (o.kind === 'wifi') {
      if (!net.ssid) return { text: '', problem: '', name: '', label: '' };
      const short = o.auth === 'WPA' && (net.password.length < 8 || net.password.length > 63);
      return { text: wifi({ ssid: net.ssid, password: net.password, auth: o.auth, hidden: net.hidden }), problem: short ? w('shortWpa') : '', name: `wifi-${net.ssid}`, label: net.ssid };
    }
    if (o.kind === 'contact') {
      const any = card.first.trim() || card.last.trim() || card.phone.trim() || card.email.trim() || card.org.trim();
      if (!any) return { text: '', problem: '', name: '', label: '' };
      const who = [card.first, card.last].map((s) => s.trim()).filter(Boolean).join(' ') || card.org.trim() || card.email.trim() || card.phone.trim();
      return { text: vcard({ ...card }), problem: '', name: who, label: who };
    }
    return { text: plain, problem: '', name: 'text', label: plain.slice(0, 40) };
  });

  const slug = (s: string) =>
    s
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'code';

  // ── The logo: a photo or an emoji, kept in memory only, drawn once into a square picture ──────

  type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
  /** A logo ready to draw: the picture, its PNG as a data: URL (the SVG carries it), and its shape. */
  interface Pic {
    canvas: AnyCanvas;
    url: string;
    aspect: number;
  }
  const PIC = 512;

  let photo = $state<(Pic & { name: string; meta: string }) | null>(null);
  let opening = $state('');
  let logoProblem = $state('');
  let emoji = $state('');
  let emojiPic = $state<Pic | null>(null);

  const dataUrl = (blob: Blob) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });

  async function picOf(canvas: AnyCanvas): Promise<Pic> {
    return { canvas, url: await dataUrl(await toBlob(canvas, 'image/png', 1)), aspect: canvas.width / canvas.height };
  }

  /** Every photo since the last one chosen: an older one still opening doesn't win. */
  let photoTurn = 0;
  async function choosePhoto(list: File[]) {
    const file = list[0];
    if (!file) return;
    const turn = ++photoTurn;
    logoProblem = '';
    opening = w('opening', { name: file.name });
    try {
      if (!(await isPhoto(file))) throw new Error('not a picture');
      const d = await decode(file);
      // The whole photo, never cut, its longer side PIC pixels: the code clears what its shape needs.
      const scale = Math.min(PIC / d.width, PIC / d.height);
      const canvas = makeCanvas(Math.max(1, Math.round(d.width * scale)), Math.max(1, Math.round(d.height * scale)));
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(d.bitmap, 0, 0, canvas.width, canvas.height);
      const meta = `${formatBytes(file.size, shared.decimal)} · ${d.width} × ${d.height}`;
      d.bitmap.close();
      const pic = await picOf(canvas);
      if (turn !== photoTurn) return;
      photo = { ...pic, name: file.name, meta };
    } catch {
      if (turn !== photoTurn) return;
      logoProblem = w('notPicture', { name: file.name });
    } finally {
      if (turn === photoTurn) opening = '';
    }
  }

  function removePhoto() {
    photoTurn++;
    photo = null;
    opening = '';
    logoProblem = '';
  }

  /** The last character typed (an emoji with its joiners and skin tone is one): typing another
   *  replaces it. */
  function lastGrapheme(text: string): string {
    const parts = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)].map((p) => p.segment).filter((p) => p.trim());
    return parts.at(-1) ?? '';
  }

  function typeEmoji(e: Event & { currentTarget: HTMLInputElement }) {
    emoji = lastGrapheme(e.currentTarget.value);
    e.currentTarget.value = emoji;
  }

  // The emoji drawn as large as the square holds, in the system's colour emoji.
  $effect(() => {
    const g = emoji;
    emojiPic = null;
    if (!g) return;
    let live = true;
    void (async () => {
      const canvas = makeCanvas(PIC, PIC);
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
      const font = (px: number) => `${px}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", ${getComputedStyle(document.body).fontFamily}`;
      ctx.font = font(400);
      const m = ctx.measureText(g);
      const w0 = m.actualBoundingBoxLeft + m.actualBoundingBoxRight || 400;
      const h0 = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent || 400;
      const px = Math.floor(400 * Math.min((PIC * 0.92) / w0, (PIC * 0.92) / h0));
      ctx.font = font(px);
      const n = ctx.measureText(g);
      ctx.fillStyle = '#000000';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(g, (PIC - (n.actualBoundingBoxRight - n.actualBoundingBoxLeft)) / 2, (PIC + (n.actualBoundingBoxAscent - n.actualBoundingBoxDescent)) / 2);
      const pic = await picOf(canvas);
      if (live) emojiPic = pic;
    })();
    return () => {
      live = false;
    };
  });

  const logoPic = $derived(o.logo === 'photo' ? photo : o.logo === 'emoji' ? emojiPic : null);
  const look = $derived<Look>({ dots: o.dots, corners: o.corners, logo: !!logoPic, aspect: logoPic?.aspect ?? 1 });
  // A logo covers modules: H restores them. The choice made stays for when the logo goes.
  const ecc = $derived<Ecc>(logoPic ? 'H' : o.ecc);

  const code = $derived.by((): { m: Matrix; name: string } | { error: string } | null => {
    if (!payload.text) return null;
    try {
      return { m: matrix(payload.text, ecc), name: `qr-${slug(payload.name)}` };
    } catch (error) {
      return { error: error instanceof TooLong ? (logoPic ? w('tooLongLogo') : w('tooLong')) : String(error) };
    }
  });
  const made = $derived(code && 'm' in code ? code : null);
  const path = $derived(made ? lookPath(made.m, look) : '');
  const logoBox = $derived(made && logoPic ? logoArea(made.m, look.aspect).box : null);
  const svg = $derived(made ? lookSvgFile(made.m, look, logoPic?.url ?? null) : '');

  /** The code on a canvas, `scale` pixels a module: crisp pixels for the plain look, the look's path
   *  (smoothed) otherwise, the logo on top. */
  function paint(m: Matrix, l: Look, pic: AnyCanvas | null, scale: number): AnyCanvas {
    const size = m.size * scale;
    const canvas = makeCanvas(size, size);
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
    if (squareEdges(l) && !l.logo) {
      const px = pixels(m, scale);
      ctx.putImageData(new ImageData(px.data, px.width, px.height), 0, 0);
      return canvas;
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = '#000000';
    ctx.fill(new Path2D(lookPath(m, l)));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (pic && l.logo) {
      // The picture fitted into its box, whole and centred (as the SVG's preserveAspectRatio does).
      const { box } = logoArea(m, l.aspect);
      const k = Math.min(box.w / pic.width, box.h / pic.height) * scale;
      const wpx = pic.width * k;
      const hpx = pic.height * k;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(pic, (box.x + box.w / 2) * scale - wpx / 2, (box.y + box.h / 2) * scale - hpx / 2, wpx, hpx);
    }
    return canvas;
  }

  /** Whether a QR reader gets the text back from these very pixels (jsQR, as Scan reads photos). */
  async function scans(canvas: AnyCanvas, text: string): Promise<boolean> {
    const { default: jsQR } = await import('jsqr');
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const hit = jsQR(img.data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' });
    return !!hit && scannedText(hit) === wellFormed(text);
  }

  // The PNG is made a moment after typing stops, and read back, so Save hands it out straight from
  // the tap and says beforehand whether it scans.
  let png = $state<Output | null>(null);
  let scan = $state<'checking' | 'ok' | 'bad'>('checking');
  $effect(() => {
    const c = made;
    const l = look;
    const pic = logoPic?.canvas ?? null;
    const text = payload.text;
    png = null;
    scan = 'checking';
    if (!c) return;
    let live = true;
    const timer = setTimeout(async () => {
      const canvas = paint(c.m, l, pic, scaleFor(c.m.size));
      const blob = await toBlob(canvas, 'image/png', 1);
      const ok = await scans(canvas, text).catch(() => false);
      if (!live) return;
      png = { blob, name: `${c.name}.png` };
      scan = ok ? 'ok' : 'bad';
    }, 120);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  });

  /** What to change when it doesn't scan: the look's choices first, then the logo, then the length. */
  const fix = $derived.by(() => {
    const styled = [o.dots !== 'square', o.corners !== 'square'];
    const what = styled[0] && styled[1] ? w('dotsAndCorners') : styled[0] ? w('theDots') : w('theCorners');
    if ((styled[0] || styled[1]) && logoPic) return w('badBoth', { what });
    if (styled[0] || styled[1]) return w('badStyle', { what });
    if (logoPic) return w('badLogo');
    return w('badPlain');
  });

  let preview = $state<SVGSVGElement | null>(null);
  // The SVG is ready as soon as the code is: Save hands out whichever is chosen.
  const svgOut = $derived<Output | null>(made ? { blob: new Blob([svg], { type: 'image/svg+xml' }), name: `${made.name}.svg` } : null);
  const outputs = $derived(o.format === 'svg' ? (svgOut ? [svgOut] : null) : png ? [png] : null);
  const nextItems = $derived(png ? [{ file: new File([png.blob], png.name, { type: 'image/png' }) }] : null);

  const emptyLine = $derived(o.kind === 'link' ? w('emptyLink') : o.kind === 'wifi' ? w('emptyWifi') : o.kind === 'contact' ? w('emptyContact') : w('emptyText'));

  // ── Scan ──────────────────────────────────────────────────────────────────────────────────

  let found = $state<{ what: Scanned; from: string } | null>(null);
  let scanNote = $state('');
  let scanBad = $state(false);
  let busy = $state(false);
  /** The camera stopped because the page was hidden: it says so, and the button offers it again. */
  let paused = $state(false);

  async function scanFiles(list: File[]) {
    const file = list[0];
    if (!file) return;
    stopCamera();
    paused = false;
    found = null;
    scanBad = false;
    scanNote = w('reading', { name: file.name });
    busy = true;
    try {
      if (!(await isPhoto(file))) throw new Error('not a picture');
      const d = await decode(file);
      const { default: jsQR } = await import('jsqr');
      let text: string | null = null;
      // Big photos are read smaller first (quicker, and jsQR finds codes better at that size).
      const sizes = [...new Set([1600, 800, Math.min(Math.max(d.width, d.height), 3200)])];
      for (const max of sizes) {
        const size = fit(d.width, d.height, max, max);
        const canvas = draw(d.bitmap, size.width, size.height, 'image/jpeg');
        const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
        const img = ctx.getImageData(0, 0, size.width, size.height);
        const hit = jsQR(img.data, size.width, size.height, { inversionAttempts: 'attemptBoth' });
        if (hit) {
          text = scannedText(hit);
          break;
        }
        await new Promise((r) => setTimeout(r));
      }
      d.bitmap.close();
      if (text === null) {
        scanNote = w('none', { name: file.name });
        scanBad = true;
      } else {
        found = { what: parseScanned(text), from: w('fromFile', { name: file.name }) };
        scanNote = '';
      }
    } catch {
      scanNote = w('notPicture', { name: file.name });
      scanBad = true;
    } finally {
      busy = false;
    }
  }

  interface Detector {
    detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
  }
  type DetectorClass = { new (options: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> };

  let video = $state<HTMLVideoElement | null>(null);
  let stream: MediaStream | null = null;
  let filming = $state(false);
  let loop = 0;

  async function startCamera() {
    found = null;
    scanBad = false;
    scanNote = '';
    paused = false;
    if (!navigator.mediaDevices?.getUserMedia) {
      scanNote = w('noCameraHere');
      scanBad = true;
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    } catch (error) {
      const name = (error as DOMException)?.name;
      scanNote = name === 'NotAllowedError' || name === 'SecurityError' ? w('denied') : name === 'NotFoundError' || name === 'OverconstrainedError' ? w('noCamera') : w('cameraFailed');
      scanBad = true;
      return;
    }
    // Hidden while the browser asked (the phone locked): the camera doesn't start behind it.
    if (document.visibilityState === 'hidden') {
      stream.getTracks().forEach((track) => track.stop());
      stream = null;
      pause();
      return;
    }
    filming = true;
    scanNote = w('pointAt');
    await tick();
    if (!video || !stream) return;
    video.srcObject = stream;
    await video.play().catch(() => {});

    const Native = (globalThis as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
    let detector: Detector | null = null;
    if (Native) {
      try {
        if ((await Native.getSupportedFormats()).includes('qr_code')) detector = new Native({ formats: ['qr_code'] });
      } catch {}
    }
    const jsQR = detector ? null : (await import('jsqr')).default;
    const frame = makeCanvas(1, 1);
    const ctx = frame.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
    const id = ++loop;

    const look = async () => {
      if (id !== loop || !stream || !video) return;
      let text: string | null = null;
      if (video.readyState >= 2 && video.videoWidth) {
        try {
          if (detector) text = (await detector.detect(video))[0]?.rawValue ?? null;
          else if (jsQR) {
            const size = fit(video.videoWidth, video.videoHeight, 720, 720);
            frame.width = size.width;
            frame.height = size.height;
            ctx.drawImage(video, 0, 0, size.width, size.height);
            const img = ctx.getImageData(0, 0, size.width, size.height);
            const hit = jsQR(img.data, size.width, size.height, { inversionAttempts: 'dontInvert' });
            text = hit ? scannedText(hit) : null;
          }
        } catch {}
      }
      if (id !== loop) return;
      if (text !== null) {
        found = { what: parseScanned(text), from: w('fromCamera') };
        scanNote = '';
        stopCamera();
        return;
      }
      setTimeout(look, 200);
    };
    void look();
  }

  function stopCamera() {
    loop++;
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    if (video) video.srcObject = null;
    filming = false;
    if (scanNote === w('pointAt')) scanNote = '';
  }

  /** Stopped by a hidden page (a tab switch, the phone locked): said, not left sitting there. */
  function pause() {
    stopCamera();
    paused = true;
    scanBad = false;
    scanNote = w('paused');
  }

  // The camera never outlives the Scan side, the tool, or a hidden page.
  $effect(() => {
    if (o.mode !== 'scan')
      untrack(() => {
        stopCamera();
        if (paused) {
          paused = false;
          scanNote = '';
        }
      });
  });
  $effect(() => {
    const hide = () => {
      if (document.visibilityState === 'hidden' && filming) pause();
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      stopCamera();
    };
  });

  // What came from the home: a link (or any text) to make, a picture to read.
  const givenText = untrack(() => texts(items))[0];
  const givenFile = untrack(() => files(items))[0];
  if (givenFile) {
    o.mode = 'scan';
    void scanFiles([givenFile]);
  } else if (givenText !== undefined) {
    o.mode = 'make';
    if (looksLikeLink(givenText)) {
      o.kind = 'link';
      url = givenText.trim();
    } else {
      o.kind = 'text';
      plain = givenText;
    }
  }

  const fieldName = (key: Extract<Scanned, { kind: 'contact' }>['fields'][number]['key']) =>
    ({ name: w('name'), org: w('org'), phone: w('phone'), email: w('email'), url: w('url'), address: w('address'), title: w('title'), note: w('note') })[key];
</script>

<div class="qr">
  <Seg
    large
    label={w('mode')}
    value={o.mode}
    options={[
      { value: 'make', label: w('make') },
      { value: 'scan', label: w('scan') },
    ]}
    onchange={(m) => (o.mode = m)}
  />

  {#if o.mode === 'make'}
    <div class="cols make">
      <div class="stack side">
        <figure class="plate preview">
          <div class="frame code">
            {#if made}
              <svg
                bind:this={preview}
                viewBox="0 0 {made.m.size} {made.m.size}"
                shape-rendering={squareEdges(look) ? 'crispEdges' : 'geometricPrecision'}
                role="img"
                aria-label={w('codeFor', { what: payload.label })}
                data-dots={look.dots}
                data-corners={look.corners}
                data-logo={look.logo ? '' : undefined}
              >
                <rect width={made.m.size} height={made.m.size} fill="#fff" />
                <path d={path} fill="#000" />
                {#if logoBox && logoPic}<image href={logoPic.url} x={logoBox.x} y={logoBox.y} width={logoBox.w} height={logoBox.h} preserveAspectRatio="xMidYMid meet" />{/if}
              </svg>
              <Enlarge of={() => (png ? { source: png.blob, label: png.name } : preview ? { source: preview, label: w('codeFor', { what: payload.label }) } : null)} />
            {:else}
              <p class="note blank" class:bad={!!payload.problem || !!(code && 'error' in code)} role={payload.problem || (code && 'error' in code) ? 'alert' : undefined}>
                {code && 'error' in code ? code.error : payload.problem || emptyLine}
              </p>
            {/if}
          </div>
          {#if made}
            <figcaption>
              <code>{w('figure', { v: made.m.version, n: made.m.size - 8 })}</code>
              <span>{w(o.kind)}</span>
            </figcaption>
          {/if}
        </figure>
        {#if made}
          <div class="stack out">
            {#if payload.problem}<p class="note bad" role="alert">{payload.problem}</p>{/if}
            <dl class="spec">
              <div>
                <dt>{w('test')}</dt>
                <dd class="test" data-scan={scan} aria-live="polite">
                  {#if scan === 'ok'}
                    <b class="scans"><CircleCheck aria-hidden="true" />{w('scans')}</b>
                    <span class="note">{w('scansHint')}</span>
                  {:else if scan === 'bad'}
                    <p class="note bad" role="alert">{fix}</p>
                  {:else}
                    <span class="note">{w('checking')}</span>
                  {/if}
                </dd>
              </div>
              <div>
                <dt>{w('format')}</dt>
                <dd>
                  <Seg
                    label={w('format')}
                    value={o.format}
                    options={[
                      { value: 'png', label: 'PNG' },
                      { value: 'svg', label: 'SVG' },
                    ]}
                    onchange={(f) => (o.format = f)}
                  />
                </dd>
              </div>
            </dl>
            <SaveButton {outputs} busy={o.format === 'png' && !png} tool={tool.id} />
            <div class="acts">
              <CopyButton text={svg} variant="button" label={w('copySvg')} />
            </div>
            <NextTools items={nextItems} from={tool.id} prefer={['topdf', 'resize']} />
          </div>
        {/if}
      </div>

      <!-- On a phone: what it holds, the code, its look, then Save (the stacks fold into one column). -->
      <div class="stack side">
        <dl class="spec fields">
          <div>
            <dt>{w('kind')}</dt>
            <dd>
              <Seg
                label={w('kind')}
                value={o.kind}
                options={[
                  { value: 'link', label: w('link') },
                  { value: 'wifi', label: w('wifi') },
                  { value: 'contact', label: w('contact') },
                  { value: 'text', label: w('text') },
                ]}
                onchange={(k) => (o.kind = k)}
              />
            </dd>
          </div>
          {#if o.kind === 'link'}
            <div>
              <dt><label for="qr-link">{w('link')}</label></dt>
              <dd><input id="qr-link" class="field" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder={w('linkHolder')} bind:value={url} /></dd>
            </div>
          {:else if o.kind === 'wifi'}
            <div>
              <dt><label for="qr-ssid">{w('network')}</label></dt>
              <dd><input id="qr-ssid" class="field" autocomplete="off" autocapitalize="off" spellcheck="false" bind:value={net.ssid} /></dd>
            </div>
            <div>
              <dt>{w('security')}</dt>
              <dd>
                <Seg
                  label={w('security')}
                  value={o.auth}
                  options={[
                    { value: 'WPA', label: w('wpa') },
                    { value: 'WEP', label: w('wep') },
                    { value: 'nopass', label: w('open') },
                  ]}
                  onchange={(a) => (o.auth = a)}
                />
              </dd>
            </div>
            {#if o.auth !== 'nopass'}
              <div>
                <dt><label for="qr-pass">{w('password')}</label></dt>
                <dd><input id="qr-pass" class="field" autocomplete="off" autocapitalize="off" spellcheck="false" bind:value={net.password} /></dd>
              </div>
            {/if}
            <div>
              <dt></dt>
              <dd><Check checked={net.hidden} label={w('hidden')} hint={w('hiddenHint')} onchange={(v) => (net.hidden = v)} /></dd>
            </div>
          {:else if o.kind === 'contact'}
            <div>
              <dt><label for="qr-first">{w('first')}</label></dt>
              <dd><input id="qr-first" class="field" autocomplete="off" bind:value={card.first} /></dd>
            </div>
            <div>
              <dt><label for="qr-last">{w('last')}</label></dt>
              <dd><input id="qr-last" class="field" autocomplete="off" bind:value={card.last} /></dd>
            </div>
            <div>
              <dt><label for="qr-phone">{w('phone')}</label></dt>
              <dd><input id="qr-phone" class="field" type="tel" autocomplete="off" bind:value={card.phone} /></dd>
            </div>
            <div>
              <dt><label for="qr-email">{w('email')}</label></dt>
              <dd><input id="qr-email" class="field" type="email" autocomplete="off" autocapitalize="off" spellcheck="false" bind:value={card.email} /></dd>
            </div>
            <div>
              <dt><label for="qr-org">{w('org')}</label></dt>
              <dd><input id="qr-org" class="field" autocomplete="off" bind:value={card.org} /></dd>
            </div>
          {:else}
            <div>
              <dt><label for="qr-text">{w('text')}</label></dt>
              <dd><textarea id="qr-text" class="field" rows="4" placeholder={w('textHolder')} bind:value={plain}></textarea></dd>
            </div>
          {/if}
        </dl>
        <dl class="spec look">
          <div>
            <dt>{w('dots')}</dt>
            <dd>
              <Seg
                label={w('dots')}
                value={o.dots}
                options={[
                  { value: 'square', label: w('square') },
                  { value: 'rounded', label: w('rounded') },
                  { value: 'dots', label: w('round') },
                  { value: 'lines', label: w('lines') },
                ]}
                onchange={(v) => (o.dots = v)}
              />
            </dd>
          </div>
          <div>
            <dt>{w('corners')}</dt>
            <dd>
              <Seg
                label={w('corners')}
                value={o.corners}
                options={[
                  { value: 'square', label: w('square') },
                  { value: 'rounded', label: w('rounded') },
                  { value: 'round', label: w('round') },
                ]}
                onchange={(v) => (o.corners = v)}
              />
            </dd>
          </div>
          <div>
            <dt>{w('logo')}</dt>
            <dd class="logo">
              <Seg
                label={w('logo')}
                value={o.logo}
                options={[
                  { value: 'none', label: w('noLogo') },
                  { value: 'photo', label: w('photo') },
                  { value: 'emoji', label: w('emoji') },
                ]}
                onchange={(v) => (o.logo = v)}
              />
              {#if o.logo === 'photo'}
                {#if photo}
                  <FileRow name={photo.name} meta={photo.meta} thumb={photo.url} onremove={removePhoto} />
                {:else}
                  <DropWell compact accept="image/*,.heic,.heif" title={w('dropLogo')} onfiles={choosePhoto} />
                {/if}
                {#if opening}<p class="note" aria-live="polite">{opening}</p>{/if}
                {#if logoProblem}<p class="note bad" role="alert">{logoProblem}</p>{/if}
              {:else if o.logo === 'emoji'}
                <label class="sr" for="qr-emoji">{w('emojiField')}</label>
                <input id="qr-emoji" class="field emoji" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder={w('emojiHolder')} value={emoji} oninput={typeEmoji} />
                <span class="note">{w('emojiHint')}</span>
              {/if}
            </dd>
          </div>
          <div>
            <dt>{w('ecc')}</dt>
            <dd>
              <Seg
                label={w('ecc')}
                value={ecc}
                options={(['L', 'M', 'Q', 'H'] as const).map((v) => ({ value: v, label: w(`ecc${v}`), disabled: !!logoPic && v !== 'H' }))}
                onchange={(e) => (o.ecc = e)}
              />
              <span class="note">{logoPic ? w('eccLogo') : w('eccHint')}</span>
            </dd>
          </div>
        </dl>
      </div>
    </div>
  {:else}
    <div class="cols">
      <div class="stack">
        {#if filming}
          <div class="work cam">
            <!-- svelte-ignore a11y_media_has_caption -->
            <video bind:this={video} playsinline muted></video>
          </div>
          <button type="button" class="btn" onclick={stopCamera}>{w('stop')}</button>
        {:else}
          <DropWell accept="image/*,.heic,.heif" title={w('dropScan')} hint={w('dropScanHint')} onfiles={scanFiles} />
          <button type="button" class="btn ink cam-btn" onclick={startCamera} disabled={busy}>{paused ? w('cameraAgain') : w('camera')}</button>
        {/if}
        {#if scanNote}<p class="note" class:bad={scanBad} role={scanBad ? 'alert' : undefined} aria-live="polite">{scanNote}</p>{/if}
      </div>

      <div class="stack">
        {#if found}
          {@const s = found.what}
          <h2 class="h">{w('scanned')}<em>{found.from}</em></h2>
          <dl class="spec read">
            {#if s.kind === 'link'}
              <div>
                <dt>{w('link')}</dt>
                <dd><span class="mono-out val">{s.url}</span><CopyButton text={s.url} /></dd>
              </div>
            {:else if s.kind === 'wifi'}
              <div>
                <dt>{w('network')}</dt>
                <dd><span class="mono-out val">{s.ssid}</span><CopyButton text={s.ssid} /></dd>
              </div>
              {#if s.auth !== 'nopass'}
                <div>
                  <dt>{w('password')}</dt>
                  <dd><span class="mono-out val">{s.password}</span><CopyButton text={s.password} /></dd>
                </div>
              {/if}
              <div>
                <dt>{w('security')}</dt>
                <dd><span class="val">{s.auth === 'nopass' ? w('open') : s.auth}</span></dd>
              </div>
              <div>
                <dt>{w('hidden')}</dt>
                <dd><span class="val">{s.hidden ? w('yes') : w('no')}</span></dd>
              </div>
            {:else if s.kind === 'contact'}
              {#each s.fields as f, i (i)}
                <div>
                  <dt>{fieldName(f.key)}</dt>
                  <dd><span class="mono-out val">{f.value}</span><CopyButton text={f.value} /></dd>
                </div>
              {/each}
            {:else}
              <div>
                <dt>{w('text')}</dt>
                <dd><span class="mono-out val">{s.text}</span><CopyButton text={s.text} /></dd>
              </div>
            {/if}
          </dl>
          {#if s.kind === 'link'}<p class="note">{w('notOpened')}</p>{/if}
          <button type="button" class="btn again" onclick={() => (found = null)}>{w('again')}</button>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .qr {
    display: grid;
    gap: 18px;
  }

  /* The code is black on white whatever the theme: that's what a camera reads. */
  .code {
    padding: 18px;
    min-height: 260px;
  }

  .code svg {
    width: min(100%, 420px);
    height: auto;
    aspect-ratio: 1;
  }

  .blank {
    max-width: 34ch;
    text-align: center;
    padding: 20px;
  }

  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .cam {
    display: grid;
    place-items: center;
    background: var(--sunk);
    aspect-ratio: 4 / 3;
    overflow: hidden;
  }

  .cam video {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .cam-btn,
  .again {
    justify-self: start;
  }

  /* On a phone the two stacks fold into one column: what it holds, the code, its look, then Save. */
  @media (max-width: 759px) {
    .make > .side {
      display: contents;
    }

    .fields {
      order: 1;
    }

    .preview {
      order: 2;
    }

    .look {
      order: 3;
    }

    .out {
      order: 4;
    }
  }

  .test {
    gap: 2px;
  }

  .scans {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--ok);
    font-size: 15px;
    font-weight: 700;
  }

  .scans :global(svg) {
    width: 18px;
    height: 18px;
  }

  .logo {
    justify-items: stretch;
  }

  .logo > :global(.seg) {
    justify-self: start;
  }

  .emoji {
    width: min(100%, 240px);
  }

  .read {
    border-top: 0;
  }

  .read dd {
    grid-template-columns: minmax(0, 1fr) auto;
    display: grid;
    align-items: baseline;
    justify-items: stretch;
    gap: 10px;
  }

  .val {
    min-width: 0;
    font-size: 14px;
  }

  textarea.field {
    min-height: 110px;
  }
</style>
