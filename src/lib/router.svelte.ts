/**
 * Addresses: `/` is the home, `/<tool's path>` a tool (shared/catalog.mjs), `/about` the app
 * explained, `/licences` the libraries' licences. One document serves them all (the server writes each one's title and link
 * preview into it); moving between them is the History API.
 */

import { toolByPath } from '../../shared/catalog.mjs';
import { leave, mayLeave, standGuard } from './leave.svelte.ts';

// An address a tool had before opens the tool under the one it has now.
const tool = toolByPath(location.pathname);
if (tool?.was?.includes(location.pathname.replace(/^\/+|\/+$/g, ''))) history.replaceState(history.state, '', `/${tool.path}${location.search}${location.hash}`);

export const route = $state({ path: location.pathname });

/** What each history entry keeps: the address it was opened from, the scroll it was left at, and
 *  whether it's a tool's guard (src/lib/leave.svelte.ts). */
interface Entry {
  from?: string;
  y?: number;
  guard?: boolean;
}

const entry = () => (history.state ?? {}) as Entry;

/** A step back the page takes itself (off a guard), and what waits for it. */
let stepping: (() => void) | null = null;

// Back and forward put the scroll back here too: the browser does it before the page is drawn again,
// and the home's wall comes a moment later, so it landed near the top. (A reload stays the browser's.)
addEventListener('popstate', () => {
  if (stepping) {
    const done = stepping;
    stepping = null;
    done();
    return;
  }
  // Back (or a jump further back) out of a tool with work in it: stand on the guard again and ask.
  // Leave goes on to where back went: two steps when it only took the guard off, one otherwise.
  if (leave.work) {
    const offGuard = location.pathname === route.path;
    standGuard(route.path);
    void mayLeave().then((ok) => ok && history.go(offGuard ? -2 : -1));
    return;
  }
  // The guard's own entry, or the one under it, with nothing to guard any more: the same tool again,
  // so a step back seems to do nothing. Step over it the way the person was going.
  if (location.pathname === route.path && toolByPath(route.path)) {
    history.go(entry().guard ? 1 : -1);
    return;
  }
  route.path = location.pathname;
  const { y } = entry();
  if (y != null) restore(y);
});

/** Off the guard entry, when the page stands on one: the next entry pushed takes its place. */
function offGuard(): Promise<void> {
  if (!entry().guard) return Promise.resolve();
  return new Promise((resolve) => {
    stepping = resolve;
    history.back();
  });
}

/**
 * Scrolls back to where an entry was left, as soon as the page is tall enough (a second at most, and
 * not once you scroll yourself). Timers, not frames: they run in a page that isn't being drawn too.
 */
function restore(y: number) {
  let tries = 0;
  let stop = false;
  const cancel = () => (stop = true);
  addEventListener('wheel', cancel, { once: true, passive: true });
  addEventListener('touchstart', cancel, { once: true, passive: true });
  const step = () => {
    if (!stop) scrollTo({ top: y, behavior: 'instant' });
    if (!stop && Math.abs(scrollY - y) > 1 && ++tries < 60) setTimeout(step, 16);
    else {
      removeEventListener('wheel', cancel);
      removeEventListener('touchstart', cancel);
    }
  };
  setTimeout(step);
}

/**
 * Opens an address in the page. Each entry remembers the address it was opened from, for `home()`.
 * Out of a tool with work in it, it asks first; `force` doesn't (a result handed on to the next tool).
 */
export async function go(path: string, { replace = false, force = false } = {}) {
  if (path === location.pathname) {
    scrollTo({ top: 0 });
    return;
  }
  if (!force && !(await mayLeave())) return;
  await offGuard();
  if (replace) history.replaceState(history.state, '', path);
  else {
    history.replaceState({ ...entry(), y: scrollY }, '');
    history.pushState({ from: location.pathname } satisfies Entry, '', path);
  }
  route.path = path;
  scrollTo({ top: 0, behavior: 'instant' });
}

/**
 * Back to all the tools: a step back when the home is the page behind, so it's where you left it;
 * the home from its top when the tool came from a link or another tool.
 */
export async function home() {
  if (!(await mayLeave())) return;
  await offGuard();
  if (entry().from === '/') history.back();
  else go('/');
}

/** For `<a href>` in the app: a plain click stays in the page; a modified one opens a tab. */
export function nav(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const a = (event.currentTarget as HTMLElement).closest('a');
  if (!a || a.target === '_blank' || a.origin !== location.origin) return;
  event.preventDefault();
  go(a.pathname);
}

export const currentTool = () => toolByPath(route.path);
