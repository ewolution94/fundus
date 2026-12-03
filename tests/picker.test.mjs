// The home's "choose a file" (pickerAccept): the iPhone's Files picker greys out whatever its list
// doesn't name, so the list comes from every tool's own (2026-12-03: a MIDI file couldn't be picked
// from the home on the iPhone, nor audio, video, tables or Markdown).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS, pickerAccept } from '../shared/catalog.mjs';

const everyday = TOOLS.filter((t) => t.chip !== 'dev');

test('the home takes every file type an everyday tool takes, and only file types', () => {
  const list = pickerAccept(everyday).split(',');
  for (const tool of everyday) {
    for (const a of tool.accepts) {
      if (a.startsWith('.') || a.includes('/')) assert.ok(list.includes(a), `${tool.id}: ${a}`);
    }
  }
  for (const want of ['.mid', 'audio/midi', 'audio/*', 'video/*', 'image/*', '.heic', '.pdf', '.csv', '.xlsx', '.md'])
    assert.ok(list.includes(want), want);
  // JSON leads only to developer tools: with them off, no JSON (with them on, any file).
  assert.ok(!list.includes('.json'));
  // Text shapes ("number", "link") aren't file types.
  assert.ok(list.every((a) => a.startsWith('.') || a.includes('/')), list.join(','));
  assert.equal(new Set(list).size, list.length, 'each once');
});

test('with the developer shelf on, any file (Hash takes anything)', () => {
  assert.equal(pickerAccept(TOOLS), '');
});
