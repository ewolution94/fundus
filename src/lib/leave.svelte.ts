/**
 * Work that leaving a tool would lose: files given to it, text typed into it, a drawing on it. While
 * there is some, every way out asks first (LeaveDialog.svelte): the way back and Esc, the logo,
 * search, a link, the browser's back and the iPhone's swipe back, a reload or closing the tab.
 *
 * The tool page marks work by itself when files come in (chosen, dropped, pasted, or handed over from
 * the home) and when text is typed into a text area; a tool marks anything else with `mark()` (a
 * drawing, boxes on a page) and puts `data-kept` on a text area whose text it keeps anyway. The tool
 * page clears it when the tool closes; a tool that's emptied again may call `clear()`.
 *
 * The browser's back can't be stopped, only answered: while there's work, the tool stands on a
 * second history entry of its own address (the guard). Back takes that one off, the page puts it
 * back and asks; Leave then goes on to where back was going.
 */

import { untrack } from 'svelte';

export const leave = $state({ work: false, asking: false });

/** The tool's own history entry, kept to put the guard back with the same state. */
let guarded: Record<string, unknown> | null = null;
let answer: ((go: boolean) => void) | null = null;

const unload = (e: BeforeUnloadEvent) => {
  e.preventDefault();
  e.returnValue = '';
};

/** There's work in the tool now. Reads its own state untracked: an effect may call it (the tool page's
 *  does), and must not come to depend on what it writes. */
export function mark() {
  if (untrack(() => leave.work)) return;
  leave.work = true;
  addEventListener('beforeunload', unload);
  const state = (history.state ?? {}) as Record<string, unknown>;
  if (!state.guard) {
    guarded = state;
    history.pushState({ ...state, guard: true }, '');
  }
}

/** The work is gone (the tool closed, or was emptied). The guard entry stays; the router steps over it. */
export function clear() {
  if (!untrack(() => leave.work)) return;
  leave.work = false;
  removeEventListener('beforeunload', unload);
  if (answer) answered(false);
}

/** Is it fine to leave? Yes when there's no work; otherwise the dialog asks, and Leave clears it. */
export function mayLeave(): Promise<boolean> {
  if (!untrack(() => leave.work)) return Promise.resolve(true);
  if (answer) return Promise.resolve(false);
  leave.asking = true;
  return new Promise((resolve) => {
    answer = (go) => {
      answer = null;
      leave.asking = false;
      if (go) clear();
      resolve(go);
    };
  });
}

/** The dialog's answer. */
export function answered(go: boolean) {
  answer?.(go);
}

/** The guard as it was, back on top: after the browser's back took it off. */
export function standGuard(path: string) {
  history.pushState({ ...(guarded ?? {}), guard: true }, '', path);
}

/** Watches a tool's page for work coming in: files and typed text. Returns the way to stop. */
export function watch(root: HTMLElement): () => void {
  const files = (list: FileList | null | undefined) => {
    if (list?.length) mark();
  };
  const change = (e: Event) => {
    if (e.target instanceof HTMLInputElement && e.target.type === 'file') files(e.target.files);
  };
  const input = (e: Event) => {
    const el = e.target;
    if (!(el instanceof HTMLElement) || el.closest('[data-kept]')) return;
    if (el instanceof HTMLTextAreaElement ? el.value.trim() : el.isContentEditable && el.textContent?.trim()) mark();
  };
  const drop = (e: DragEvent) => files(e.dataTransfer?.files);
  const paste = (e: ClipboardEvent) => files(e.clipboardData?.files);
  root.addEventListener('change', change, true);
  root.addEventListener('input', input, true);
  // Drops and pastes land anywhere on the page: a tool takes them from the whole window.
  addEventListener('drop', drop, true);
  addEventListener('paste', paste, true);
  return () => {
    root.removeEventListener('change', change, true);
    root.removeEventListener('input', input, true);
    removeEventListener('drop', drop, true);
    removeEventListener('paste', paste, true);
  };
}
