// The Video shelf's sample files (F-201 Trim, F-202 Shrink, F-203 Video to GIF), made with
// Homebrew's ffmpeg: `node tests/fixtures/make.mjs --only video`. Each is small (under 5 MB) and
// has something a test can check: a moving pattern (so frames differ), a tone (so the sound is
// there), and key frames at known times.
//
//   video-hd.mp4        10 s, 1280 × 720, 25 fps, H.264 + AAC stereo, a key frame every 2 s
//   video-portrait.mov  4 s, coded 1280 × 720 and turned 90° by its metadata (shows 720 × 1280),
//                       H.264 + AAC, as a phone records upright
//   video-vp9.webm      6 s, 640 × 360, 25 fps, VP9 + Opus, a key frame every 2 s
//   video-60.mp4        6 s, 640 × 360, 60 fps, H.264 + AAC stereo, a key frame every 2 s: the rate
//                       a phone films at, for F-204 Slow motion, and Shrink's 60 → 30
//   video-240.mov       3 s, 640 × 360, 240 fps, H.264 + AAC, a key frame every 2 s: the rate a
//                       phone's slow motion films at, for F-204
//   video-silent.mp4    5 s, 640 × 480, 30 fps, H.264, no sound at all
//   video-long.mp4      40 s, 320 × 180, 10 fps, H.264 + AAC: longer than a GIF may run
//   video-big.mov       24 s, 1280 × 720, 30 fps, about 90 MB (noise, so the bitrate stays high),
//                       H.264 + AAC, a key frame every second and the index at the end, as a phone
//                       records: big enough that a cut goes to the device's disk (over 64 MB)

export default async ({ p, ffmpeg }) => {
  const pattern = (size, rate, seconds) => ['-f', 'lavfi', '-i', `testsrc2=size=${size}:rate=${rate}:duration=${seconds}`];
  const tone = (seconds, hz = 440) => ['-f', 'lavfi', '-i', `sine=frequency=${hz}:duration=${seconds}:sample_rate=48000`];
  // Key frames exactly every 2 s, and nowhere else (no scene-cut key frames).
  const keys = (rate) => ['-g', String(rate * 2), '-keyint_min', String(rate * 2), '-sc_threshold', '0'];
  const h264 = (rate) => ['-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-profile:v', 'main', ...keys(rate)];

  ffmpeg(...pattern('1280x720', 25, 10), ...tone(10), '-filter_complex', '[1]aformat=channel_layouts=stereo[a]', '-map', '0:v', '-map', '[a]', ...h264(25), '-b:v', '2500k', '-maxrate', '3000k', '-bufsize', '5000k', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', p('video-hd.mp4'));

  // Upright on a phone: the sensor's landscape frames, with a display matrix that turns them.
  ffmpeg(...pattern('1280x720', 30, 4), ...tone(4, 660), ...h264(30), '-b:v', '2000k', '-c:a', 'aac', '-b:a', '96k', '-ac', '1', '-shortest', '-f', 'mov', p('video-portrait-flat.mov'));
  ffmpeg('-display_rotation:v:0', '90', '-i', p('video-portrait-flat.mov'), '-c', 'copy', '-f', 'mov', p('video-portrait.mov'));
  const { rm } = await import('node:fs/promises');
  await rm(p('video-portrait-flat.mov'));

  ffmpeg(...pattern('640x360', 25, 6), ...tone(6, 550), '-c:v', 'libvpx-vp9', '-b:v', '800k', '-deadline', 'realtime', '-cpu-used', '8', ...keys(25), '-c:a', 'libopus', '-b:a', '96k', '-shortest', p('video-vp9.webm'));

  ffmpeg(...pattern('640x360', 60, 6), ...tone(6, 500), '-filter_complex', '[1]aformat=channel_layouts=stereo[a]', '-map', '0:v', '-map', '[a]', ...h264(60), '-b:v', '1500k', '-c:a', 'aac', '-b:a', '96k', '-shortest', '-movflags', '+faststart', p('video-60.mp4'));

  ffmpeg(...pattern('640x360', 240, 3), ...tone(3, 500), ...h264(240), '-b:v', '3000k', '-c:a', 'aac', '-b:a', '96k', '-shortest', '-f', 'mov', p('video-240.mov'));

  ffmpeg(...pattern('640x480', 30, 5), ...h264(30), '-b:v', '1200k', '-an', '-movflags', '+faststart', p('video-silent.mp4'));

  ffmpeg(...pattern('320x180', 10, 40), ...tone(40, 330), ...h264(10), '-b:v', '150k', '-c:a', 'aac', '-b:a', '48k', '-ac', '1', '-shortest', '-movflags', '+faststart', p('video-long.mp4'));

  ffmpeg('-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30:duration=24,noise=alls=30:allf=t', ...tone(24, 440), '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-g', '30', '-keyint_min', '30', '-sc_threshold', '0', '-b:v', '30M', '-maxrate', '30M', '-bufsize', '60M', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-f', 'mov', p('video-big.mov'));
};
