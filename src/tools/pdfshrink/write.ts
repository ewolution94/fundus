// Shrink a PDF's work on the file, with pdf-lib: every picture the pages list (forms inside them
// followed), how big each is drawn, and the file written again with the pictures that are worth it
// replaced by smaller JPEGs. The JPEGs come from a codec handed in (a canvas in the page, a model of
// one in the tests); everything else stays as it was: text, fonts, drawings, links, the form, the
// file's details. Saved with object streams.

import type { PDFDocument as Doc, PDFRawStream as RawStream, PDFRef as Ref, PDFDict as Dict, PDFObject as Obj, PDFPage as Page, PDFName as Name, PDFBool as Bool, PDFArray as Arr } from 'pdf-lib';
import { unzlibSync, inflateSync } from 'fflate';
import { verdict, paints, multiply, drawnSize, targetSize, unpredict, toRgba, jpegInfo, worthIt, IDENTITY, type Facts, type Verdict, type Space, type Matrix, type Target, type Step, type Reason, type Predictor } from './pdfshrink.ts';

type Lib = typeof import('pdf-lib');

/** A picture in the file, as the pages use it. */
export interface Picture {
  ref: Ref;
  original: RawStream;
  facts: Facts;
  verdict: Verdict;
  /** The pages that list it, from 0. */
  pages: number[];
  /** The biggest it's drawn, in points along its width and height; null when no drawing was found. */
  drawn: { w: number; h: number } | null;
  /** The biggest page that lists it, in points. */
  page: { w: number; h: number };
  /** Its colour space when that can stay with an RGB JPEG (an ICC profile, CalRGB). */
  rgbSpace: Obj | null;
  predictor: Predictor | null;
}

/** Pixels to make a JPEG from: a JPEG's own bytes, or RGBA samples. */
export type Source = { kind: 'jpeg'; bytes: Uint8Array } | { kind: 'raw'; rgba: Uint8ClampedArray; width: number; height: number };

/** Makes a JPEG `width` × `height` of a source at a quality (0–1); throws when it can't read it. */
export type Codec = (source: Source, width: number, height: number, quality: number) => Promise<Uint8Array>;

// ── Reading ──────────────────────────────────────────────────────────────────────────────────

export async function survey(doc: Doc): Promise<Picture[]> {
  const lib = await import('pdf-lib');
  const { PDFName, PDFDict, PDFRawStream, PDFRef } = lib;
  const found = new Map<string, Picture>();
  const draws = new Map<string, Matrix[]>();

  const walk = (content: Uint8Array, resources: Dict | undefined, start: Matrix, measured: boolean, index: number, size: { w: number; h: number }, depth: number) => {
    const xobjects = resources?.lookupMaybe(PDFName.of('XObject'), PDFDict);
    if (!xobjects) return;
    const byName = new Map<string, Matrix[]>();
    if (measured) for (const p of paints(content, start)) byName.set(p.name, [...(byName.get(p.name) ?? []), p.m]);
    for (const [key, value] of xobjects.entries()) {
      const name = key.decodeText();
      const stream = doc.context.lookup(value);
      if (!(stream instanceof PDFRawStream)) continue;
      const subtype = stream.dict.lookup(PDFName.of('Subtype'));
      const used = byName.get(name) ?? [];
      if (subtype === PDFName.of('Image') && value instanceof PDFRef) {
        const tag = value.toString();
        let picture = found.get(tag);
        if (!picture) {
          picture = read(lib, doc, value, stream);
          found.set(tag, picture);
          draws.set(tag, []);
        }
        if (!picture.pages.includes(index)) picture.pages.push(index);
        picture.page = { w: Math.max(picture.page.w, size.w), h: Math.max(picture.page.h, size.h) };
        draws.get(tag)!.push(...used);
      } else if (subtype === PDFName.of('Form') && depth < 8) {
        const inner = decoded(lib, stream);
        if (!inner) continue;
        const own = stream.dict.lookupMaybe(PDFName.of('Resources'), PDFDict) ?? resources;
        const matrix = numbers(lib, stream.dict.lookup(PDFName.of('Matrix')), 6) as Matrix | null;
        // A form drawn several times is read for each; one never drawn still lists its pictures.
        if (used.length) for (const m of used) walk(inner, own, multiply(matrix ?? IDENTITY, m), true, index, size, depth + 1);
        else walk(inner, own, IDENTITY, false, index, size, depth + 1);
      }
    }
  };

  // Page by page, with a pause every few, so a long PDF doesn't freeze the page while it's read.
  const pages = doc.getPages();
  for (let index = 0; index < pages.length; index++) {
    const { width, height } = pages[index].getSize();
    walk(contentOf(lib, pages[index]), pages[index].node.Resources(), IDENTITY, true, index, { w: width, h: height }, 0);
    if (index % 4 === 3) await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }

  for (const [tag, picture] of found) {
    const sizes = draws.get(tag)!.map(drawnSize);
    if (sizes.length) picture.drawn = { w: Math.max(...sizes.map((s) => s.w)), h: Math.max(...sizes.map((s) => s.h)) };
  }
  return [...found.values()];
}

/** A page's content streams, decoded and joined. */
function contentOf(lib: Lib, page: Page): Uint8Array {
  const { PDFArray, PDFRawStream } = lib;
  const contents = page.node.Contents();
  const streams = contents instanceof PDFArray ? contents.asArray().map((r) => page.doc.context.lookup(r)) : [contents];
  const parts = streams.flatMap((s) => {
    const bytes = s instanceof PDFRawStream ? decoded(lib, s) : null;
    return bytes ? [bytes, new Uint8Array([10])] : [];
  });
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function decoded(lib: Lib, stream: RawStream): Uint8Array | null {
  try {
    return lib.decodePDFRawStream(stream).decode();
  } catch {
    return null;
  }
}

function numbers(lib: Lib, value: Obj | undefined, count: number): number[] | null {
  if (!(value instanceof lib.PDFArray) || value.size() !== count) return null;
  const out = value.asArray().map((v) => (v instanceof lib.PDFNumber ? v.asNumber() : NaN));
  return out.every(Number.isFinite) ? out : null;
}

/** What a picture's dictionary says, and so whether it can be written again. */
function read(lib: Lib, doc: Doc, ref: Ref, stream: RawStream): Picture {
  const { PDFName, PDFNumber, PDFArray, PDFDict, PDFBool } = lib;
  const d = stream.dict;
  const num = (key: string, fallback: number) => {
    const v = d.lookup(PDFName.of(key));
    return v instanceof PDFNumber ? v.asNumber() : fallback;
  };
  const filterObj = d.lookup(PDFName.of('Filter'));
  const filters = filterObj instanceof PDFName ? [filterObj.decodeText()] : filterObj instanceof PDFArray ? filterObj.asArray().map((f) => (doc.context.lookup(f) as Name | undefined)?.decodeText?.() ?? '?') : [];
  const stencil = d.lookup(PDFName.of('ImageMask')) instanceof PDFBool && (d.lookup(PDFName.of('ImageMask')) as Bool).asBoolean();
  const spaceObj = d.get(PDFName.of('ColorSpace'));
  const { space, rgbSpace } = colourSpace(lib, doc, spaceObj);
  const decode = numbers(lib, d.lookup(PDFName.of('Decode')), space === 'gray' ? 2 : 6);
  const decodeOther = d.has(PDFName.of('Decode')) && !(decode && decode.every((v, i) => v === i % 2));
  const colourKey = d.lookup(PDFName.of('Mask')) instanceof PDFArray;
  const facts: Facts = {
    width: num('Width', 0),
    height: num('Height', 0),
    bits: num('BitsPerComponent', stencil ? 1 : 8),
    filters,
    space,
    stencil,
    exact: decodeOther || colourKey,
    bytes: stream.contents.length,
  };
  let v = verdict(facts);
  let predictor: Predictor | null = null;
  if (v.ok && v.kind === 'jpeg') {
    const info = jpegInfo(stream.contents);
    if (!info) v = { ok: false, reason: 'broken' };
    else if (info.components === 4) v = { ok: false, reason: 'cmyk' };
    else if (info.components !== (space === 'gray' ? 1 : 3)) v = { ok: false, reason: 'other' };
  } else if (v.ok) {
    const parms = d.lookup(PDFName.of('DecodeParms'));
    const p = parms instanceof PDFArray ? doc.context.lookup(parms.get(0)) : parms;
    if (p instanceof PDFDict) {
      const pn = (key: string, fallback: number) => {
        const x = p.lookup(PDFName.of(key));
        return x instanceof PDFNumber ? x.asNumber() : fallback;
      };
      predictor = { predictor: pn('Predictor', 1), colors: pn('Colors', 1), bits: pn('BitsPerComponent', 8), columns: pn('Columns', 1) };
      if (predictor.predictor > 2 && predictor.predictor < 10) v = { ok: false, reason: 'other' };
    }
  }
  return { ref, original: stream, facts, verdict: v, pages: [], drawn: null, page: { w: 0, h: 0 }, rgbSpace, predictor };
}

function colourSpace(lib: Lib, doc: Doc, value: Obj | undefined): { space: Space; rgbSpace: Obj | null } {
  const { PDFName, PDFArray, PDFRawStream, PDFNumber } = lib;
  const obj = value ? doc.context.lookup(value) : undefined;
  const name = obj instanceof PDFName ? obj.decodeText() : obj instanceof PDFArray ? (doc.context.lookup(obj.get(0)) as Name | undefined)?.decodeText?.() : undefined;
  switch (name) {
    case 'DeviceGray':
    case 'G':
    case 'CalGray':
      return { space: 'gray', rgbSpace: null };
    case 'DeviceRGB':
    case 'RGB':
      return { space: 'rgb', rgbSpace: null };
    case 'CalRGB':
      return { space: 'rgb', rgbSpace: value! };
    case 'DeviceCMYK':
    case 'CMYK':
    case 'Separation':
    case 'DeviceN':
      return { space: 'cmyk', rgbSpace: null };
    case 'Indexed':
    case 'I':
      return { space: 'indexed', rgbSpace: null };
    case 'ICCBased': {
      const profile = doc.context.lookup((obj as Arr).get(1));
      const n = profile instanceof PDFRawStream ? profile.dict.lookup(PDFName.of('N')) : undefined;
      const count = n instanceof PDFNumber ? n.asNumber() : 0;
      if (count === 1) return { space: 'gray', rgbSpace: null };
      if (count === 3) return { space: 'rgb', rgbSpace: value! };
      if (count === 4) return { space: 'cmyk', rgbSpace: null };
      return { space: 'other', rgbSpace: null };
    }
    default:
      return { space: 'other', rgbSpace: null };
  }
}

/** The pixels of a picture that can be written again; null when they can't be read. */
export function sourceOf(p: Picture): Source | null {
  if (!p.verdict.ok) return null;
  if (p.verdict.kind === 'jpeg') return { kind: 'jpeg', bytes: p.original.contents };
  const colors = p.facts.space === 'gray' ? 1 : 3;
  let data: Uint8Array = p.original.contents;
  if (p.facts.filters[0] === 'FlateDecode') {
    try {
      data = unzlibSync(data);
    } catch {
      try {
        // Some writers leave out zlib's header or its checksum.
        data = inflateSync(data.subarray(2));
      } catch {
        return null;
      }
    }
  }
  if (p.predictor) data = unpredict(data, p.predictor);
  const rgba = toRgba(data, p.facts.width, p.facts.height, colors);
  return rgba ? { kind: 'raw', rgba, width: p.facts.width, height: p.facts.height } : null;
}

// ── Writing ──────────────────────────────────────────────────────────────────────────────────

/** What became of one picture in a write. */
export interface Outcome {
  picture: Picture;
  /** Left as it is: why; null when it was written again (or tried and kept, see `jpg`). */
  reason: Reason | null;
  target: Target | null;
  /** The new JPEG, when it replaced the old picture. */
  jpg: Uint8Array | null;
}

export interface Written {
  bytes: Uint8Array;
  outcomes: Outcome[];
}

/** JPEGs already made in this file, by picture, size and quality (null: it couldn't be read). */
export type Made = Map<string, Uint8Array | null>;

/**
 * The file with every picture that can be scaled to `step.dpi` and saved at `step.quality`, where the
 * new JPEG is worth it. The document is put back as it came afterwards, so the next write starts from
 * the original pictures. `alive` stops a write that's no longer wanted (null comes back).
 */
export async function writeAt(doc: Doc, pictures: Picture[], step: Step, codec: Codec, made: Made, progress?: (n: number, total: number) => void, alive: () => boolean = () => true): Promise<Written | null> {
  const lib = await import('pdf-lib');
  const outcomes: Outcome[] = [];
  const todo = pictures.filter((p) => p.verdict.ok);
  let n = 0;
  try {
    for (const p of pictures) {
      if (!p.verdict.ok) {
        outcomes.push({ picture: p, reason: p.verdict.reason, target: null, jpg: null });
        continue;
      }
      const target = targetSize(p.facts.width, p.facts.height, p.drawn, p.page, step.dpi);
      const key = `${p.ref.toString()}|${target.width}x${target.height}|${step.quality}`;
      let jpg = made.get(key);
      if (jpg === undefined) {
        progress?.(++n, todo.length);
        const source = sourceOf(p);
        jpg = null;
        if (source) {
          try {
            jpg = await codec(source, target.width, target.height, step.quality);
          } catch {
            jpg = null;
          }
        }
        made.set(key, jpg);
        if (!alive()) return null;
      }
      if (!jpg) {
        outcomes.push({ picture: p, reason: 'broken', target, jpg: null });
        continue;
      }
      if (!worthIt(p.facts.bytes, jpg.length)) {
        outcomes.push({ picture: p, reason: null, target, jpg: null });
        continue;
      }
      doc.context.assign(p.ref, replacement(lib, doc, p, jpg, target));
      outcomes.push({ picture: p, reason: null, target, jpg });
    }
    const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false, updateFieldAppearances: false });
    return { bytes, outcomes };
  } finally {
    for (const p of pictures) doc.context.assign(p.ref, p.original);
  }
}

/** The picture's new stream: the JPEG, its size, and everything of the old dictionary that still holds. */
function replacement(lib: Lib, doc: Doc, p: Picture, jpg: Uint8Array, target: Target): RawStream {
  const { PDFName, PDFNumber, PDFRawStream } = lib;
  const dict = doc.context.obj({}) as Dict;
  // What described the old pixels goes; the soft mask (transparency), a stencil mask, the rendering
  // intent, optional content and the rest stay.
  const gone = new Set(['Width', 'Height', 'BitsPerComponent', 'ColorSpace', 'Filter', 'DecodeParms', 'Length', 'Decode', 'Metadata', 'Alternates', 'DL']);
  for (const [key, value] of p.original.dict.entries()) if (!gone.has(key.decodeText())) dict.set(key, value);
  dict.set(PDFName.of('Width'), PDFNumber.of(target.width));
  dict.set(PDFName.of('Height'), PDFNumber.of(target.height));
  dict.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8));
  dict.set(PDFName.of('ColorSpace'), p.rgbSpace ?? PDFName.of('DeviceRGB'));
  dict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
  dict.set(PDFName.of('Length'), PDFNumber.of(jpg.length));
  return PDFRawStream.of(dict, jpg);
}
