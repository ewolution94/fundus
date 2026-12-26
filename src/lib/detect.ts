/**
 * Detection: whatever is dropped, pasted or picked on the home, the tools that take it come first,
 * each with its reason ("It's a HEIC: make it a JPG"). The reasons come from the thing itself: its
 * kind, its size, its pixels, whether it knows where it was taken.
 */

import { TOOLS, type Tool } from './catalog.ts';
import { kindOf, dimensions, formatBytes, pdfPages, isAudio, isMidi, isVideo, isSvg, isSheet, type Kind } from './files.ts';
import { readMeta } from './exif.ts';
import { shapes } from './shapes.ts';
import { shared } from './settings.svelte.ts';
import type { Item } from './inbox.svelte.ts';

export interface Suggestion {
  tool: Tool;
  why: { en: string; de: string };
}

const PHOTO: Kind[] = ['jpeg', 'png', 'webp', 'heic', 'avif', 'gif'];
const tool = (id: string) => TOOLS.find((t) => t.id === id)!;
const s = (id: string, en: string, de: string): Suggestion => ({ tool: tool(id), why: { en, de } });

async function forFile(file: File): Promise<Suggestion[]> {
  const kind = await kindOf(file);
  const mark = shared.decimal;
  if (PHOTO.includes(kind)) {
    const head = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
    const size = formatBytes(file.size, mark);
    const dims = dimensions(head);
    const meta = kind === 'heic' || kind === 'avif' ? readMeta(new Uint8Array(await file.arrayBuffer())) : readMeta(head);
    const out: Suggestion[] = [];
    // A PNG no camera made is most likely a screenshot.
    const screenshot = kind === 'png' && !meta.make && !meta.model;
    if (screenshot) out.push(s('frame', 'A screenshot: put it in a frame', 'Ein Screenshot: in einen Rahmen setzen'), s('ocr', 'Copy the text in it', 'Den Text darin kopieren'));
    if (kind === 'heic') out.push(s('convert', "It's a HEIC: make it a JPG", 'Ein HEIC: mach ein JPG daraus'));
    else if (kind === 'avif' || kind === 'webp') out.push(s('convert', `It's a ${kind.toUpperCase()}: make it a JPG`, `Ein ${kind.toUpperCase()}: mach ein JPG daraus`));
    if (file.size > 1e6) out.push(s('shrink', `${size}: make it smaller`, `${size}: mach es kleiner`));
    if (meta.gps) out.push(s('location', 'It knows where it was taken', 'Es weiß, wo es aufgenommen wurde'));
    if (dims) out.push(s('resize', `${dims.width} × ${dims.height}: make it fit`, `${dims.width} × ${dims.height}: passend machen`));
    else out.push(s('resize', 'Make it fit: a size, a crop', 'Passend machen: Größe, Zuschnitt'));
    if (kind !== 'heic' && kind !== 'avif' && kind !== 'webp') out.push(s('convert', 'Save it as another format', 'In einem anderen Format speichern'));
    if (file.size <= 1e6) out.push(s('shrink', `${size}: smaller still`, `${size}: noch kleiner`));
    if (!meta.gps) out.push(s('location', 'See what it gives away', 'Sieh, was es verrät'));
    out.push(s('cutout', 'Cut out its subject', 'Das Motiv freistellen'));
    if (dims && Math.max(dims.width, dims.height) < 1600) out.push(s('upscale', `${dims.width} × ${dims.height}: make it bigger`, `${dims.width} × ${dims.height}: größer machen`));
    if (!screenshot) out.push(s('ocr', 'Copy the text in it', 'Den Text darin kopieren'));
    out.push(s('blur', 'Hide a face or a number', 'Ein Gesicht oder eine Nummer verbergen'));
    if (dims && dims.width >= dims.height * 2) out.push(s('carousel', 'Wide: slice it for a carousel', 'Breit: für ein Karussell zerschneiden'));
    out.push(s('topdf', 'Put it in a PDF', 'In ein PDF legen'));
    if (dims && Math.abs(dims.width - dims.height) <= Math.max(dims.width, dims.height) / 10) out.push(s('icons', 'Square: make icons from it', 'Quadratisch: Icons daraus machen'));
    out.push(s('colours', 'Pick a colour from it', 'Eine Farbe daraus wählen'));
    out.push(s('qr', 'Read a QR code in it', 'Einen QR-Code darin lesen'));
    out.push(s('meme', 'Put a caption on it', 'Text draufschreiben'));
    if (kind !== 'png') out.push(s('frame', 'Put it on a ground, in a frame', 'Auf einen Grund, in einen Rahmen'));
    if (!dims || Math.max(dims.width, dims.height) >= 1600) out.push(s('upscale', 'Make it bigger, sharpened', 'Größer machen, geschärft'));
    out.push(s('songvideo', 'Put a song to it: a video', 'Mit einem Song ein Video daraus machen'));
    return out;
  }
  if (kind === 'pdf') {
    const n = pdfPages(new Uint8Array(await file.arrayBuffer())) || 1;
    const size = formatBytes(file.size, mark);
    const big = file.size > 2e6 ? [s('pdfshrink', `${size}: make it smaller`, `${size}: kleiner machen`)] : [];
    return [
      ...big,
      s('arrange', n > 1 ? `${n} pages: reorder, split or merge` : 'Merge it with another, rotate it', n > 1 ? `${n} Seiten: sortieren, teilen, zusammenfügen` : 'Mit einem anderen zusammenfügen, drehen'),
      s('sign', 'Sign it, add the date', 'Unterschreiben, Datum dazu'),
      s('redact', 'Black out names or numbers in it, for real', 'Namen oder Nummern darin schwärzen, wirklich'),
      s('pdfstamp', n > 1 ? 'Number its pages, stamp it' : 'Stamp it: “Kopie”, a line', n > 1 ? 'Seiten nummerieren, stempeln' : 'Stempeln: „Kopie“, eine Zeile'),
      s('pdfimg', n > 1 ? `Every page as a photo (${n})` : 'The page as a photo', n > 1 ? `Jede Seite als Foto (${n})` : 'Die Seite als Foto'),
      ...(n >= 4 ? [s('booklet', `${n} pages: print them as a booklet`, `${n} Seiten: als Broschüre drucken`)] : []),
      ...(big.length ? [] : [s('pdfshrink', `${size}: smaller still`, `${size}: noch kleiner`)]),
    ];
  }
  if (isSvg(file)) return [s('convert', 'A vector picture: make it a PNG', 'Ein Vektorbild: mach ein PNG daraus'), s('icons', 'Make icons from it for a website', 'Icons für eine Website daraus machen'), s('svgo', 'Make its markup smaller', 'Den Code kleiner machen')];
  if (isMidi(file)) return [await forMidi(file)];
  if (isAudio(file)) {
    const ext = (file.name.match(/\.(\w+)$/)?.[1] ?? 'audio').toUpperCase();
    const louder = s('loudness', 'How loud is it? LUFS, and as loud as Spotify wants', 'Wie laut ist es? LUFS, und so laut, wie Spotify es will');
    const cut = s('songcut', 'Keep a part of it, cut on the second or the bar', 'Einen Teil behalten, geschnitten auf die Sekunde oder den Takt');
    const film = s('songvideo', 'Make it a video with a picture', 'Mit einem Bild ein Video daraus machen');
    return ext === 'MP3' ? [cut, film, s('audio', 'An MP3: make it a WAV', 'Ein MP3: ein WAV daraus machen'), louder] : [s('audio', `${ext}: make it an MP3`, `${ext}: mach ein MP3 daraus`), cut, film, louder];
  }
  if (isVideo(file)) {
    const size = formatBytes(file.size, mark);
    // The sound tools only for a video with sound (or one whose sound can't be told); slow
    // motion only for a video with enough frames to stay smooth.
    const facts = await videoFacts(file);
    const sound = facts.sound !== false;
    const fast = facts.fps !== null && facts.fps >= 48;
    return [
      ...(file.size > 25e6 ? [s('vshrink', `${size}: make it fit an e-mail`, `${size}: passend für eine E-Mail`)] : []),
      s('trim', 'Cut its start and end', 'Anfang und Ende abschneiden'),
      ...(fast ? [s('fps', `${Math.round(facts.fps!)} fps: play it in slow motion`, `${Math.round(facts.fps!)} fps: als Zeitlupe abspielen`)] : []),
      s('gif', 'A stretch of it as a GIF', 'Ein Stück davon als GIF'),
      ...(file.size > 25e6 ? [] : [s('vshrink', `${size}: smaller still`, `${size}: noch kleiner`)]),
      ...(sound ? [s('audio', 'Keep its sound as an MP3', 'Den Ton als MP3 behalten'), s('loudness', 'How loud is its sound?', 'Wie laut ist sein Ton?')] : []),
    ];
  }
  if (/\.(sqlite3?|db3?)$/i.test(file.name) || new TextDecoder().decode(new Uint8Array(await file.slice(0, 16).arrayBuffer())) === 'SQLite format 3\0') return [s('sqlite', 'A SQLite database: see its tables', 'Eine SQLite-Datenbank: die Tabellen ansehen')];
  if (isSheet(file)) {
    const xlsx = /\.xlsx$/i.test(file.name);
    return [
      xlsx ? s('csv', 'An Excel file: save it as a CSV', 'Eine Excel-Datei: als CSV speichern') : s('csv', 'A CSV: open it properly, save it for Excel', 'Eine CSV: richtig öffnen, für Excel speichern'),
      s('csvjson', 'As JSON', 'Als JSON'),
    ];
  }
  if (/\.ya?ml$/i.test(file.name)) return [s('yaml', 'YAML: as JSON', 'YAML: als JSON')];
  if (/json/.test(file.type) || /\.json$/i.test(file.name)) return [s('json', 'Format and check it', 'Formatieren und prüfen'), s('yaml', 'As YAML', 'Als YAML'), s('csvjson', 'As a CSV', 'Als CSV'), s('hash', 'Its checksum', 'Die Prüfsumme')];
  if (file.type.startsWith('text/') || /\.(txt|md|markdown)$/i.test(file.name)) {
    const text = await file.text();
    if (/\.(md|markdown)$/i.test(file.name) || file.type === 'text/markdown') return [s('markdown', 'Markdown: see it formatted, paste it into a mail', 'Markdown: formatiert ansehen, in eine Mail einfügen'), ...forText(text).filter((x) => x.tool.id !== 'markdown')];
    // Bytes that aren't UTF-8 (a Windows-1252 file, say) come out as U+FFFD.
    const wrong = text.includes('\uFFFD') ? [s('umlauts', 'Read in the wrong encoding: fix its umlauts', 'Mit dem falschen Zeichensatz gelesen: Umlaute reparieren')] : [];
    return [...wrong, ...forText(text)];
  }
  return [s('hash', 'Its checksum, to compare with the download page', 'Die Prüfsumme, zum Vergleich mit der Download-Seite'), s('base64', 'As Base64', 'Als Base64')];
}

/** What a video's head says, read with Mediabunny (the Video shelf's reader, loaded only when a
 *  video comes in): whether it has a sound track, and how many frames a second it was filmed at.
 *  Either is null when it can't be told (a container it doesn't read, a slow file): then the sound
 *  tools are offered and the frame rate isn't spoken of. Asked once per file. */
export interface VideoFacts {
  sound: boolean | null;
  fps: number | null;
}
const facts = new WeakMap<File, Promise<VideoFacts>>();
export function videoFacts(file: File): Promise<VideoFacts> {
  let known = facts.get(file);
  if (!known) {
    known = (async (): Promise<VideoFacts> => {
      const { Input, BlobSource, ALL_FORMATS } = await import('mediabunny');
      const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
      try {
        if (!(await input.canRead())) return { sound: null, fps: null };
        const sound = (await input.getPrimaryAudioTrack()) !== null;
        const video = await input.getPrimaryVideoTrack();
        const rate = video ? await video.computeFrameRateMetrics().catch(() => null) : null;
        const guess = rate?.bestGuessFrameRate;
        return { sound, fps: typeof guess === 'number' && Number.isFinite(guess) && guess > 0 ? guess : null };
      } finally {
        input.dispose();
      }
    })();
    const late = new Promise<VideoFacts>((resolve) => setTimeout(() => resolve({ sound: null, fps: null }), 3000));
    known = Promise.race([known.catch((): VideoFacts => ({ sound: null, fps: null })), late]);
    facts.set(file, known);
  }
  return known;
}

/** A MIDI file's reason, from what's in it: how many tracks and at what tempo, or that one track
 *  holds several instruments. The reader loads only when a MIDI file comes in. */
async function forMidi(file: File): Promise<Suggestion> {
  try {
    const { read, lanes, formatBpm } = await import('../tools/midi/midi.ts');
    const song = read(new Uint8Array(await file.arrayBuffer()));
    const bpm = formatBpm(song.tempos[0].bpm);
    const n = lanes(song, true).length;
    if (song.splittable && lanes(song, false).length === 1) return s('midi', `One track, ${n} instruments: split them`, `Eine Spur, ${n} Instrumente: trennen`);
    return n === 1
      ? s('midi', `One track at ${bpm} BPM: see its notes`, `Eine Spur mit ${bpm} BPM: die Noten ansehen`)
      : s('midi', `${n} tracks at ${bpm} BPM: see them before you import`, `${n} Spuren mit ${bpm} BPM: ansehen, bevor du importierst`);
  } catch {
    return s('midi', 'MIDI: see its tracks before you import', 'MIDI: die Spuren ansehen, bevor du importierst');
  }
}

/** A pasted date as ISO (`2026-10-31`), from 31.10.2026 or 10/31/2026; the rest as typed. */
function dayOf(text: string): string {
  const t = text.trim();
  const de = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/);
  const us = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  const year = (y: string) => (y.length === 2 ? (Number(y) > 50 ? '19' : '20') + y : y);
  if (de) return `${year(de[3])}-${de[2].padStart(2, '0')}-${de[1].padStart(2, '0')}`;
  if (us) return `${year(us[3])}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}`;
  return t;
}

function forText(text: string): Suggestion[] {
  const kinds = shapes(text);
  const out: Suggestion[] = [];
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (kinds.includes('mojibake')) out.push(s('umlauts', 'These umlauts look broken: fix them', 'Diese Umlaute sehen kaputt aus: reparieren'));
  if (kinds.includes('invisible')) out.push(s('invisible', 'It hides characters you can’t see: find them', 'Darin verstecken sich Zeichen, die du nicht siehst: finden'));
  if (kinds.includes('fancy')) out.push(s('fancy', 'Fancy letters: make them plain again', 'Ausgefallene Buchstaben: wieder normal machen'));
  if (kinds.includes('personal')) out.push(s('scrub', 'Personal data in it: clean it before a chatbot', 'Persönliche Daten darin: vor dem Chatbot bereinigen'));
  if (kinds.includes('markdown')) out.push(s('markdown', 'Markdown: see it formatted, paste it into a mail', 'Markdown: formatiert ansehen, in eine Mail einfügen'));
  if (kinds.includes('svg')) out.push(s('svgo', 'SVG markup: make it smaller', 'SVG-Code: kleiner machen'));
  for (const k of kinds) {
    if (k === 'link') out.push(s('qr', 'A link: make it a QR code', 'Ein Link: mach einen QR-Code daraus'), s('url', 'Read or encode the link', 'Den Link lesen oder kodieren'));
    if (k === 'timestamp') out.push(s('stamp', 'A Unix time: see the date', 'Eine Unix-Zeit: das Datum dazu'));
    if (k === 'date') {
      out.push(s('dates', 'A date: days until, the week', 'Ein Datum: Tage bis dahin, die Woche'));
      const day = Date.parse(dayOf(text));
      if (day > Date.now()) out.push(s('clock', 'Count down to it on a flip clock', 'Auf einer Fallblattuhr runterzählen'));
      else if (day < Date.now()) out.push(s('life', 'A birthday? Your life in numbers', 'Ein Geburtstag? Dein Leben in Zahlen'));
      out.push(s('stamp', 'As a timestamp', 'Als Zeitstempel'));
      out.push(s('sun', 'Sunrise and sunset that day', 'Sonnenauf- und -untergang an dem Tag'));
    }
    if (k === 'list') {
      const n = text.split(/\r?\n/).filter((l) => l.trim()).length;
      out.push(s('random', `${n} lines: pick one, or make teams`, `${n} Zeilen: eine losen oder Teams bilden`));
    }
    if (k === 'easing') out.push(s('easing', 'A timing curve: see and change it', 'Eine Zeitkurve: ansehen und ändern'));
    if (k === 'shadow') out.push(s('shadows', 'A shadow: see and smooth it', 'Ein Schatten: ansehen und glätten'));
    if (k === 'json') {
      out.push(s('json', 'JSON: format and check it', 'JSON: formatieren und prüfen'), s('yaml', 'As YAML', 'Als YAML'));
      if (text.trim().startsWith('[')) out.push(s('csvjson', 'As a CSV', 'Als CSV'));
    }
    if (k === 'csv') out.push(s('csv', 'Rows of a table: save them for Excel', 'Zeilen einer Tabelle: für Excel speichern'), s('csvjson', 'As JSON', 'Als JSON'));
    if (k === 'yaml') out.push(s('yaml', 'YAML: as JSON', 'YAML: als JSON'));
    if (k === 'jwt') out.push(s('jwt', 'A JWT: read it, check its signature', 'Ein JWT: lesen, Signatur prüfen'));
    if (k === 'colour') out.push(s('colours', 'A colour: every code and its contrast', 'Eine Farbe: jeder Code und ihr Kontrast'), s('scale', 'A scale from it, 50 to 950', 'Eine Skala daraus, 50 bis 950'));
    if (k === 'roman') out.push(s('words', 'Roman numerals: as a number', 'Römische Zahl: als Zahl'));
    if (k === 'bases') out.push(s('bases', 'In every base', 'In jeder Basis'));
    if (k === 'number') {
      out.push(s('percent', 'A number: VAT, percent', 'Eine Zahl: MwSt., Prozent'), s('units', 'In other units', 'In anderen Einheiten'), s('bill', 'Split it', 'Aufteilen'));
      out.push(s('words', 'In words, for a contract', 'In Worten, für einen Vertrag'));
      if (/^-?\d+$/.test(text.trim())) out.push(s('bases', 'In binary and hex', 'Binär und hex'));
    }
    if (k === 'uuid') out.push(s('uuid', 'A UUID: its version and time', 'Eine UUID: Version und Zeit'));
    if (k === 'base64') out.push(s('base64', 'Looks like Base64: decode it', 'Sieht nach Base64 aus: dekodieren'));
    if (k === 'text') {
      out.push(s('count', `${words} ${words === 1 ? 'word' : 'words'}: count them`, `${words} ${words === 1 ? 'Wort' : 'Wörter'}: zählen`));
      out.push(s('clean', 'Tidy its case and spacing', 'Schreibung und Abstände aufräumen'));
      if (!kinds.includes('personal') && words >= 12) out.push(s('scrub', 'Clean it before a chatbot', 'Vor dem Chatbot bereinigen'));
      out.push(s('compare', 'Compare it with another version', 'Mit einer anderen Fassung vergleichen'));
      if (words >= 80) out.push(s('prompter', 'Long enough to read out: a teleprompter', 'Lang genug zum Vorlesen: ein Teleprompter'));
      if (words <= 12 && !text.includes('\n')) out.push(s('fancy', 'In fancy letters', 'In ausgefallenen Buchstaben'));
      if (!kinds.includes('link')) out.push(s('qr', 'Put it in a QR code', 'In einen QR-Code packen'));
      out.push(s('hash', 'Its hash', 'Der Hash'));
    }
  }
  return out;
}

/**
 * The tools for what's in the inbox, each once, best reason first. The developer shelf's tools only
 * with its switch on.
 */
export async function suggest(items: Item[]): Promise<Suggestion[]> {
  const all: Suggestion[] = [];
  for (const item of items) all.push(...('file' in item ? await forFile(item.file) : forText(item.text)));
  const seen = new Set<string>();
  return all.filter((x) => {
    if (seen.has(x.tool.id) || (x.tool.chip === 'dev' && !shared.dev)) return false;
    seen.add(x.tool.id);
    return true;
  });
}

/** Whether a tool takes an item, after its catalogue entry's `accepts`. */
export async function accepts(t: Tool, item: Item): Promise<boolean> {
  if ('text' in item) {
    const k = shapes(item.text);
    return t.accepts.some((a) => (k as string[]).includes(a));
  }
  const kind = await kindOf(item.file);
  // A tool that takes sound takes a video for its sound: not one without.
  if (t.accepts.includes('audio/*') && isVideo(item.file) && !isAudio(item.file) && (await videoFacts(item.file)).sound === false) return false;
  return t.accepts.some((a) => {
    if (a === '*') return true;
    if (a === 'image/*') return PHOTO.includes(kind);
    if (a === 'application/pdf' || a === '.pdf') return kind === 'pdf';
    if (a === 'audio/*') return isAudio(item.file);
    if (a === 'video/*') return isVideo(item.file);
    if (a.startsWith('.')) return item.file.name.toLowerCase().endsWith(a);
    // A table is text too, but its rows go to the table tools, not Count words.
    if (a === 'text') return item.file.type.startsWith('text/') && !isSheet(item.file);
    return item.file.type === a;
  });
}
