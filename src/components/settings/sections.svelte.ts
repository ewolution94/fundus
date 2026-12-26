// The settings sheet's sections: their order, names, the one-line summary each shows in the phone's
// list, and the tools each of their settings reaches (the page's folded "Used by" line). The
// downloads kept on the device live here too, since the list's summary needs them before the page
// is open.

import { TOOLS, listed, type Tool } from '../../lib/catalog.ts';
import { formatBytes } from '../../lib/files.ts';
import { locale, t } from '../../lib/i18n.svelte.ts';
import { loadAll } from '../../lib/loaders.ts';
import { yours } from '../../lib/memory.svelte.ts';
import { kept, remove } from '../../lib/models.ts';
import { prefs, ui } from '../../lib/prefs.svelte.ts';
import { shared, type SharedKey } from '../../lib/settings.svelte.ts';
import { theme } from '../../lib/theme.svelte.ts';
import { palette } from '../../lib/palette.svelte.ts';
import { motion } from '../../lib/motion.svelte.ts';
import { toast } from '../../../vendor/ewo/elements/toaster.js';

export type SectionId = 'general' | 'photos' | 'paper' | 'files' | 'shelf' | 'downloads' | 'memory' | 'keys';

/** A phone or a tablet without a keyboard has no use for the keys. */
export const touchOnly = matchMedia('(hover: none)').matches;

export const SECTIONS: SectionId[] = ['general', 'photos', 'paper', 'files', 'shelf', 'downloads', 'memory', ...(touchOnly ? [] : (['keys'] as const))];

export const sectionName = (id: SectionId) => t(`settings.${id}`);

/** A setting's tools, by the catalog's `shared` lists. */
export const usedBy = (key: SharedKey) => TOOLS.filter((tool) => (tool.shared as string[]).includes(key));

export interface Use {
  /** The setting's name. */
  label: string;
  tools: Tool[];
}

type Pack = Awaited<ReturnType<typeof kept>>[number];

/** What the sheet keeps while it's open: the downloads, and whether "Everything offline" is busy. */
export const store = $state({ downloads: [] as Pack[], offlineBusy: false });

export async function refreshDownloads() {
  store.downloads = await kept();
}

export async function dropDownload(pack: string) {
  await remove(pack);
  await refreshDownloads();
  toast(t('set.downloads.removed', { name: packName(pack) }));
}

export const packName = (pack: string) => t(`pack.${pack}` as 'pack.ort');

export async function goOffline(on: boolean) {
  shared.offline = on;
  if (!on) return;
  store.offlineBusy = true;
  toast(t('set.offline.working'), { duration: 1800 });
  await loadAll();
  store.offlineBusy = false;
  toast(t('set.offline.done'), { tone: 'ok' });
}

const of = (key: SharedKey, label: string): Use => ({ label, tools: usedBy(key) });

/** Every setting on a page with the tools it reaches; the page folds them into one line. */
export function uses(id: SectionId): Use[] {
  switch (id) {
    case 'photos':
      return [of('photoFormat', t('set.photoFormat')), of('quality', t('set.quality')), of('stripLocation', t('set.strip')), of('sizeTarget', t('set.sizeTarget'))];
    case 'paper':
      return [of('pageSize', t('set.pageSize')), of('units', t('set.units')), of('decimal', t('set.decimal')), of('week', t('set.week')), of('homeZone', t('set.homeZone')), of('endBar', t('set.endBar'))];
    case 'files':
      return [of('names', t('set.names')), of('zipFrom', t('set.zipFrom')), of('passwordWords', t('set.passwordWords')), of('csv', t('set.csv'))];
    case 'shelf':
      return [{ label: t('set.dev'), tools: TOOLS.filter((tool) => tool.chip === 'dev') }];
    case 'downloads':
      return store.downloads.map((d) => ({ label: packName(d.pack), tools: TOOLS.filter((tool) => d.tools.includes(tool.id)) }));
    default:
      return [];
  }
}

const QUALITY: Record<number, 'set.quality.small' | 'set.quality.good' | 'set.quality.best'> = { 70: 'set.quality.small', 85: 'set.quality.good', 95: 'set.quality.best' };

const size = (mb: number) => (mb < 1 ? `${Math.round(mb * 1000)} KB` : `${mb} MB`);

/** The line beside a section in the phone's list: its main values, short. */
export function summary(id: SectionId): string {
  switch (id) {
    case 'general':
      return [locale() === 'de' ? 'Deutsch' : 'English', t(`settings.sum.${theme.preference}`), ...(palette.current === 'mono' ? [t('settings.sum.mono')] : []), ...(motion.current === 'reduced' ? [t('settings.sum.still')] : [])].join(' · ');
    case 'photos':
      return [
        shared.photoFormat === 'same' ? t('set.photoFormat.same') : { jpg: 'JPG', png: 'PNG', webp: 'WebP' }[shared.photoFormat],
        QUALITY[shared.quality] ? t(QUALITY[shared.quality]) : `${shared.quality} %`,
        size(shared.sizeTarget),
      ].join(' · ');
    case 'paper':
      return [shared.pageSize === 'a4' ? 'A4' : 'Letter', shared.units === 'metric' ? 'cm' : 'in', shared.decimal === 'comma' ? '1.234,5' : '1,234.5'].join(' · ');
    case 'files':
      return [
        shared.names === 'suffix' ? '-small' : t('settings.sum.sameName'),
        shared.zipFrom ? t('settings.sum.zip', { n: shared.zipFrom }) : t('settings.sum.noZip'),
        `CSV ${shared.csv === 'semicolon' ? ';' : ','}`,
      ].join(' · ');
    case 'shelf':
      return [t(prefs.view === 'wall' ? 'home.wall' : 'home.list'), t('settings.sum.tools', { n: listed().length }), ...(shared.offline ? [t('settings.sum.offline')] : [])].join(' · ');
    case 'downloads': {
      if (!store.downloads.length) return t('settings.sum.none');
      const bytes = store.downloads.reduce((sum, d) => sum + d.bytes, 0);
      return `${store.downloads.length} · ${formatBytes(bytes, shared.decimal)}`;
    }
    case 'memory':
      return t('settings.sum.memory', { pins: yours.pins.length, recents: yours.recents.length });
    case 'keys':
      return '/ · , · Esc';
  }
}

/**
 * Opens the sheet on one section (a tool's "Change" beside a shared setting can open it on Photos);
 * without one, on the list (phone) or General (computer).
 */
export const request = $state({ section: null as SectionId | null });

export function openSettings(section: SectionId | null = null) {
  request.section = section;
  ui.settings = true;
}
