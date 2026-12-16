import type * as ToneNS from 'tone';
import { isAudioMuted } from '../components/AudioFx';

/**
 * ============================================================================
 * FOOTBITO — HYBRID MATCH AUDIO ENGINE (MP3 clips + Tone.js Reverb/Limiter fallback)
 * ============================================================================
 * Replicates the clean hybrid architecture of `src/utils/packAudio.ts`:
 * - Silently probes optional `.mp3` clips in `public/sfx/match/`:
 *     whistle-start.mp3, whistle-foul.mp3, whistle-fulltime.mp3,
 *     kick.mp3, woodwork.mp3, save.mp3, goal-roar.mp3
 * - Handles missing files (404 / Vite `text/html` fallback) with zero console errors.
 * - Falls back seamlessly to a lazy-loaded Tone.js stadium rig (`Reverb` -> `Limiter`)
 *   for any clip not yet present.
 * - Respects the Match Center global mute toggle and fades out all active audio
 *   cleanly in 150 ms on mute, `Ir al Final`, or modal close.
 */

export type MatchSfxKey =
  | 'whistle-start'
  | 'whistle-foul'
  | 'whistle-fulltime'
  | 'kick'
  | 'woodwork'
  | 'save'
  | 'goal-roar';

export const MATCH_SFX_SAMPLE_URLS: Readonly<Record<MatchSfxKey, string>> = {
  'whistle-start': '/sfx/match/whistle-start.mp3',
  'whistle-foul': '/sfx/match/whistle-foul.mp3',
  'whistle-fulltime': '/sfx/match/whistle-fulltime.mp3',
  kick: '/sfx/match/kick.mp3',
  woodwork: '/sfx/match/woodwork.mp3',
  save: '/sfx/match/save.mp3',
  'goal-roar': '/sfx/match/goal-roar.mp3',
};

const CLIP_VOLUMES: Readonly<Record<MatchSfxKey, number>> = {
  'whistle-start': 0.85,
  'whistle-foul': 0.85,
  'whistle-fulltime': 0.9,
  kick: 0.72,
  woodwork: 0.95,
  save: 0.88,
  'goal-roar': 1.0,
};

const STOP_FADEOUT_SEC = 0.15;

interface ActiveMatchSample {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

interface MatchToneRig {
  Tone: typeof ToneNS;
  masterGain: ToneNS.Gain;
  limiter: ToneNS.Limiter;
  reverb: ToneNS.Reverb;
  whistleSynth: ToneNS.Synth;
  kickMembrane: ToneNS.MembraneSynth;
  metalPost: ToneNS.MetalSynth;
  crowdFilter: ToneNS.Filter;
  crowdNoise: ToneNS.NoiseSynth;
  fanfarePoly: ToneNS.PolySynth;
}

let sampleCtx: AudioContext | null = null;
const sampleBuffers = new Map<MatchSfxKey, AudioBuffer | null>();
const samplePromises = new Map<MatchSfxKey, Promise<AudioBuffer | null>>();
const activeSamples = new Set<ActiveMatchSample>();

let rigPromise: Promise<MatchToneRig | null> | null = null;
let rigInstance: MatchToneRig | null = null;
let sessionEpoch = 0;
let scheduledTimers: number[] = [];

function clearTimers(): void {
  for (const id of scheduledTimers) {
    window.clearTimeout(id);
  }
  scheduledTimers = [];
}

function getSampleCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sampleCtx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      sampleCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sampleCtx.state === 'suspended') {
    void sampleCtx.resume().catch(() => {});
  }
  return sampleCtx;
}

function loadMatchSample(key: MatchSfxKey): Promise<AudioBuffer | null> {
  if (typeof window === 'undefined' || isAudioMuted()) return Promise.resolve(null);
  if (sampleBuffers.has(key)) return Promise.resolve(sampleBuffers.get(key) ?? null);
  const inflight = samplePromises.get(key);
  if (inflight) return inflight;

  const p = (async (): Promise<AudioBuffer | null> => {
    const ctx = getSampleCtx();
    if (!ctx) return null;
    try {
      const res = await fetch(MATCH_SFX_SAMPLE_URLS[key], { cache: 'no-cache' });
      if (!res.ok) {
        sampleBuffers.set(key, null);
        return null;
      }
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html') || ct.includes('application/json')) {
        sampleBuffers.set(key, null);
        return null;
      }
      const arr = await res.arrayBuffer();
      if (arr.byteLength < 256) {
        sampleBuffers.set(key, null);
        return null;
      }
      const decoded = await ctx.decodeAudioData(arr.slice(0));
      sampleBuffers.set(key, decoded);
      return decoded;
    } catch {
      sampleBuffers.set(key, null);
      return null;
    } finally {
      samplePromises.delete(key);
    }
  })();

  samplePromises.set(key, p);
  return p;
}

async function ensureMatchToneRig(): Promise<MatchToneRig | null> {
  if (typeof window === 'undefined' || isAudioMuted()) return null;
  if (rigInstance) {
    try {
      if (rigInstance.Tone.getContext().state !== 'running') {
        await rigInstance.Tone.start();
      }
    } catch {
      // Ignore autoplay blocks
    }
    return rigInstance;
  }
  if (rigPromise) return rigPromise;

  rigPromise = (async () => {
    try {
      const Tone = await import('tone');
      if (Tone.getContext().state !== 'running') {
        await Tone.start().catch(() => {});
      }
      const limiter = new Tone.Limiter(-2).toDestination();
      const masterGain = new Tone.Gain(0.68).connect(limiter);
      const reverb = new Tone.Reverb({ decay: 1.6, wet: 0.28 }).connect(masterGain);

      const whistleSynth = new Tone.Synth({
        oscillator: { type: 'sine' },
        envelope: { attack: 0.015, decay: 0.08, sustain: 0.72, release: 0.1 },
      }).connect(reverb);

      const kickMembrane = new Tone.MembraneSynth({
        pitchDecay: 0.04,
        octaves: 4,
        envelope: { attack: 0.004, decay: 0.14, sustain: 0, release: 0.08 },
      }).connect(masterGain);

      const metalPost = new Tone.MetalSynth({
        envelope: { attack: 0.002, decay: 0.28, release: 0.18 },
        harmonicity: 5.1,
        modulationIndex: 28,
        resonance: 2600,
        octaves: 1.4,
      }).connect(reverb);
      metalPost.volume.value = -8;

      const crowdFilter = new Tone.Filter({
        type: 'bandpass',
        frequency: 920,
        Q: 1.1,
      }).connect(reverb);
      const crowdNoise = new Tone.NoiseSynth({
        noise: { type: 'pink' },
        envelope: { attack: 0.08, decay: 0.9, sustain: 0.15, release: 0.7 },
      }).connect(crowdFilter);
      crowdNoise.volume.value = -10;

      const fanfarePoly = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.02, decay: 0.25, sustain: 0.35, release: 0.5 },
      }).connect(reverb);
      fanfarePoly.volume.value = -8;

      rigInstance = {
        Tone,
        masterGain,
        limiter,
        reverb,
        whistleSynth,
        kickMembrane,
        metalPost,
        crowdFilter,
        crowdNoise,
        fanfarePoly,
      };
      return rigInstance;
    } catch {
      rigPromise = null;
      return null;
    }
  })();

  return rigPromise;
}

function playDecodedSample(key: MatchSfxKey, buffer: AudioBuffer): boolean {
  const ctx = getSampleCtx();
  if (!ctx || isAudioMuted()) return false;
  try {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(CLIP_VOLUMES[key], ctx.currentTime);
    src.connect(gain);
    gain.connect(ctx.destination);

    const entry: ActiveMatchSample = { source: src, gain };
    activeSamples.add(entry);
    src.onended = () => {
      activeSamples.delete(entry);
      try {
        src.disconnect();
        gain.disconnect();
      } catch {
        // Already disconnected
      }
    };
    src.start(0);
    return true;
  } catch {
    return false;
  }
}

function playToneFallback(rig: MatchToneRig, key: MatchSfxKey): void {
  const now = rig.Tone.now();
  try {
    switch (key) {
      case 'whistle-start':
        rig.whistleSynth.triggerAttackRelease('F#7', 0.26, now, 0.55);
        break;
      case 'whistle-foul':
        rig.whistleSynth.triggerAttackRelease('G7', 0.14, now, 0.5);
        rig.whistleSynth.triggerAttackRelease('F#7', 0.12, now + 0.17, 0.45);
        break;
      case 'whistle-fulltime':
        rig.whistleSynth.triggerAttackRelease('F#7', 0.16, now, 0.5);
        rig.whistleSynth.triggerAttackRelease('F#7', 0.16, now + 0.22, 0.5);
        rig.whistleSynth.triggerAttackRelease('G7', 0.42, now + 0.44, 0.58);
        break;
      case 'kick':
        rig.kickMembrane.triggerAttackRelease('C2', '16n', now, 0.72);
        break;
      case 'woodwork':
        rig.metalPost.triggerAttackRelease('C5', '8n', now, 0.85);
        rig.kickMembrane.triggerAttackRelease('G2', '16n', now, 0.45);
        break;
      case 'save':
        rig.kickMembrane.triggerAttackRelease('E2', '16n', now, 0.6);
        rig.crowdFilter.frequency.setValueAtTime(750, now);
        rig.crowdFilter.frequency.exponentialRampToValueAtTime(420, now + 0.45);
        rig.crowdNoise.triggerAttackRelease(0.38, now + 0.04, 0.55);
        break;
      case 'goal-roar':
        rig.crowdFilter.frequency.setValueAtTime(520, now);
        rig.crowdFilter.frequency.exponentialRampToValueAtTime(1450, now + 0.55);
        rig.crowdNoise.triggerAttackRelease(1.4, now, 0.85);
        rig.fanfarePoly.triggerAttackRelease(['C5', 'E5', 'G5'], 0.35, now + 0.02, 0.65);
        rig.fanfarePoly.triggerAttackRelease(['G5', 'C6'], 0.6, now + 0.28, 0.75);
        break;
    }
  } catch {
    // Ignore transient Tone timing errors
  }
}

/**
 * Silently preloads any available `.mp3` clips in `public/sfx/match/` when Match Center opens.
 */
export function warmupMatchAudio(): void {
  if (typeof window === 'undefined' || isAudioMuted()) return;
  const keys = Object.keys(MATCH_SFX_SAMPLE_URLS) as MatchSfxKey[];
  for (const k of keys) {
    void loadMatchSample(k);
  }
}

/**
 * Plays a match sound effect using its `.mp3` clip if present in `public/sfx/match/`,
 * falling back seamlessly to the Tone.js stadium rig otherwise.
 */
export function playMatchSfx(key: MatchSfxKey): void {
  if (typeof window === 'undefined' || isAudioMuted()) return;
  const epoch = sessionEpoch;

  const cached = sampleBuffers.get(key);
  if (cached) {
    playDecodedSample(key, cached);
    return;
  }

  void (async () => {
    const buf = await loadMatchSample(key);
    if (epoch !== sessionEpoch || isAudioMuted()) return;
    if (buf) {
      playDecodedSample(key, buf);
      return;
    }
    const rig = await ensureMatchToneRig();
    if (!rig || epoch !== sessionEpoch || isAudioMuted()) return;
    playToneFallback(rig, key);
  })();
}

/**
 * Stops all active match audio cleanly with a 150 ms fade-out (called on mute,
 * `Ir al Final`, or closing the Match Center modal).
 */
export function stopMatchAudio(): void {
  sessionEpoch += 1;
  clearTimers();

  const ctx = sampleCtx;
  const now = ctx?.currentTime ?? 0;
  for (const entry of Array.from(activeSamples)) {
    try {
      if (ctx) {
        entry.gain.gain.cancelScheduledValues(now);
        entry.gain.gain.setValueAtTime(entry.gain.gain.value, now);
        entry.gain.gain.linearRampToValueAtTime(0.0001, now + STOP_FADEOUT_SEC);
        entry.source.stop(now + STOP_FADEOUT_SEC + 0.02);
      } else {
        entry.source.stop();
      }
    } catch {
      // Already stopped
    }
    activeSamples.delete(entry);
  }

  if (rigInstance) {
    try {
      rigInstance.fanfarePoly.releaseAll();
      rigInstance.whistleSynth.triggerRelease();
    } catch {
      // Ignore release races
    }
  }
}
