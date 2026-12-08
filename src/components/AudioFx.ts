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

  /** Rising pack charge hum (Web Audio procedural, 0 external files). */
  packCharge: (durationMs: number) => {
    const ctx = getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const dur = Math.max(0.25, durationMs / 1000);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + dur);
      gain.gain.setValueAtTime(0.02, now);
      gain.gain.linearRampToValueAtTime(0.08, now + dur * 0.85);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      // Ignore autoplay blocks
    }
  },

  /** Electric cyan upgrade flash cue during Diamond pack charge. */
  packDiamondSpark: () => {
    playTone(587.33, 0.12, 'sine', 0.09, 1174.66);
    setTimeout(() => playTone(1318.5, 0.16, 'triangle', 0.08, 1760), 65);
  },

  /** Metallic foil rip (bandpass-filtered noise + sub punch). */
  packTear: () => {
    const ctx = getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const sampleRate = ctx.sampleRate;
      const len = Math.floor(sampleRate * 0.24);
      const buffer = ctx.createBuffer(1, len, sampleRate);
      const channel = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        channel[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(3600, now + 0.22);
      filter.Q.value = 1.4;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);

      playTone(130, 0.14, 'sine', 0.12, 55);
    } catch {
      // Ignore autoplay blocks
    }
  },

  /** Rhythmic ascending pulse for the 3 FIFA-style Diamond walkout beats. */
  packWalkoutBeat: (step: 1 | 2 | 3) => {
    const baseFreq = step === 1 ? 261.63 : step === 2 ? 329.63 : 392.0;
    playTone(baseFreq * 0.5, 0.16, 'triangle', 0.11, baseFreq * 0.42);
    playTone(baseFreq * 2, 0.18, 'sine', 0.08);
  },

  /** Tier-specific reveal chord / fanfare. */
  packReveal: (tier: 'bronze' | 'silver' | 'gold' | 'diamond') => {
    if (tier === 'bronze') {
      playTone(392.0, 0.12, 'triangle', 0.07);
      setTimeout(() => playTone(493.88, 0.18, 'triangle', 0.07), 90);
      return;
    }
    if (tier === 'silver') {
      playTone(440.0, 0.11, 'triangle', 0.07);
      setTimeout(() => playTone(554.37, 0.12, 'triangle', 0.07), 80);
      setTimeout(() => playTone(659.25, 0.22, 'sine', 0.08), 165);
      return;
    }
    if (tier === 'gold') {
      playTone(523.25, 0.11, 'triangle', 0.08);
      setTimeout(() => playTone(659.25, 0.11, 'triangle', 0.08), 85);
      setTimeout(() => playTone(783.99, 0.14, 'triangle', 0.09), 170);
      setTimeout(() => playTone(1046.5, 0.34, 'sine', 0.1), 260);
      return;
    }
    // Diamond grand triumphant chord arpeggio
    playTone(523.25, 0.14, 'triangle', 0.09);
    playTone(261.63, 0.36, 'sine', 0.08);
    setTimeout(() => playTone(659.25, 0.14, 'triangle', 0.09), 80);
    setTimeout(() => playTone(783.99, 0.16, 'triangle', 0.09), 160);
    setTimeout(() => playTone(1046.5, 0.22, 'triangle', 0.1), 240);
    setTimeout(() => {
      playTone(1318.5, 0.42, 'sine', 0.1);
      playTone(1567.98, 0.45, 'sine', 0.08);
    }, 330);
  },
};
