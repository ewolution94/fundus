// Tab goes round a full-screen stage's own controls while it covers the page, every browser alike:
// the step is taken here, not left to the browser (Safari's Tab skips buttons and range inputs by
// default and would leave the stage for the page behind it). Teleprompter, Flip clock, Ring light and
// Test a used device use it; their Esc closes the stage.

const FOCUSABLE = 'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

export function cycleTab(e: KeyboardEvent, root: HTMLElement): void {
  e.preventDefault();
  const list = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.getClientRects().length);
  if (!list.length) return;
  const at = list.indexOf(document.activeElement as HTMLElement);
  const next = at < 0 ? (e.shiftKey ? list.length - 1 : 0) : (at + (e.shiftKey ? -1 : 1) + list.length) % list.length;
  list[next].focus();
}
