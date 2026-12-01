// Fundus's promise in code: nothing the app runs talks to a network. The exceptions, all to our own
// origin: the service worker (public/sw.js), the models a tool downloads after a yes (below), and the
// Feedback button, whose script is Dashboard's, loaded as /_f.js (src/lib/feedback.ts) and so not in
// this repo; it sends a report to /_f only on Send (tests/e2e/feedback.e2e.mjs). The end-to-end tests
// watch every request on top of this.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (/\.(ts|svelte|mjs|js)$/.test(entry.name)) yield full;
  }
}

const NETWORK = [
  /\bfetch\s*\(/,
  /\bXMLHttpRequest\b/,
  /\bWebSocket\b/,
  /\bEventSource\b/,
  /\bsendBeacon\b/,
  /\bRTCPeerConnection\b/,
  /\bimport\s*\(\s*['"`]https?:/,
  /\bfrom\s+['"]https?:/,
  // A worker may load a file of our own (LAME ships unchanged, as its licence asks); script-src 'self'
  // keeps it to this origin.
  /\bimportScripts\s*\(\s*['"`]https?:/,
  /new\s+Worker\s*\(\s*['"`]https?:/,
];

// The one exception: src/lib/models.ts fetches the files in shared/models.mjs, from our own /models/,
// when the user says yes to a tool's download (its own test is below).
const MODELS_TS = path.join(root, 'src/lib/models.ts');

test('no tool, library or shell code reaches for the network', async () => {
  const found = [];
  for (const dir of ['src', 'shared']) {
    for await (const file of walk(path.join(root, dir))) {
      if (file === MODELS_TS) continue;
      const lines = (await readFile(file, 'utf8')).split('\n');
      lines.forEach((line, i) => {
        // Comments may talk about it.
        if (/^\s*(\/\/|\*|<!--)/.test(line)) return;
        for (const re of NETWORK) if (re.test(line)) found.push(`${path.relative(root, file)}:${i + 1}: ${line.trim()}`);
      });
    }
  }
  assert.deepEqual(found, []);
});

test('the CSP lets the page talk only to its own origin', async () => {
  const server = await readFile(path.join(root, 'server/server.mjs'), 'utf8');
  assert.match(server, /connect-src 'self'/);
  assert.doesNotMatch(server, /connect-src[^;]*https?:/);
});

test('the model loader fetches only the manifest’s own /models/ files', async () => {
  const { PACKS } = await import('../shared/models.mjs');
  for (const f of Object.values(PACKS).flat()) {
    assert.match(f.path, /^\/models\/[\w.@-]+(\/[\w.@-]+)*$/, f.path);
    assert.ok(f.from.startsWith('npm:') || f.from.startsWith('https://huggingface.co/'), f.from);
    assert.match(f.sha256, /^[0-9a-f]{64}$/);
  }
  const source = await readFile(MODELS_TS, 'utf8');
  const calls = [...source.matchAll(/\bfetch\s*\(([^,)]*)/g)].map((m) => m[1].trim());
  assert.deepEqual(calls, ['f.path', 'path'], 'fetch only a manifest file’s path');
  // bytesOf(path) refuses a path that isn't in the manifest before it fetches.
  assert.match(source, /if \(!fileAt\(path\)\) throw/);
  for (const re of NETWORK.slice(1)) assert.doesNotMatch(source, re);
});
