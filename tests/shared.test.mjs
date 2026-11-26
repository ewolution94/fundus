// Each tool's `shared` in the catalog is what Settings lists under a setting ("used by") and what
// a tool's SharedNote promises: it must match the settings the tool's code reads. `decimal` is how
// every number is written, read by nearly every tool through formatBytes and formatNumber; the
// catalog lists it only where the decimal mark is the point (the number tools), so it's left out of
// the comparison one way. `zipFrom` is read by SaveButton, and only a tool that can save many files
// at once lists it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { TOOLS } from '../shared/catalog.mjs';

const sources = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sources(path.join(dir, e.name)) : /\.(svelte|ts)$/.test(e.name) && e.name !== 'plate.ts' ? [path.join(dir, e.name)] : [],
  );

test("every tool's shared settings are the ones its code reads", () => {
  const wrong = [];
  for (const tool of TOOLS) {
    const dir = path.join('src/tools', tool.id);
    const code = sources(dir).map((f) => readFileSync(f, 'utf8')).join('\n');
    const read = new Set([...code.matchAll(/\bshared\.(\w+)/g)].map((m) => m[1]));
    if (tool.shared.includes('zipFrom') && /<SaveButton\b/.test(readFileSync(path.join(dir, 'Tool.svelte'), 'utf8'))) read.add('zipFrom');
    const unlisted = [...read].filter((k) => k !== 'decimal' && !tool.shared.includes(k));
    const unread = tool.shared.filter((k) => !read.has(k));
    if (unlisted.length) wrong.push(`${tool.id} reads ${unlisted.join(', ')} without listing it`);
    if (unread.length) wrong.push(`${tool.id} lists ${unread.join(', ')} and never reads it`);
    // A SaveButton given a zipName can hand out several files at once.
    if (/<SaveButton\b[^>]*\bzipName\b/s.test(code) && !tool.shared.includes('zipFrom')) wrong.push(`${tool.id} can zip without listing zipFrom`);
  }
  assert.deepEqual(wrong, []);
});
