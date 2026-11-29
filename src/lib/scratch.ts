/**
 * Big results on the device's own disk instead of in memory: the page's private files (the origin
 * private file system), which nobody else sees and nothing sends. Safari on a phone closes a page
 * that holds more than a few hundred MB; a cut of a long phone video is more (the user's demo,
 * 2026-11-28: a 1 GB video copied whole into memory as soon as it opened).
 *
 * A file here lives while its result is offered: the tool lets go of it when the result is replaced
 * or the tool is left, the page when it's closed, and what a page the phone closed left behind is
 * swept the next time one is made. Where there's no such disk (private browsing, an older browser),
 * `scratch()` gives null and the result stays in memory.
 */

const FOLDER = 'scratch';
/** A file this old, not this page's, is a leftover. */
const LEFTOVER_MS = 60 * 60 * 1000;

const page = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const mine = new Set<string>();
let count = 0;
let folder: Promise<FileSystemDirectoryHandle | null> | null = null;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The folder, opened once a page; null where there's no disk to write to. */
function open(): Promise<FileSystemDirectoryHandle | null> {
  folder ??= (async () => {
    try {
      if (typeof FileSystemFileHandle === 'undefined' || !('createWritable' in FileSystemFileHandle.prototype)) return null;
      // Private browsing refuses at once; a stuck storage service shouldn't hold a tool up.
      const root = await Promise.race([navigator.storage.getDirectory(), pause(3000).then(() => null)]);
      if (!root) return null;
      const dir = await root.getDirectoryHandle(FOLDER, { create: true });
      void sweep(dir);
      // A page kept for the back button (persisted) may come back with its results: keep their files
      // (the next page's sweep takes them if it doesn't).
      addEventListener('pagehide', (e) => {
        if (e.persisted) return;
        for (const name of mine) void dir.removeEntry(name).catch(() => {});
      });
      return dir;
    } catch {
      return null;
    }
  })();
  return folder;
}

type Listed = AsyncIterable<[string, FileSystemHandle]>;

/** Deletes what other pages left behind and no longer use. */
async function sweep(dir: FileSystemDirectoryHandle) {
  try {
    for await (const [name, handle] of (dir as unknown as { entries(): Listed }).entries()) {
      if (mine.has(name)) continue;
      const file = handle.kind === 'file' ? await (handle as FileSystemFileHandle).getFile().catch(() => null) : null;
      if (!file || Date.now() - file.lastModified > LEFTOVER_MS) await dir.removeEntry(name, { recursive: true }).catch(() => {});
    }
  } catch {
    // Nothing to sweep, or the folder went away.
  }
}

export interface Scratch {
  /** Where the writing goes, positioned writes included. */
  writable: FileSystemWritableFileStream;
  /** The file as written, read from the disk; once the writing is closed. */
  blob(type: string): Promise<Blob>;
  /** Deletes it: a Blob read from it can't be read after this. */
  drop(): Promise<void>;
}

/** A new file on the disk, or null where there's none (the caller keeps the result in memory). */
export async function scratch(ext: string): Promise<Scratch | null> {
  const dir = await open();
  if (!dir) return null;
  const name = `${page}-${++count}.${ext}`;
  mine.add(name);
  const remove = async () => {
    // A writer that's still closing holds the file a moment.
    for (let i = 0; i < 4; i++) {
      try {
        await dir.removeEntry(name);
        return;
      } catch (error) {
        if ((error as DOMException)?.name === 'NotFoundError') return;
        await pause(250 * (i + 1));
      }
    }
  };
  try {
    const handle = await dir.getFileHandle(name, { create: true });
    const writable = await handle.createWritable();
    return {
      writable,
      async blob(type) {
        const file = await handle.getFile();
        return file.slice(0, file.size, type);
      },
      async drop() {
        if (!mine.delete(name)) return;
        // Never started (no writer took it): discard what it holds; a writer closes it itself.
        if (!writable.locked) await writable.abort().catch(() => {});
        await remove();
      },
    };
  } catch {
    mine.delete(name);
    await remove();
    return null;
  }
}
