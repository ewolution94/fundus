// Gathers the files in shared/models.mjs into models/ (or --out <dir>), the folder the server serves
// under /models/. Run by the Docker build and once locally (`npm run models`) before the e2e of the
// tools that need them. Files already there with the right hash are kept.
//
// - `npm:` files are copied from node_modules; the others are downloaded from their pinned URL.
// - Every file's SHA-256 is checked, so a library update without a new manifest entry fails here
//   (update `bytes` and `sha256`, and the version in its path).
// - Files marked `br` get a brotli copy beside them (`<file>.br`), which the server sends to browsers
//   that take it.
// - Every file gets one fixed time stamp, so the Docker layer holding them stays byte for byte the
//   same until a model changes, and the NAS doesn't pull it again with every deploy.

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { PACKS } from '../shared/models.mjs';

const root = path.resolve(import.meta.dirname, '..');
const outFlag = process.argv.indexOf('--out');
const out = path.resolve(outFlag > -1 ? process.argv[outFlag + 1] : path.join(root, 'models'));
const STAMP = new Date('2026-01-01T00:00:00Z');

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const exists = async (p) => !!(await stat(p).catch(() => null));

async function download(url, dest) {
  try {
    const res = await fetch(url, { redirect: 'follow' });
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    await writeFile(dest, Buffer.from(await res.arrayBuffer()));
  } catch (error) {
    // Node's fetch fails on a Mac behind a VPN's TLS inspection, where curl works
    // (learnings/local-machine.md).
    console.warn(`fetch failed (${error.message}); trying curl`);
    execFileSync('curl', ['-fsSL', '--retry', '3', '-o', dest, url], { stdio: 'inherit' });
  }
}

let failed = false;
const touched = new Set();
for (const file of Object.values(PACKS).flat()) {
  const dest = path.join(out, file.path.replace(/^\/models\//, ''));
  await mkdir(path.dirname(dest), { recursive: true });
  touched.add(path.dirname(dest));
  if (!((await exists(dest)) && sha(await readFile(dest)) === file.sha256)) {
    if (file.from.startsWith('npm:')) await copyFile(path.join(root, 'node_modules', file.from.slice(4)), dest);
    else await download(file.from, dest);
  }
  const bytes = await readFile(dest);
  const hash = sha(bytes);
  if (hash !== file.sha256 || bytes.length !== file.bytes) {
    console.error(`✗ ${file.path}: ${bytes.length} bytes, sha256 ${hash}; the manifest says ${file.bytes}, ${file.sha256}`);
    failed = true;
    await rm(dest, { force: true });
    continue;
  }
  if (file.br) {
    const br = dest + '.br';
    if (!(await exists(br))) await writeFile(br, zlib.brotliCompressSync(bytes, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: bytes.length } }));
    await utimes(br, STAMP, STAMP);
    const sent = (await stat(br)).size;
    if (Math.abs(sent - file.sent) / file.sent > 0.2) console.warn(`  ${file.path}: brotli ${sent} bytes, the manifest says about ${file.sent}`);
  }
  await utimes(dest, STAMP, STAMP);
  console.log(`✓ ${file.path} (${(bytes.length / 1e6).toFixed(1)} MB)`);
}
for (const dir of touched) await utimes(dir, STAMP, STAMP);
await utimes(out, STAMP, STAMP);
if (failed) process.exit(1);
