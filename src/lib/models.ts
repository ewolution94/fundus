// The big files a few tools need (shared/models.mjs): what's already on the device, a download with
// progress once the user says yes, and the files themselves for the tool. They come only from our own
// origin's /models/ and go into a cache of their own ('fundus-models'), which the service worker
// answers from, so the tool works offline afterwards. Nothing a tool is given ever goes the other
// way: these are the only fetches in src/, each a GET of a /models/ path from the manifest
// (tests/local-only.test.mjs holds that).

import { filesFor, fileAt, PACKS, NEEDS } from '../../shared/models.mjs';

export interface ModelFile {
  path: string;
  from: string;
  bytes: number;
  sent: number;
  sha256: string;
  br?: boolean;
}
export { NEEDS, PACKS };

const CACHE = 'fundus-models';

const open = () => caches.open(CACHE);

/** Whether this browser can keep the files (no Cache Storage in some private windows). */
export const canKeep = () => typeof caches !== 'undefined';

/** The tool's files that aren't on the device yet. */
export async function missing(tool: string): Promise<ModelFile[]> {
  const files = filesFor(tool);
  if (!canKeep()) return files;
  const cache = await open();
  const out: ModelFile[] = [];
  for (const f of files) if (!(await cache.match(f.path))) out.push(f);
  return out;
}

/** About how many bytes a download of these files moves. */
export const sizeOf = (files: ModelFile[]) => files.reduce((sum, f) => sum + f.sent, 0);

export interface Progress {
  done: number;
  total: number;
}

/**
 * Fetches the tool's missing files from /models/ into the cache, reporting bytes as they come.
 * Throws when the network fails (the files already fetched stay).
 */
export async function download(tool: string, onProgress?: (p: Progress) => void, signal?: AbortSignal): Promise<void> {
  const files = await missing(tool);
  const total = sizeOf(files);
  let done = 0;
  const cache = canKeep() ? await open() : null;
  for (const f of files) {
    const res = await fetch(f.path, { signal });
    if (!res.ok || !res.body) throw new Error(`${res.status} ${f.path}`);
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let got = 0;
    for (;;) {
      const { done: end, value } = await reader.read();
      if (end) break;
      chunks.push(value);
      got += value.length;
      // The body arrives decoded; count against the file's share of the total.
      onProgress?.({ done: done + Math.min(f.sent, Math.round((got / f.bytes) * f.sent)), total });
    }
    done += f.sent;
    onProgress?.({ done, total });
    const type = res.headers.get('content-type') ?? 'application/octet-stream';
    // The copy keeps COEP: the service worker answers /models/ from it, and the runtime's worker
    // scripts are refused in a cross-origin isolated page without it.
    await cache?.put(f.path, new Response(new Blob(chunks as BlobPart[], { type }), { headers: { 'content-type': type, 'cross-origin-embedder-policy': 'require-corp' } }));
  }
}

/** A file's bytes: from the cache, or (without Cache Storage) from the network. */
export async function bytesOf(path: string): Promise<ArrayBuffer> {
  if (!fileAt(path)) throw new Error(`Not a model file: ${path}`);
  const hit = canKeep() ? await (await open()).match(path) : undefined;
  return (hit ?? (await fetch(path))).arrayBuffer();
}

/** What's kept, per tool that uses it (a pack shared by two tools is listed with both). */
export async function kept(): Promise<{ pack: string; bytes: number; tools: string[] }[]> {
  if (!canKeep()) return [];
  const cache = await open();
  const out = [];
  for (const [pack, files] of Object.entries(PACKS)) {
    let bytes = 0;
    for (const f of files) if (await cache.match(f.path)) bytes += f.bytes;
    if (bytes) out.push({ pack, bytes, tools: Object.entries(NEEDS).filter(([, packs]) => (packs as readonly string[]).includes(pack)).map(([tool]) => tool) });
  }
  return out;
}

/** Removes one pack, or every model file. */
export async function remove(pack?: string): Promise<void> {
  if (!canKeep()) return;
  if (!pack) {
    await caches.delete(CACHE);
    return;
  }
  const cache = await open();
  for (const f of PACKS[pack as keyof typeof PACKS] ?? []) await cache.delete(f.path);
}
