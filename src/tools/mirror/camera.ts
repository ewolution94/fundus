// A camera or microphone stream for Mirror and Test a used device: opened with a reason when it
// can't be, and stopped for good (every track) when a tool lets go of it. The stream only ever goes
// to a <video> or an analyser in the page.

export type StreamProblem = 'denied' | 'none' | 'busy' | 'failed' | 'unsupported';

export type Opened = { stream: MediaStream; problem?: undefined } | { stream?: undefined; problem: StreamProblem };

/** Why getUserMedia refused, from the error's name (never its message, which differs by browser). */
export function problemOf(error: unknown): StreamProblem {
  const name = (error as { name?: string } | null)?.name ?? '';
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') return 'none';
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') return 'busy';
  return 'failed';
}

export async function openStream(constraints: MediaStreamConstraints): Promise<Opened> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return { problem: 'unsupported' };
  try {
    return { stream: await navigator.mediaDevices.getUserMedia(constraints) };
  } catch (error) {
    return { problem: problemOf(error) };
  }
}

/** Every track stopped: the camera's light goes out. */
export function stopStream(stream: MediaStream | null | undefined): void {
  stream?.getTracks().forEach((track) => track.stop());
}

/** A video track's size as it's delivered now (its settings, else the element's). */
export function sizeOf(stream: MediaStream | null, video?: HTMLVideoElement | null): { width: number; height: number } | null {
  const s = stream?.getVideoTracks()[0]?.getSettings?.();
  if (video?.videoWidth) return { width: video.videoWidth, height: video.videoHeight };
  if (s?.width && s?.height) return { width: s.width, height: s.height };
  return null;
}
