/** The model gets still frames taken from the video in the browser. Sound is not sent. */
export const FRAMES = 8;
const WIDTH = 768;

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function once(video: HTMLVideoElement, event: string) {
  return new Promise<void>((resolve, reject) => {
    const done = (error?: Error) => {
      clearTimeout(timer);
      video.removeEventListener(event, ok);
      video.removeEventListener('error', bad);
      if (error) reject(error); else resolve();
    };
    const ok = () => done();
    const bad = () => done(new Error('unsupported video'));
    const timer = setTimeout(bad, 15000);
    video.addEventListener(event, ok);
    video.addEventListener('error', bad);
  });
}

export async function videoFrames(file: File): Promise<{ name: string; data: string }[]> {
  const video = document.createElement('video');
  const url = URL.createObjectURL(file);
  try {
    video.muted = true;
    video.preload = 'auto';
    video.src = url;
    await once(video, 'loadeddata');
    // Some recordings report an endless duration until the player has looked for the end.
    if (!Number.isFinite(video.duration)) {
      video.currentTime = 1e9;
      await once(video, 'seeked');
    }
    const duration = video.duration;
    if (!Number.isFinite(duration) || !duration || !video.videoWidth) throw new Error('unsupported video');
    const scale = Math.min(1, WIDTH / video.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const frames: { name: string; data: string }[] = [];
    for (let i = 0; i < FRAMES; i++) {
      const at = (duration * (i + 0.5)) / FRAMES;
      const seeked = once(video, 'seeked');
      video.currentTime = at;
      await seeked;
      canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height);
      frames.push({ name: `${file.name} @ ${clock(at)}`, data: canvas.toDataURL('image/jpeg', 0.7) });
    }
    return frames;
  } finally {
    video.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
}
