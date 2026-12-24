// The catalogue (shared/catalog.mjs) for the page: typed, with the chips' counts and the developer
// shelf's switch applied.

import { AUDIO_FILES, CHIPS, TOOLS, VIDEO_FILES, articleNo, pickerAccept, toolById, toolByPath } from '../../shared/catalog.mjs';
import { shared } from './settings.svelte.ts';

export { AUDIO_FILES, CHIPS, TOOLS, VIDEO_FILES, articleNo, toolById, toolByPath };

export type Tool = (typeof TOOLS)[number];
export type ChipId = Tool['chip'];
export type Chip = (typeof CHIPS)[number];

/** The tools the home lists: the developer shelf only with its switch on. A tool's own address
 *  opens it either way. */
export const listed = () => TOOLS.filter((t) => t.chip !== 'dev' || shared.dev);

/** The home's "choose a file": every type a listed tool takes; any file once the developer shelf
 *  (Hash) is on. */
export const homeAccept = () => pickerAccept(listed());

export const chipOf = (tool: Tool) => CHIPS.find((c) => c.id === tool.chip)!;

/** The address of a tool. */
export const href = (tool: Tool) => `/${tool.path}`;
