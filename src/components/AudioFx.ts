// Procedural Web Audio API sound effects for arcade minigames and live match highlights

let audioCtx: AudioContext | null = null;
let muted = false;

function getCtx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function setAudioMuted(next: boolean): void {
  muted = next;
}

export function isAudioMuted(): boolean {
  return muted;
}

export function playTone(
  freq: number,
  durationSec = 0.09,
  type: OscillatorType = 'square',
  volume = 0.08,
  slideToFreq?: number
): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideToFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideToFreq), now + durationSec);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.01);
  } catch {
    // Ignore audio context autoplay errors
  }
}

export const sfx = {
  kick: () => playTone(165, 0.08, 'triangle', 0.12, 75),
  score: () => {
    playTone(523.25, 0.08, 'square', 0.07);
    setTimeout(() => playTone(659.25, 0.1, 'square', 0.07), 70);
  },
  goalFanfare: () => {
    playTone(523.25, 0.1, 'square', 0.08);
    setTimeout(() => playTone(659.25, 0.1, 'square', 0.08), 90);
    setTimeout(() => playTone(783.99, 0.12, 'square', 0.08), 180);
    setTimeout(() => playTone(1046.5, 0.24, 'square', 0.09), 280);
  },
  miss: () => playTone(190, 0.16, 'sawtooth', 0.08, 90),
  whistle: () => {
    playTone(2350, 0.14, 'sine', 0.06, 2500);
    setTimeout(() => playTone(2450, 0.18, 'sine', 0.06, 2280), 170);
  },
  save: () => playTone(320, 0.09, 'triangle', 0.1, 480),
  uiClick: () => playTone(440, 0.04, 'triangle', 0.05),
};
