/**
 * Browsers (and Claude's frame) only allow audio that starts from a tap. We create
 * and resume one AudioContext on the viewer's "Set done" tap, then reuse it when
 * the rest timer ends.
 */
let ctx: AudioContext | null = null;

export function unlockAudio(): void {
  try {
    if (!ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      ctx = new Ctx();
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
  } catch {
    ctx = null;
  }
}

export function beep(): void {
  if (!ctx || ctx.state !== "running") return;
  const c = ctx;
  [0, 0.25, 0.5].forEach((t) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.25, c.currentTime + t);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + t + 0.18);
    o.connect(g).connect(c.destination);
    o.start(c.currentTime + t);
    o.stop(c.currentTime + t + 0.2);
  });
}
