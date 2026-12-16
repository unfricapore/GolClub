import type * as ToneNS from 'tone';
import type { PlayerTier } from '../types/game';
import { isAudioMuted } from '../components/AudioFx';

/**
 * ============================================================================
 * FOOTBITO — HYBRID PACK OPENING AUDIO ENGINE (MP3 clips + Tone.js fallback)
 * ============================================================================
 * - Plays cleaned & normalized (-16 LUFS) `.mp3` clips from `public/sfx/packs/`:
 *     pack-charge.mp3, pack-tear.mp3, walkout-hit.mp3,
 *     reveal-bronze.mp3, reveal-silver.mp3, reveal-gold.mp3, reveal-diamond.mp3
 * - Silently probes & decodes available MP3s via `fetch` + `AudioContext.decodeAudioData`
 *   (cleanly ignoring missing files and Vite's `text/html` SPA fallback with zero errors).
 * - Automatically falls back to the lazy-loaded Tone.js cinematic synth rig (Reverb -> Limiter)
 *   for any clip not yet present (e.g. Bronze / Silver reveals).
 * - Synchronizes `pack-charge.mp3` playbackRate to match each tier's charge duration so the
 *   riser climax lands right on the tear frame, applies a 120 ms cross-fade between consecutive
 *   `walkout-hit.mp3` beats (0.94 -> 1.00 -> 1.07 -> 1.15), and fades out all active audio in
 *   150 ms on skip, mute, or modal close.
 */

export type PackSfxKey =
  | 'charge'
  | 'diamondUpgrade'
  | 'tear'
  | 'walkoutHit'
  | 'revealBronze'
  | 'revealSilver'
  | 'revealGold'
  | 'revealDiamond';

export const PACK_SFX_SAMPLE_URLS: Readonly<Record<PackSfxKey, string>> = {
  charge: '/sfx/packs/pack-charge.mp3',
  diamondUpgrade: '/sfx/packs/diamond-upgrade.mp3',
  tear: '/sfx/packs/pack-tear.mp3',
  walkoutHit: '/sfx/packs/walkout-hit.mp3',
  revealBronze: '/sfx/packs/reveal-bronze.mp3',
  revealSilver: '/sfx/packs/reveal-silver.mp3',
  revealGold: '/sfx/packs/reveal-gold.mp3',
  revealDiamond: '/sfx/packs/reveal-diamond.mp3',
};

const WALKOUT_PLAYBACK_RATES: Readonly<Record<1 | 2 | 3 | 4, number>> = {
  1: 0.94,
  2: 1.0,
  3: 1.07,
  4: 1.15,
};

/**
 * Calibrated mix balance for -16 LUFS normalized MP3 clips:
 * - Charge sits subtly underneath to build headroom for tear & reveal
 * - Tear & Walkout hits strike firmly
 * - Gold & Diamond fanfares take center stage
 */
const CLIP_VOLUMES: Readonly<Record<PackSfxKey, number>> = {
  charge: 0.75,
  diamondUpgrade: 0.9,
  tear: 0.9,
  walkoutHit: 0.9,
  revealBronze: 0.95,
  revealSilver: 0.95,
  revealGold: 1.0,
  revealDiamond: 1.0,
};

const MP3_STOP_FADEOUT_SEC = 0.15; // 150 ms clean fade-out on skip / mute / close
const WALKOUT_CROSSFADE_SEC = 0.12; // 120 ms fade-out on prior walkout beat to prevent buildup
const TONE_FALLBACK_GAIN = 0.76; // Matched to -16 LUFS MP3 clips (no jump between synth & MP3)

interface ActiveSampleNode {
  key: PackSfxKey;
  source: AudioBufferSourceNode;
  gain: GainNode;
}

interface ToneRig {
  Tone: typeof ToneNS;
  masterGain: ToneNS.Gain;
  limiter: ToneNS.Limiter;
  reverb: ToneNS.Reverb;
  chargeFilter: ToneNS.Filter;
  chargePad: ToneNS.PolySynth;
  chargeSub: ToneNS.Synth;
  tearFilter: ToneNS.Filter;
  tearNoise: ToneNS.NoiseSynth;
  impactDrum: ToneNS.MembraneSynth;
  chimeSynth: ToneNS.PolySynth;
  brassSynth: ToneNS.PolySynth;
  sparkleSynth: ToneNS.PolySynth;
}

let sampleCtx: AudioContext | null = null;
const sampleBuffers = new Map<PackSfxKey, AudioBuffer | null>();
const sampleLoadPromises = new Map<PackSfxKey, Promise<AudioBuffer | null>>();
const activeSampleNodes = new Set<ActiveSampleNode>();

let rigPromise: Promise<ToneRig | null> | null = null;
let rigInstance: ToneRig | null = null;
let activeSessionId = 0;
let scheduledTimeouts: number[] = [];

function clearScheduledAudioTimers(): void {
  for (const id of scheduledTimeouts) {
    window.clearTimeout(id);
  }
  scheduledTimeouts = [];
}

function scheduleAudioStep(sessionId: number, fn: () => void, delayMs: number): void {
  const id = window.setTimeout(() => {
    if (sessionId !== activeSessionId || isAudioMuted()) return;
    try {
      fn();
    } catch {
      // Ignore transient WebAudio timing races
    }
  }, delayMs);
  scheduledTimeouts.push(id);
}

function getSampleAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sampleCtx) {
    const AudioCtxCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxCtor) return null;
    try {
      sampleCtx = new AudioCtxCtor();
    } catch {
      return null;
    }
  }
  if (sampleCtx.state === 'suspended') {
    void sampleCtx.resume().catch(() => {});
  }
  return sampleCtx;
}

/**
 * Silently probes & decodes a single `.mp3` clip from `public/sfx/packs/`.
 * - Uses `cache: 'no-cache'` so the browser always revalidates with the server and NEVER
 *   serves a stale `text/html` SPA fallback from disk cache after new `.mp3` files are added.
 * - Caches the decoded `AudioBuffer` (or `null` when missing) in memory for the whole session
 *   so each file is fetched at most once per page load.
 */
function loadPackSample(key: PackSfxKey): Promise<AudioBuffer | null> {
  if (typeof window === 'undefined' || isAudioMuted()) {
    return Promise.resolve(null);
  }
  if (sampleBuffers.has(key)) {
    return Promise.resolve(sampleBuffers.get(key) ?? null);
  }
  const inflight = sampleLoadPromises.get(key);
  if (inflight) return inflight;

  const promise = (async (): Promise<AudioBuffer | null> => {
    const ctx = getSampleAudioContext();
    if (!ctx) return null;
    const url = PACK_SFX_SAMPLE_URLS[key];
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) {
        sampleBuffers.set(key, null);
        return null;
      }
      const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
      // Vite / SPA servers return `200 OK` with `text/html` for non-existent public files
      if (
        contentType.includes('text/html') ||
        contentType.includes('application/json') ||
        contentType.includes('text/plain')
      ) {
        sampleBuffers.set(key, null);
        return null;
      }
      const arrayBuf = await res.arrayBuffer();
      if (arrayBuf.byteLength < 128) {
        sampleBuffers.set(key, null);
        return null;
      }
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      sampleBuffers.set(key, decoded);
      return decoded;
    } catch {
      sampleBuffers.set(key, null);
      return null;
    } finally {
      sampleLoadPromises.delete(key);
    }
  })();

  sampleLoadPromises.set(key, promise);
  return promise;
}

/**
 * Fires parallel non-blocking preloads for all 7 `.mp3` slots in `public/sfx/packs/`.
 */
function preloadAllPackSamples(): void {
  if (typeof window === 'undefined' || isAudioMuted()) return;
  for (const key of Object.keys(PACK_SFX_SAMPLE_URLS) as PackSfxKey[]) {
    void loadPackSample(key);
  }
}

/**
 * Plays a decoded MP3 sample if present in `public/sfx/packs/`, returning `true` when played.
 */
function tryPlayMp3Clip(
  key: PackSfxKey,
  options?: { playbackRate?: number; offsetSec?: number; fadeInSec?: number; volumeScale?: number }
): boolean {
  if (isAudioMuted()) return false;
  const buffer = sampleBuffers.get(key);
  if (!buffer) return false;
  const ctx = getSampleAudioContext();
  if (!ctx) return false;

  try {
    const rate = options?.playbackRate ?? 1.0;
    const offset = Math.max(0, Math.min(buffer.duration - 0.05, options?.offsetSec ?? 0));
    const fadeIn = Math.max(0, options?.fadeInSec ?? 0);
    const targetVol = (CLIP_VOLUMES[key] ?? 0.85) * (options?.volumeScale ?? 1);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.setValueAtTime(rate, ctx.currentTime);

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    if (fadeIn > 0.004) {
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(targetVol, now + fadeIn);
    } else {
      gain.gain.setValueAtTime(targetVol, now);
    }

    source.connect(gain);
    gain.connect(ctx.destination);

    const entry: ActiveSampleNode = { key, source, gain };
    activeSampleNodes.add(entry);
    source.onended = () => {
      activeSampleNodes.delete(entry);
      try {
        source.disconnect();
        gain.disconnect();
      } catch {
        // Already disconnected
      }
    };

    source.start(now, offset);
    return true;
  } catch {
    return false;
  }
}

function fadeOutSampleNodes(nodes: ActiveSampleNode[], fadeSec: number): void {
  const ctx = sampleCtx;
  if (!ctx || nodes.length === 0) return;
  const now = ctx.currentTime;

  for (const node of nodes) {
    activeSampleNodes.delete(node);
    const { source, gain } = node;
    try {
      const currentVal = Math.max(0.0001, gain.gain.value);
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(currentVal, now);
      gain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      source.stop(now + fadeSec + 0.015);
    } catch {
      try {
        source.stop();
      } catch {
        // Already stopped
      }
    }
  }
}

function fadeOutClipKey(key: PackSfxKey, fadeSec: number): void {
  const matching = Array.from(activeSampleNodes).filter((n) => n.key === key);
  fadeOutSampleNodes(matching, fadeSec);
}

function fadeOutAllMp3Clips(fadeSec = MP3_STOP_FADEOUT_SEC): void {
  fadeOutSampleNodes(Array.from(activeSampleNodes), fadeSec);
}

async function ensureToneRig(): Promise<ToneRig | null> {
  if (typeof window === 'undefined' || isAudioMuted()) return null;

  if (!rigPromise) {
    rigPromise = (async () => {
      try {
        const Tone = await import('tone');
        const limiter = new Tone.Limiter(-2).toDestination();
        const masterGain = new Tone.Gain(TONE_FALLBACK_GAIN).connect(limiter);
        const reverb = new Tone.Reverb({
          decay: 1.9,
          preDelay: 0.025,
          wet: 0.3,
        }).connect(masterGain);

        const chargeFilter = new Tone.Filter({
          type: 'lowpass',
          frequency: 240,
          Q: 2.2,
          rolloff: -24,
        }).connect(reverb);

        const chargePad = new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'sawtooth' },
          envelope: { attack: 0.22, decay: 0.4, sustain: 0.72, release: 0.35 },
          volume: -14,
        }).connect(chargeFilter);

        const chargeSub = new Tone.Synth({
          oscillator: { type: 'sine' },
          envelope: { attack: 0.14, decay: 0.3, sustain: 0.85, release: 0.25 },
          volume: -11,
        }).connect(masterGain);

        const tearFilter = new Tone.Filter({
          type: 'bandpass',
          frequency: 1900,
          Q: 1.4,
        }).connect(reverb);

        const tearNoise = new Tone.NoiseSynth({
          noise: { type: 'white' },
          envelope: { attack: 0.012, decay: 0.24, sustain: 0.04, release: 0.12 },
          volume: -8,
        }).connect(tearFilter);

        const impactDrum = new Tone.MembraneSynth({
          pitchDecay: 0.085,
          octaves: 5.5,
          oscillator: { type: 'sine' },
          envelope: { attack: 0.004, decay: 0.52, sustain: 0.02, release: 0.32 },
          volume: -3,
        }).connect(reverb);

        const chimeSynth = new Tone.PolySynth(Tone.FMSynth, {
          harmonicity: 3.01,
          modulationIndex: 8,
          oscillator: { type: 'sine' },
          modulation: { type: 'triangle' },
          envelope: { attack: 0.008, decay: 0.45, sustain: 0.15, release: 0.75 },
          modulationEnvelope: { attack: 0.006, decay: 0.22, sustain: 0.05, release: 0.35 },
          volume: -10,
        }).connect(reverb);

        const brassFilter = new Tone.Filter({
          type: 'lowpass',
          frequency: 2600,
          Q: 1.1,
        }).connect(reverb);

        const brassSynth = new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'fatsawtooth', count: 3, spread: 18 },
          envelope: { attack: 0.035, decay: 0.38, sustain: 0.55, release: 0.9 },
          volume: -11,
        }).connect(brassFilter);

        const sparkleSynth = new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.006, decay: 0.28, sustain: 0.05, release: 0.55 },
          volume: -12,
        }).connect(reverb);

        const rig: ToneRig = {
          Tone,
          masterGain,
          limiter,
          reverb,
          chargeFilter,
          chargePad,
          chargeSub,
          tearFilter,
          tearNoise,
          impactDrum,
          chimeSynth,
          brassSynth,
          sparkleSynth,
        };
        rigInstance = rig;
        return rig;
      } catch {
        rigPromise = null;
        return null;
      }
    })();
  }

  const rig = await rigPromise;
  if (!rig) return null;

  try {
    if (rig.Tone.getContext().state !== 'running') {
      await rig.Tone.start();
    }
    rig.masterGain.gain.cancelScheduledValues(rig.Tone.now());
    rig.masterGain.gain.setValueAtTime(TONE_FALLBACK_GAIN, rig.Tone.now());
  } catch {
    return null;
  }

  return rig;
}

/**
 * Unlocks Web Audio / Tone.js inside a user click gesture and silently preloads any `.mp3`
 * files placed inside `public/sfx/packs/`.
 */
export function warmupPackAudio(): void {
  if (isAudioMuted()) return;
  preloadAllPackSamples();
  void ensureToneRig();
}

/**
 * Smoothly fades out active MP3 clips (150 ms) and stops/releases all active Tone.js voices.
 * Must be called on skip, mute toggle, or modal unmount.
 */
export function stopPackAudio(): void {
  activeSessionId += 1;
  clearScheduledAudioTimers();
  fadeOutAllMp3Clips(MP3_STOP_FADEOUT_SEC);

  const rig = rigInstance;
  if (!rig) return;
  try {
    const now = rig.Tone.now();
    rig.chargePad.releaseAll(now);
    rig.chargeSub.triggerRelease(now);
    rig.chimeSynth.releaseAll(now);
    rig.brassSynth.releaseAll(now);
    rig.sparkleSynth.releaseAll(now);
    rig.impactDrum.triggerRelease(now);
    rig.tearNoise.triggerRelease(now);
    rig.chargeFilter.frequency.cancelScheduledValues(now);
    rig.tearFilter.frequency.cancelScheduledValues(now);
  } catch {
    // Ignore context teardown races
  }
}

/**
 * Phase 1: Rising tension charge synchronized to `durationMs`.
 * Adapts `pack-charge.mp3` playbackRate (and upper-riser offset for snappy Bronze/Silver opens)
 * so the riser climax arrives right as the pack tears open.
 */
export function playPackCharge(durationMs: number, tier: PlayerTier): void {
  if (isAudioMuted()) return;
  const sessionId = activeSessionId;
  const durationSec = Math.max(0.4, durationMs / 1000);

  void loadPackSample('charge').then((chargeBuf) => {
    if (sessionId !== activeSessionId || isAudioMuted()) return;
    if (chargeBuf) {
      // Trimmed pack-charge.mp3 reaches its full climax at ~89% of its length (~3.25s on 3.65s clip)
      const climaxSec = Math.min(chargeBuf.duration * 0.9, 3.25);
      const isQuickBasic = tier === 'bronze' || tier === 'silver';
      const playbackRate = isQuickBasic
        ? 1.55
        : Math.max(0.95, Math.min(1.75, climaxSec / durationSec));
      const offsetSec = isQuickBasic
        ? Math.max(0, climaxSec - durationSec * playbackRate)
        : 0;

      if (
        tryPlayMp3Clip('charge', {
          playbackRate,
          offsetSec,
          fadeInSec: offsetSec > 0 ? 0.06 : 0,
        })
      ) {
        return;
      }
    }

    void ensureToneRig().then((rig) => {
      if (!rig || sessionId !== activeSessionId || isAudioMuted()) return;
      const now = rig.Tone.now();
      const startFreq = tier === 'diamond' || tier === 'gold' ? 210 : 260;
      const peakFreq = tier === 'diamond' ? 2900 : tier === 'gold' ? 2200 : 1350;

      rig.chargeFilter.frequency.cancelScheduledValues(now);
      rig.chargeFilter.frequency.setValueAtTime(startFreq, now);
      rig.chargeFilter.frequency.exponentialRampToValueAtTime(peakFreq, now + durationSec * 0.94);

      rig.chargeSub.triggerAttackRelease(
        tier === 'bronze' ? 'D2' : 'C2',
        durationSec * 0.95,
        now,
        0.72
      );
      const padNotes = tier === 'diamond' || tier === 'gold' ? ['C3', 'G3', 'D4'] : ['D3', 'A3'];
      rig.chargePad.triggerAttackRelease(padNotes, durationSec * 0.94, now, 0.55);
    });
  });
}

/**
 * Diamond mid-charge surprise: plays `diamond-upgrade.mp3` layered over `pack-charge.mp3`
 * right as the aura shifts from gold to electric cyan (falls back to Tone.js if missing).
 */
export function playDiamondUpgradeSpark(): void {
  if (isAudioMuted()) return;
  const sessionId = activeSessionId;

  void loadPackSample('diamondUpgrade').then(() => {
    if (sessionId !== activeSessionId || isAudioMuted()) return;
    if (tryPlayMp3Clip('diamondUpgrade', { playbackRate: 1.0 })) return;

    void ensureToneRig().then((rig) => {
      if (!rig || sessionId !== activeSessionId || isAudioMuted()) return;
      const now = rig.Tone.now();
      rig.impactDrum.triggerAttackRelease('G1', '8n', now, 0.72);
      rig.chimeSynth.triggerAttackRelease(['G5', 'C6', 'E6'], '8n', now + 0.015, 0.68);
      rig.sparkleSynth.triggerAttackRelease('G6', '16n', now + 0.09, 0.55);
      rig.sparkleSynth.triggerAttackRelease('C7', '16n', now + 0.16, 0.5);
    });
  });
}

/**
 * Phase 2: Pack tear explosion (`pack-tear.mp3` if present, else Tone.js foil noise + sub punch).
 * Cleanly fades out the charge riser (and any lingering diamond upgrade tail) over 120 ms on impact.
 */
export function playPackTear(tier: PlayerTier): void {
  if (isAudioMuted()) return;
  const sessionId = activeSessionId;
  fadeOutClipKey('charge', WALKOUT_CROSSFADE_SEC);
  fadeOutClipKey('diamondUpgrade', WALKOUT_CROSSFADE_SEC);

  void loadPackSample('tear').then(() => {
    if (sessionId !== activeSessionId || isAudioMuted()) return;
    if (tryPlayMp3Clip('tear', { playbackRate: 1.0 })) {
      if (rigInstance) {
        const now = rigInstance.Tone.now();
        rigInstance.chargePad.releaseAll(now);
        rigInstance.chargeSub.triggerRelease(now);
      }
      return;
    }

    void ensureToneRig().then((rig) => {
      if (!rig || sessionId !== activeSessionId || isAudioMuted()) return;
      const now = rig.Tone.now();
      rig.chargePad.releaseAll(now);
      rig.chargeSub.triggerRelease(now);

      rig.tearFilter.frequency.cancelScheduledValues(now);
      rig.tearFilter.frequency.setValueAtTime(1100, now);
      rig.tearFilter.frequency.exponentialRampToValueAtTime(4200, now + 0.12);
      rig.tearFilter.frequency.exponentialRampToValueAtTime(850, now + 0.34);
      rig.tearNoise.triggerAttackRelease(0.28, now, 0.9);

      const punchNote = tier === 'diamond' ? 'C1' : tier === 'gold' ? 'D1' : 'F1';
      rig.impactDrum.triggerAttackRelease(punchNote, '8n', now, tier === 'diamond' ? 1.0 : 0.82);

      if (tier === 'gold' || tier === 'diamond') {
        rig.chimeSynth.triggerAttackRelease(tier === 'diamond' ? 'C6' : 'A5', '16n', now + 0.04, 0.45);
      }
    });
  });
}

/**
 * Phase 3 (Diamond Walkout): 4 escalating cinematic hits.
 * Uses `walkout-hit.mp3` with progressive playbackRate (0.94 -> 1.00 -> 1.07 -> 1.15) and applies
 * a clean 120 ms fade-out to the prior walkout hit instance so steps never stack into mud.
 */
export function playWalkoutBeat(stepIndex: 1 | 2 | 3 | 4): void {
  if (isAudioMuted()) return;
  const sessionId = activeSessionId;
  const rate = WALKOUT_PLAYBACK_RATES[stepIndex];

  // Cleanly cross-fade out any previous walkout hit (and tear tail on beat 1) over 120 ms
  fadeOutClipKey('walkoutHit', WALKOUT_CROSSFADE_SEC);
  if (stepIndex === 1) {
    fadeOutClipKey('tear', WALKOUT_CROSSFADE_SEC);
  }

  void loadPackSample('walkoutHit').then(() => {
    if (sessionId !== activeSessionId || isAudioMuted()) return;
    if (tryPlayMp3Clip('walkoutHit', { playbackRate: rate })) return;

    void ensureToneRig().then((rig) => {
      if (!rig || sessionId !== activeSessionId || isAudioMuted()) return;
      const now = rig.Tone.now();
      const drumNotes: Record<1 | 2 | 3 | 4, string> = {
        1: 'C1',
        2: 'D1',
        3: 'E1',
        4: 'G1',
      };
      const chimeChords: Record<1 | 2 | 3 | 4, string[]> = {
        1: ['C5', 'G5'],
        2: ['D5', 'A5'],
        3: ['E5', 'B5'],
        4: ['G5', 'C6', 'D6'],
      };
      const shimmerNotes: Record<1 | 2 | 3 | 4, string> = {
        1: 'G5',
        2: 'A5',
        3: 'B5',
        4: 'E6',
      };

      rig.impactDrum.triggerAttackRelease(drumNotes[stepIndex], '4n', now, 0.95);
      rig.chimeSynth.triggerAttackRelease(chimeChords[stepIndex], '4n', now + 0.02, 0.65);
      rig.sparkleSynth.triggerAttackRelease(shimmerNotes[stepIndex], '8n', now + 0.14, 0.42);
    });
  });
}

/**
 * Final Reveal Fanfare differentiated by player rarity tier
 * (`reveal-{tier}.mp3` if present, else balanced Tone.js tier fanfare).
 */
export function playPackReveal(tier: PlayerTier): void {
  if (isAudioMuted()) return;
  const sessionId = activeSessionId;

  // Give the reveal fanfare clean acoustic space by softly fading out any charge/upgrade/tear/walkout tail
  fadeOutClipKey('charge', WALKOUT_CROSSFADE_SEC);
  fadeOutClipKey('diamondUpgrade', WALKOUT_CROSSFADE_SEC);
  fadeOutClipKey('tear', MP3_STOP_FADEOUT_SEC);
  fadeOutClipKey('walkoutHit', MP3_STOP_FADEOUT_SEC);

  const clipKeyByTier: Record<PlayerTier, PackSfxKey> = {
    bronze: 'revealBronze',
    silver: 'revealSilver',
    gold: 'revealGold',
    diamond: 'revealDiamond',
  };

  void loadPackSample(clipKeyByTier[tier]).then(() => {
    if (sessionId !== activeSessionId || isAudioMuted()) return;
    if (tryPlayMp3Clip(clipKeyByTier[tier], { playbackRate: 1.0 })) {
      if (rigInstance) {
        const now = rigInstance.Tone.now();
        rigInstance.chargePad.releaseAll(now);
        rigInstance.chargeSub.triggerRelease(now);
      }
      return;
    }

    void ensureToneRig().then((rig) => {
      if (!rig || sessionId !== activeSessionId || isAudioMuted()) return;
      const now = rig.Tone.now();
      rig.chargePad.releaseAll(now);
      rig.chargeSub.triggerRelease(now);

      if (tier === 'bronze') {
        rig.impactDrum.triggerAttackRelease('F1', '8n', now, 0.56);
        rig.brassSynth.triggerAttackRelease(['F3', 'A3', 'C4'], '4n', now + 0.02, 0.62);
        return;
      }

      if (tier === 'silver') {
        rig.impactDrum.triggerAttackRelease('G1', '8n', now, 0.68);
        const arp = ['G4', 'B4', 'D5', 'G5'];
        arp.forEach((note, idx) => {
          scheduleAudioStep(
            sessionId,
            () => {
              rig.chimeSynth.triggerAttackRelease(note, '8n', rig.Tone.now(), 0.72);
            },
            idx * 85
          );
        });
        rig.brassSynth.triggerAttackRelease(['G3', 'D4'], '4n', now + 0.05, 0.54);
        return;
      }

      if (tier === 'gold') {
        rig.impactDrum.triggerAttackRelease('C1', '4n', now, 0.88);
        rig.chargeSub.triggerAttackRelease('C2', 1.15, now, 0.72);
        rig.brassSynth.triggerAttackRelease(['C4', 'E4', 'G4', 'C5'], 0.95, now + 0.02, 0.76);
        scheduleAudioStep(
          sessionId,
          () => {
            rig.chimeSynth.triggerAttackRelease(['G5', 'C6'], '4n', rig.Tone.now(), 0.56);
          },
          140
        );
        scheduleAudioStep(
          sessionId,
          () => {
            rig.brassSynth.triggerAttackRelease(
              ['E4', 'G4', 'C5', 'E5'],
              0.85,
              rig.Tone.now(),
              0.68
            );
          },
          240
        );
        return;
      }

      // DIAMOND fallback: bass drop + epic stadium chord + ascending sparkle cascade
      rig.impactDrum.triggerAttackRelease('C1', '2n', now, 1.0);
      rig.chargeSub.triggerAttackRelease('C2', 1.85, now, 0.88);
      rig.brassSynth.triggerAttackRelease(['C4', 'G4', 'B4', 'D5', 'G5'], 1.55, now + 0.03, 0.82);
      rig.chimeSynth.triggerAttackRelease(['C5', 'G5', 'C6'], '2n', now + 0.05, 0.7);

      const cascade = ['C6', 'E6', 'G6', 'B6', 'C7', 'E7'];
      cascade.forEach((note, idx) => {
        scheduleAudioStep(
          sessionId,
          () => {
            rig.sparkleSynth.triggerAttackRelease(note, '8n', rig.Tone.now(), 0.58 - idx * 0.04);
          },
          120 + idx * 95
        );
      });
    });
  });
}
