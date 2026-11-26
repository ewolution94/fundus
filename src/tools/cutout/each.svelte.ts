// Work on each photo, keyed per photo: like lib/jobs.svelte.ts's perFile, but each file's result
// depends on that file's own brush strokes as well as the shared options, so painting on one photo
// remakes only its result. A result made for another key is never offered.

import { untrack } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';

interface Done<R> {
  key: string;
  value?: R;
  error?: unknown;
}

export function eachFile<R>(files: () => File[], keyOf: (file: File) => string, work: (file: File, stale: () => boolean) => Promise<R>, delay = 120) {
  const done = new SvelteMap<File, Done<R>>();
  let busy = $state(false);

  $effect(() => {
    const list = files();
    const keys = list.map(keyOf);
    let cancelled = false;
    busy = list.some((f, i) => untrack(() => done.get(f))?.key !== keys[i]);
    // A moment's wait: a run of changes (a colour dragged across the picker) makes one result.
    const timer = setTimeout(async () => {
      for (let i = 0; i < list.length; i++) {
        if (cancelled) return;
        if (untrack(() => done.get(list[i]))?.key === keys[i]) continue;
        try {
          const value = await work(list[i], () => cancelled);
          if (!cancelled) done.set(list[i], { key: keys[i], value });
        } catch (error) {
          if (!cancelled) done.set(list[i], { key: keys[i], error });
        }
      }
      if (!cancelled) busy = false;
    }, delay);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  });

  return {
    get busy() {
      return busy;
    },
    get(file: File): Done<R> | undefined {
      const d = done.get(file);
      return d && d.key === keyOf(file) ? d : undefined;
    },
    get values(): R[] | null {
      const out: R[] = [];
      for (const f of files()) {
        const d = done.get(f);
        if (!d || d.key !== keyOf(f) || d.error !== undefined) return null;
        out.push(d.value as R);
      }
      return out.length ? out : null;
    },
    forget(file: File) {
      done.delete(file);
    },
  };
}
