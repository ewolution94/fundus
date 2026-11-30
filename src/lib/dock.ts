/**
 * A bar at the thumb (the Save bar, GIF's Make) that makes room for the way back: on a phone, while
 * the bar is down where WayBack's square sits at the bottom left, it starts right of the square, on
 * the same line, as Emoji's tray does; higher up the page it has its full width again. The user's pick
 * A, 2026-11-30: the square sat on the Save bar's left end in every tool with one.
 *
 * Sets `data-docked` and `--lane` (how far in the bar starts, from where the square really ends);
 * app.css draws it, on a phone and only while the square shows.
 */

const GAP = 8;

const square = () => document.querySelector<HTMLElement>('[data-thumb]');

export function dock(node: HTMLElement) {
  let io: IntersectionObserver | null = null;

  const set = (docked: boolean) => {
    const thumb = square();
    if (!docked || !thumb) {
      delete node.dataset.docked;
      return;
    }
    // Where the bar starts without the lane (the margin may be halfway through its transition).
    const left = node.getBoundingClientRect().left - (parseFloat(getComputedStyle(node).marginLeft) || 0);
    const lane = Math.max(0, Math.ceil(thumb.getBoundingClientRect().right + GAP - left));
    node.style.setProperty('--lane', `${lane}px`);
    node.dataset.docked = '';
  };

  const watch = () => {
    io?.disconnect();
    const thumb = square();
    // The square's band at the bottom of the screen: its distance to the edge (the safe area in it),
    // its height and the gap. A bar not wholly above it meets the square.
    const band = thumb ? Math.ceil((parseFloat(getComputedStyle(thumb).bottom) || 0) + thumb.offsetHeight + GAP) : 0;
    io = new IntersectionObserver(
      ([e]) => {
        const above = e.boundingClientRect.top < (e.rootBounds?.top ?? 0);
        set(!above && e.intersectionRatio < 1);
      },
      { rootMargin: `0px 0px -${band}px 0px`, threshold: [0, 1] },
    );
    io.observe(node);
  };

  watch();
  // The band moves with the safe area (turning the phone) and the square's size.
  addEventListener('resize', watch);
  return {
    destroy() {
      io?.disconnect();
      removeEventListener('resize', watch);
    },
  };
}
