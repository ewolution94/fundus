// Optimise an SVG: SVGO's preset-default with the switches people reach for, the precision of the
// numbers, several passes; the result as markup and as a data URI for CSS. Plain TypeScript with
// erasable types; svgo's browser build has no DOM in it, so the tests run this in node as it is.

import { optimize } from 'svgo/browser';

export interface Options {
  /** Decimal places kept in numbers, 1 to 5 (SVGO's floatPrecision; its own default is 3). */
  precision: number;
  /** Run again until nothing changes. */
  multipass: boolean;
  /** Shorten ids and drop the unused ones. Off when a stylesheet or a script outside finds them. */
  cleanupIds: boolean;
  /** #ff0000 → red, rgb() → hex. */
  convertColors: boolean;
  /** Move <style> rules onto the elements they style. */
  inlineStyles: boolean;
  /** Take width and height off the root (the viewBox stays), so CSS sizes it. */
  removeDimensions: boolean;
  /** Keep <title> and <desc> (what a screen reader says). */
  keepMeta: boolean;
  /** One element a line, indented: bigger, but readable. */
  pretty: boolean;
}

export const DEFAULTS: Options = {
  precision: 3,
  multipass: true,
  cleanupIds: true,
  convertColors: true,
  inlineStyles: true,
  removeDimensions: false,
  keepMeta: true,
  pretty: false,
};

export const PRECISIONS = [1, 2, 3, 4, 5] as const;

const clampPrecision = (n: number) => (Number.isFinite(n) ? Math.min(5, Math.max(1, Math.round(n))) : 3);

/** SVGO's config for the options. The viewBox is never taken off (removeViewBox isn't in SVGO 4's
 *  preset, and isn't added): without it an SVG can't be scaled. */
export function config(o: Options) {
  const overrides: Record<string, false | Record<string, unknown>> = {};
  if (!o.cleanupIds) overrides.cleanupIds = false;
  if (!o.convertColors) overrides.convertColors = false;
  if (!o.inlineStyles) overrides.inlineStyles = false;
  // The preset's removeDesc takes only an empty <desc> or an editor's "Created with …": off, every
  // <desc> stays; with the switch off, every one goes, with the titles.
  overrides.removeDesc = o.keepMeta ? false : { removeAny: true };
  const plugins: (string | { name: string; params?: Record<string, unknown> })[] = [{ name: 'preset-default', params: { overrides } }];
  if (!o.keepMeta) plugins.push('removeTitle');
  if (o.removeDimensions) plugins.push('removeDimensions');
  return {
    multipass: o.multipass,
    floatPrecision: clampPrecision(o.precision),
    js2svg: o.pretty ? { pretty: true, indent: 2, eol: 'lf' as const, finalNewline: true } : { eol: 'lf' as const },
    plugins,
  };
}

/** Where the markup stops being SVG, in words: "Line 3, column 14: Unexpected close tag". */
export interface Problem {
  line: number;
  column: number;
  reason: string;
}

export type Result = { data: string; problem?: undefined } | { data?: undefined; problem: Problem };

/** The optimised markup, or where it couldn't be read. */
export function run(svg: string, o: Options): Result {
  if (!looksLikeSvg(svg)) return { problem: { line: 1, column: 1, reason: 'no <svg> element' } };
  try {
    const { data } = optimize(svg, config(o) as Parameters<typeof optimize>[1]);
    if (!/<svg[\s>]/.test(data)) return { problem: { line: 1, column: 1, reason: 'no <svg> element' } };
    return { data };
  } catch (error) {
    const e = error as { line?: number; column?: number; reason?: string; message?: string };
    return { problem: { line: e.line ?? 1, column: e.column ?? 1, reason: e.reason ?? e.message ?? String(error) } };
  }
}

/** Ids SVGO left as they were because a stylesheet stayed in the file: its rules may find an element
 *  by its id, so cleanupIds does nothing then. inlineStyles runs before it and takes a <style> away
 *  once every rule has moved onto its element; what stays (a :hover, a media query, a class on
 *  several elements) keeps the ids too. */
export const idsKept = (data: string, o: Options) => o.cleanupIds && /<style\b[^>]*>(?!\s*<\/style>)/.test(data) && /\sid="/.test(data);

/** Markup with an <svg> element in it (after any declaration, doctype or comment). */
export const looksLikeSvg = (text: string) => /<svg[\s>]/i.test(text);

/** Bytes in UTF-8, what a file of it weighs. */
export const utf8Size = (text: string) => new TextEncoder().encode(text).length;

/** "−55 %": how much smaller; 0 when it grew. */
export const saved = (before: number, after: number) => (before > 0 ? Math.max(0, Math.round((1 - after / before) * 100)) : 0);

/** A data URI for CSS, URL-encoded the short way: only what a URL can't hold is escaped, and double
 *  quotes become single ones (when the markup has none of its own), so it fits in url("…"). */
export function dataUriUrl(svg: string): string {
  let s = svg.trim().replace(/\r?\n\s*/g, ' ');
  s = s.replace(/[%#<>?[\\\]^`{|}\u0000-\u001f]|[^\u0000-\u007e]/gu, (ch) => encodeURIComponent(ch));
  s = s.includes("'") ? s.replace(/"/g, '%22') : s.replace(/"/g, "'");
  return `data:image/svg+xml,${s}`;
}

/** The same in base64: longer by a third, but nothing in it needs escaping. */
export function dataUriBase64(svg: string): string {
  const bytes = new TextEncoder().encode(svg);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:image/svg+xml;base64,${btoa(bin)}`;
}
