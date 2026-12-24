// What a song's file says about itself (its title, artist and cover), read with Mediabunny, and put
// into the MP3 a cut becomes (LAME writes bare frames), so it's still the song in a player.

import type { MetadataTags } from 'mediabunny';

export async function readTags(file: Blob): Promise<MetadataTags> {
  const { ALL_FORMATS, BlobSource, Input } = await import('mediabunny');
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const { raw: _raw, ...tags } = await input.getMetadataTags();
    return tags;
  } catch {
    // Not a container it reads: a song without a name.
    return {};
  } finally {
    input.dispose();
  }
}

/** The front cover, else the first picture in the file. */
export function coverOf(tags: MetadataTags): Blob | null {
  const image = tags.images?.find((i) => i.kind === 'coverFront') ?? tags.images?.[0];
  return image?.data.length ? new Blob([image.data as BlobPart], { type: image.mimeType }) : null;
}

/** The MP3 with the song's tags in front; as it was when there are none (or it can't be done). */
export async function withTags(mp3: Blob, tags: MetadataTags): Promise<Blob> {
  if (!Object.values(tags).some((v) => v !== undefined && (!Array.isArray(v) || v.length))) return mp3;
  const { BlobSource, BufferTarget, Conversion, Input, MP3, Mp3OutputFormat, Output } = await import('mediabunny');
  const input = new Input({ source: new BlobSource(mp3), formats: [MP3] });
  try {
    const target = new BufferTarget();
    const output = new Output({ format: new Mp3OutputFormat({ xingHeader: false }), target });
    const conversion = await Conversion.init({ input, output, tags, showWarnings: false });
    if (!conversion.isValid) return mp3;
    await conversion.execute();
    return new Blob([target.buffer as ArrayBuffer], { type: 'audio/mpeg' });
  } catch {
    return mp3;
  } finally {
    input.dispose();
  }
}
