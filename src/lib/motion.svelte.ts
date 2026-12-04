// Settings → General → Motion (the user, 2026-12-04: "a reduced motion switch so users can turn off
// the animated icons"). Default follows this device's own setting; Reduced keeps everything still on
// this device whatever it says: the wall's icons don't play, the plates aren't drawn on, and the
// pages' transitions and animations are cut, as under the device's reduced motion. Reduced is
// <html data-motion="reduced">; public/boot.js applies it before first paint, so keep the key and
// the attribute in step there. Every CSS block for `prefers-reduced-motion: reduce` that matters has
// a twin under `html[data-motion='reduced']`, and scripts ask `still()` instead of the media query.

export type Motion = 'default' | 'reduced';

const KEY = 'fundus:motion';
const QUERY = '(prefers-reduced-motion: reduce)';

function load(): Motion {
  try {
    return localStorage.getItem(KEY) === 'reduced' ? 'reduced' : 'default';
  } catch {
    return 'default';
  }
}

class MotionSetting {
  current = $state<Motion>(load());
  /** The device's own setting, kept up to date. */
  device = $state(typeof matchMedia === 'function' && matchMedia(QUERY).matches);

  constructor() {
    if (typeof matchMedia !== 'function') return;
    const q = matchMedia(QUERY);
    q.addEventListener('change', () => (this.device = q.matches));
  }

  /** Nothing should move: this device asks for it, or Fundus's switch does. Reactive. */
  get still() {
    return this.current === 'reduced' || this.device;
  }

  set(next: Motion) {
    if (next === this.current) return;
    this.current = next;
    const root = document.documentElement;
    if (next === 'reduced') root.dataset.motion = 'reduced';
    else delete root.dataset.motion;
    try {
      if (next === 'reduced') localStorage.setItem(KEY, 'reduced');
      else localStorage.removeItem(KEY);
    } catch {}
  }
}

export const motion = new MotionSetting();

/** Asked live, for a script about to move something (a media query's change event can lag a tick). */
export const still = () => document.documentElement.dataset.motion === 'reduced' || matchMedia(QUERY).matches;
