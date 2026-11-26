// This browser: the facts a page can read, gathered by probe.ts, written out for a bug report.
// Plain TypeScript with erasable types and no DOM, so the tests run it in node.

import { formatBytes } from '../../lib/files.ts';
import type { DecimalMark } from '../../lib/numbers.ts';

/** A fact as the page reads it: JSON-able, so the JSON copy is the facts themselves. */
export type Raw = string | number | boolean | null | Raw[] | { [key: string]: Raw };
/** Grouped; a fact still being asked is undefined. */
export type Facts = Record<string, Record<string, Raw | undefined>>;

/** The groups, in the order they're shown, and the facts in each. */
export const GROUPS: [string, string[]][] = [
  ['screen', ['viewport', 'screen', 'available', 'dpr', 'safeArea', 'visualViewport', 'orientation', 'gamut', 'dynamicRange', 'colorDepth']],
  ['prefs', ['colorScheme', 'reducedMotion', 'contrast', 'reducedTransparency', 'reducedData', 'forcedColors']],
  ['input', ['pointer', 'anyPointer', 'hover', 'anyHover', 'touchPoints']],
  ['locale', ['languages', 'locale', 'timeZone', 'offset', 'hourCycle', 'dates', 'numbers']],
  ['device', ['cores', 'memory', 'storage']],
  ['browser', ['userAgent', 'brands', 'platform', 'mobile', 'highEntropy', 'displayMode', 'cookies', 'isolated', 'secure', 'pdfViewer']],
  ['codecs', ['h264', 'hevc', 'vp9', 'av1', 'aac', 'opus']],
  ['graphics', ['webgpu', 'webgl', 'webgl2']],
  ['features', ['viewTransitions', 'has', 'containerQueries', 'popover', 'anchor', 'navigation', 'nesting', 'startingStyle', 'subgrid', 'colorMix', 'scrollTimeline']],
];

/** The codecs checked: the container type for Media Source and the codec string for WebCodecs. */
export const CODECS: { key: string; name: string; kind: 'video' | 'audio'; mime: string; codec: string }[] = [
  { key: 'h264', name: 'H.264', kind: 'video', mime: 'video/mp4; codecs="avc1.640028"', codec: 'avc1.640028' },
  { key: 'hevc', name: 'HEVC', kind: 'video', mime: 'video/mp4; codecs="hvc1.1.6.L120.90"', codec: 'hvc1.1.6.L120.90' },
  { key: 'vp9', name: 'VP9', kind: 'video', mime: 'video/webm; codecs="vp09.00.40.08"', codec: 'vp09.00.40.08' },
  { key: 'av1', name: 'AV1', kind: 'video', mime: 'video/mp4; codecs="av01.0.08M.08"', codec: 'av01.0.08M.08' },
  { key: 'aac', name: 'AAC', kind: 'audio', mime: 'audio/mp4; codecs="mp4a.40.2"', codec: 'mp4a.40.2' },
  { key: 'opus', name: 'Opus', kind: 'audio', mime: 'audio/webm; codecs="opus"', codec: 'opus' },
];

/** The newer features, each tested the way a page would: their names are the web's own. */
export const FEATURES: { key: string; name: string }[] = [
  { key: 'viewTransitions', name: 'View Transitions' },
  { key: 'has', name: ':has()' },
  { key: 'containerQueries', name: 'Container queries' },
  { key: 'popover', name: 'Popover' },
  { key: 'anchor', name: 'Anchor positioning' },
  { key: 'navigation', name: 'Navigation API' },
  { key: 'nesting', name: 'CSS nesting' },
  { key: 'startingStyle', name: '@starting-style' },
  { key: 'subgrid', name: 'Subgrid' },
  { key: 'colorMix', name: 'color-mix()' },
  { key: 'scrollTimeline', name: 'Scroll-driven animations' },
];

/** "UTC+01:00" from getTimezoneOffset() (minutes west of UTC, so Berlin in winter is −60). */
export function utcOffset(minutesWest: number): string {
  const east = -minutesWest;
  const sign = east < 0 ? '−' : '+';
  const abs = Math.abs(east);
  return `UTC${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

/** A CSS length the probe read ("47px", "0px", "") as a whole number of pixels. */
export const px = (css: string) => {
  const n = parseFloat(css);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
};

export interface Words {
  yes: string;
  no: string;
  unknown: string;
  pending: string;
}

const isSize = (v: Raw): v is { width: number; height: number } =>
  !!v && typeof v === 'object' && !Array.isArray(v) && typeof v.width === 'number' && typeof v.height === 'number' && Object.keys(v).length === 2;

/** A fact as one line of text: 1280 × 900, yes, en-GB, de, top 47 · right 0 … Inside an object
 *  an empty part is left out; an object with nothing in it (a GPU that names nothing) is a yes. */
export function show(value: Raw | undefined, words: Words, parts: Record<string, string> = {}): string {
  if (value === undefined) return words.pending;
  if (value === null || value === '') return words.unknown;
  if (typeof value === 'boolean') return value ? words.yes : words.no;
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.length ? value.map((v) => show(v, words, parts)).join(', ') : words.unknown;
  if (isSize(value)) return `${value.width} × ${value.height}`;
  const entries = Object.entries(value).filter(([, v]) => v !== '' && v !== null && !(Array.isArray(v) && !v.length));
  if (!entries.length) return words.yes;
  return entries.map(([k, v]) => `${parts[k] ?? k} ${show(v, words, parts)}`).join(' · ');
}

const num = (v: Raw, key: string) => (v && typeof v === 'object' && !Array.isArray(v) && typeof v[key] === 'number' ? (v[key] as number) : null);

/** A fact the way the page shows it: show(), with units and shapes for the few that need them.
 *  `parts.storage` is a template with {used} and {quota}; `parts.zoom` the word before the zoom. */
export function display(key: string, value: Raw | undefined, words: Words, parts: Record<string, string> = {}, mark: DecimalMark = 'point'): string {
  if (value === undefined || value === null) return show(value, words, parts);
  if (key === 'memory' && typeof value === 'number') return `${value} GB`;
  if (key === 'colorDepth' && typeof value === 'number') return `${value} bit`;
  if (key === 'storage') {
    const used = num(value, 'usage');
    const quota = num(value, 'quota');
    if (used !== null && quota !== null) return (parts.storage ?? '{used} of {quota}').replace('{used}', formatBytes(used, mark)).replace('{quota}', formatBytes(quota, mark));
  }
  if (key === 'visualViewport') {
    const width = num(value, 'width');
    const height = num(value, 'height');
    const zoom = num(value, 'scale');
    if (width !== null && height !== null) return `${width} × ${height}${zoom !== null ? ` · ${parts.zoom ?? 'zoom'} ${zoom}×` : ''}`;
  }
  if (key === 'orientation' && typeof value === 'object' && !Array.isArray(value) && typeof value.type === 'string') return `${value.type}${typeof value.angle === 'number' ? `, ${value.angle}°` : ''}`;
  return show(value, words, parts);
}

/** "1,234.5 KB": bytes for a person (decimal units, like formatBytes). */
export const bytes = (n: number, mark: DecimalMark = 'point') => formatBytes(n, mark);

export interface Labels {
  title: string;
  groups: Record<string, string>;
  facts: Record<string, string>;
  /** The words inside a fact (top, plays, smooth …). */
  parts: Record<string, string>;
  /** The line under the title: when and by what. */
  read: string;
}

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

/** The name a fact goes by: a codec's or a feature's own, else the label. */
export function factName(group: string, key: string, labels: Pick<Labels, 'facts'>): string {
  if (group === 'codecs') return CODECS.find((c) => c.key === key)?.name ?? key;
  if (group === 'features') return FEATURES.find((f) => f.key === key)?.name ?? key;
  return labels.facts[key] ?? key;
}

/** A bug report's Markdown: a heading per group, each fact a table row. */
export function toMarkdown(facts: Facts, labels: Labels, words: Words): string {
  const out = [`## ${labels.title}`, '', labels.read, ''];
  for (const [group, keys] of GROUPS) {
    const own = facts[group];
    if (!own) continue;
    out.push(`### ${labels.groups[group] ?? group}`, '', '| | |', '|---|---|');
    for (const key of keys) {
      if (!(key in own)) continue;
      out.push(`| ${cell(factName(group, key, labels))} | ${cell(display(key, own[key], words, labels.parts))} |`);
    }
    out.push('');
  }
  return `${out.join('\n').trimEnd()}\n`;
}

/** The facts as they are, for a machine. */
export function toJson(facts: Facts, read: Record<string, string>): string {
  const ordered: Record<string, unknown> = { read };
  for (const [group, keys] of GROUPS) {
    if (!facts[group]) continue;
    ordered[group] = Object.fromEntries(keys.filter((k) => k in facts[group]).map((k) => [k, facts[group][k] ?? null]));
  }
  return `${JSON.stringify(ordered, null, 2)}\n`;
}
