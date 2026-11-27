// Space starts and stops a tool's one sound or clock (the stopwatch, Noise, MIDI tracks' preview,
// the Hearing test, the metronome), the same way in each: one listener on the window. Not while the
// focus is where Space means something of its own (a text field, a button, a switch, a select, an
// editable text, a player), with a modifier held, or under an open dialog; a key held down doesn't
// toggle again, and the page never scrolls for it.
//
//   $effect(() => space(() => (playing ? stop() : play())));

/** Where Space is the focused thing's own key. A focused button takes it too: it presses itself. */
const OWN =
  'input:not([type="range"]), textarea, select, button, summary, audio, video, [contenteditable]:not([contenteditable="false"]), [role="button"], [role="switch"], [role="checkbox"], [role="radio"], [role="tab"], [role="option"], [role="menuitem"]';

const isSpace = (e: KeyboardEvent) => e.code === 'Space' || e.key === ' ';

/** Whether this Space is the tool's: nothing focused takes it, no modifier, no dialog open. */
function ours(e: KeyboardEvent): boolean {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.isComposing) return false;
  // The path reaches into a shadow root, so a focus inside a sheet's dialog counts as the dialog's.
  for (const node of e.composedPath()) {
    if (!(node instanceof Element)) continue;
    if (node.localName === 'dialog' || node.matches(OWN)) return false;
  }
  return !document.querySelector('[aria-modal="true"], dialog[open]');
}

/** Space toggles `toggle` until the returned cleanup runs. */
export function space(toggle: () => void): () => void {
  const down = (e: KeyboardEvent) => {
    if (!isSpace(e) || !ours(e)) return;
    e.preventDefault();
    if (!e.repeat) toggle();
  };
  addEventListener('keydown', down);
  return () => removeEventListener('keydown', down);
}
