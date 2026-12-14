import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Sparkles, Volume2, VolumeX } from 'lucide-react';
import type { Club, PackRewardItem, PackType, PendingPack } from '../../types/game';
import {
  formatExactMoney,
  getPlayerAgeStage,
  getPositionFullName,
} from '../../engine/calculations';
import { getCountryInfo } from '../../engine/nationalities';
import {
  getPackSpritePaths,
  PACK_DEFINITIONS,
  TIER_REVEAL_VISUALS,
} from '../../config/packBalance';
import { CountryFlag } from '../CountryFlag';
import { getStatBadgeClass } from '../PlayerAvatar';
import { isAudioMuted, setAudioMuted } from '../AudioFx';
import {
  playDiamondUpgradeSpark,
  playPackCharge,
  playPackReveal,
  playPackTear,
  playWalkoutBeat,
  stopPackAudio,
} from '../../utils/packAudio';
import { ClosedPackVisual, RevealedPlayerCard } from './PackVisual';

interface PackOpeningModalProps {
  pack: PendingPack;
  rewards: PackRewardItem[];
  club: Club;
  onComplete: () => void;
}

type OpeningPhase =
  | 'charge'
  | 'split'
  | 'gold_pause'
  | 'walkout_country'
  | 'walkout_position'
  | 'walkout_age'
  | 'walkout_ovr'
  | 'revealed';

interface PixelParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  ambient?: boolean;
}

/**
 * Theatrical 60 FPS Pack Opening Modal (always dark backdrop for Light & Dark themes):
 * - Bronze / Silver (~2.2s): 850ms charge -> 900ms split -> elastic card slam
 * - Gold / Franchise (~3.4s): 1350ms 2-stage charge -> 1000ms split -> 600ms golden pause -> card slam
 * - Diamond Grand Walkout (~10.6s):
 *     0..950ms warm gold fake-out -> 950..2000ms cyan electric upgrade -> 2000..3200ms split ->
 *     4 legible cinematic steps (Country 1.75s -> Position 1.70s -> Age 1.60s -> OVR 1.70s) ->
 *     Grand Diamond Reveal!
 * - Powered by lazy-loaded Tone.js cinematic audio (`src/utils/packAudio.ts`) with full cleanup on
 *   skip, mute, or close.
 * - Zero Firestore writes on close (reward is already committed atomically before opening the modal).
 */
export const PackOpeningModal: React.FC<PackOpeningModalProps> = ({
  pack,
  rewards,
  club,
  onComplete,
}) => {
  const firstReward = rewards[0];
  const player = firstReward?.kind === 'player' ? firstReward.player : undefined;
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const [phase, setPhase] = useState<OpeningPhase>(reducedMotion ? 'revealed' : 'charge');
  const [revealStatsVisible, setRevealStatsVisible] = useState(reducedMotion);
  const [goldIntense, setGoldIntense] = useState(false);
  const [diamondSparked, setDiamondSparked] = useState(false);
  const [flashKey, setFlashKey] = useState(0);
  const [muted, setMuted] = useState(isAudioMuted());

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<PixelParticle[]>([]);
  const timersRef = useRef<number[]>([]);

  const tier = player?.tier ?? 'bronze';
  const visuals = TIER_REVEAL_VISUALS[tier];
  const packSprites = getPackSpritePaths(pack.type as PackType);
  const packDef = PACK_DEFINITIONS[pack.type as PackType];
  const country = player ? getCountryInfo(player.nationality) : null;
  const ageStage = player ? getPlayerAgeStage(player.age) : null;

  const spawnBurst = useCallback((colors: readonly string[], count: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const speed = 2.6 + Math.random() * 6.8;
      particlesRef.current.push({
        x: cx + (Math.random() - 0.5) * 26,
        y: cy + (Math.random() - 0.5) * 26,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.95,
        size: Math.random() > 0.42 ? 6 : 4,
        color: colors[i % colors.length],
        alpha: 1,
        life: 0,
        maxLife: 48 + Math.random() * 38,
      });
    }
  }, []);

  // Lock body scroll while modal is open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
    };
  }, []);

  // 60 FPS Canvas 2D square pixel-art particles loop
  useEffect(() => {
    if (reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let tick = 0;
    const loop = () => {
      tick++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Gentle rising ambient pixel sparks once revealed (or during Diamond walkout)
      const emitAmbient =
        (phase === 'revealed' && tick % 6 === 0 && particlesRef.current.length < 75) ||
        (tier === 'diamond' &&
          (phase === 'walkout_country' ||
            phase === 'walkout_position' ||
            phase === 'walkout_age' ||
            phase === 'walkout_ovr') &&
          tick % 8 === 0 &&
          particlesRef.current.length < 60);

      if (emitAmbient) {
        const cx = canvas.width / 2;
        const cy = canvas.height / 2;
        particlesRef.current.push({
          x: cx + (Math.random() - 0.5) * 320,
          y: cy + 95 + Math.random() * 90,
          vx: (Math.random() - 0.5) * 0.45,
          vy: -(0.6 + Math.random() * 1.25),
          size: Math.random() > 0.5 ? 4 : 6,
          color: visuals.particles[Math.floor(Math.random() * visuals.particles.length)],
          alpha: 0.9,
          life: 0,
          maxLife: 74 + Math.random() * 55,
          ambient: true,
        });
      }

      const alive: PixelParticle[] = [];
      for (const p of particlesRef.current) {
        p.life += 1;
        if (p.life >= p.maxLife) continue;
        p.x += p.vx;
        p.y += p.vy;
        if (!p.ambient) {
          p.vx *= 0.955;
          p.vy = p.vy * 0.955 + 0.06;
        }
        const progress = p.life / p.maxLife;
        const alpha = progress < 0.15 ? progress / 0.15 : 1 - (progress - 0.15) / 0.85;
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha * p.alpha));
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
        alive.push(p);
      }
      ctx.globalAlpha = 1;
      particlesRef.current = alive;
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [phase, reducedMotion, tier, visuals.particles]);

  // Exact millisecond choreography driven by revealed player rarity
  useEffect(() => {
    if (!player) return;
    if (reducedMotion) {
      playPackReveal(tier);
      return () => {
        stopPackAudio();
      };
    }

    const schedule = (fn: () => void, delayMs: number) => {
      const id = window.setTimeout(fn, delayMs);
      timersRef.current.push(id);
    };

    const chargeMs = visuals.chargeMs;
    const splitMs = visuals.splitMs;
    playPackCharge(chargeMs, tier);

    // Gold 2-stage charge escalation at ~48% of charge (950ms on 2000ms charge)
    if (tier === 'gold') {
      schedule(() => {
        setGoldIntense(true);
        spawnBurst(visuals.particles, 14);
      }, Math.round(chargeMs * 0.475));
    }

    // Diamond electric cyan-white "upgrade" surprise at ~48% of charge (1150ms on 2400ms charge)
    if (tier === 'diamond') {
      schedule(() => {
        setDiamondSparked(true);
        setFlashKey((k) => k + 1);
        playDiamondUpgradeSpark();
        spawnBurst(visuals.particles, 28);
      }, Math.round(chargeMs * 0.48));
    }

    // Phase 2: Tear-away split synced exactly with pack-tear.mp3 onset (0 ms silence)
    schedule(() => {
      setPhase('split');
      setFlashKey((k) => k + 1);
      playPackTear(tier);
      spawnBurst(visuals.particles, visuals.particleCount);
    }, chargeMs);

    const afterSplitMs = chargeMs + splitMs;

    if (tier === 'bronze' || tier === 'silver') {
      // Bronze & Silver: 0..1250ms charge -> 1250..2400ms split -> 2400ms card reveal + 420ms stats fade-in
      schedule(() => {
        setPhase('revealed');
        playPackReveal(tier);
        spawnBurst(visuals.particles, Math.round(visuals.particleCount * 0.8));
      }, afterSplitMs);
      schedule(() => {
        setRevealStatsVisible(true);
      }, afterSplitMs + 420);
    } else if (tier === 'gold') {
      // Gold / Franchise: 0..2000ms charge -> 2000..3250ms split -> 3250..3900ms golden pause (650ms) ->
      // 3900ms card slam + reveal-gold.mp3 -> +520ms stats/CTA smooth fade-in
      schedule(() => {
        setPhase('gold_pause');
      }, afterSplitMs);
      schedule(() => {
        setPhase('revealed');
        setFlashKey((k) => k + 1);
        playPackReveal('gold');
        spawnBurst(visuals.particles, visuals.particleCount + 6);
      }, afterSplitMs + 650);
      schedule(() => {
        setRevealStatsVisible(true);
      }, afterSplitMs + 650 + 520);
    } else {
      // Diamond Grand FIFA-style 4-step Walkout synced to walkout-hit.mp3 (2.69s boom+tail):
      // 3850..5700ms Country (1850ms) -> 5700..7500ms Position (1800ms) ->
      // 7500..9250ms Age (1750ms) -> 9250..11100ms OVR (1850ms) ->
      // 11100ms Grand Card Reveal + reveal-diamond.mp3 -> +560ms stats/CTA smooth fade-in
      schedule(() => {
        setPhase('walkout_country');
        playWalkoutBeat(1);
        spawnBurst(visuals.particles, 22);
      }, afterSplitMs);

      schedule(() => {
        setPhase('walkout_position');
        playWalkoutBeat(2);
        spawnBurst(visuals.particles, 24);
      }, afterSplitMs + 1850);

      schedule(() => {
        setPhase('walkout_age');
        playWalkoutBeat(3);
        spawnBurst(visuals.particles, 26);
      }, afterSplitMs + 3650);

      schedule(() => {
        setPhase('walkout_ovr');
        setFlashKey((k) => k + 1);
        playWalkoutBeat(4);
        spawnBurst(visuals.particles, 32);
      }, afterSplitMs + 5400);

      schedule(() => {
        setPhase('revealed');
        setFlashKey((k) => k + 1);
        playPackReveal('diamond');
        spawnBurst(visuals.particles, 56);
      }, afterSplitMs + 7250);

      schedule(() => {
        setRevealStatsVisible(true);
      }, afterSplitMs + 7250 + 560);
    }

    return () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
      stopPackAudio();
    };
  }, [
    player,
    reducedMotion,
    spawnBurst,
    tier,
    visuals.chargeMs,
    visuals.particleCount,
    visuals.particles,
    visuals.splitMs,
  ]);

  const handleSkipToReveal = () => {
    if (phase === 'revealed') return;
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
    stopPackAudio();
    setPhase('revealed');
    setRevealStatsVisible(true);
    setFlashKey((k) => k + 1);
    playPackReveal(tier);
    spawnBurst(visuals.particles, visuals.particleCount);
  };

  const handleCloseComplete = () => {
    stopPackAudio();
    onComplete();
  };

  if (!player) return null;

  const isCharge = phase === 'charge';
  const isSplit = phase === 'split';
  const isRevealed = phase === 'revealed';
  const isWalkout =
    phase === 'walkout_country' ||
    phase === 'walkout_position' ||
    phase === 'walkout_age' ||
    phase === 'walkout_ovr';

  // Active aura color: Diamond starts warm gold during 0..950ms then shifts to electric cyan!
  const activeGlowColor =
    isCharge && tier === 'diamond' && !diamondSparked ? '#FACC15' : visuals.glow;
  const activeCoreColor =
    isCharge && tier === 'diamond' && !diamondSparked ? '#FEF9C3' : visuals.core;

  const screenShakeClass =
    isCharge && tier === 'diamond' && diamondSparked
      ? 'pack-screen-shake-hard'
      : isCharge && ((tier === 'gold' && goldIntense) || tier === 'diamond')
        ? 'pack-screen-shake-soft'
        : '';

  const splitDurationStyle = {
    '--pack-split-dur': `${visuals.splitMs}ms`,
  } as React.CSSProperties;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Apertura de ${packDef.name}`}
      onClick={!isRevealed ? handleSkipToReveal : undefined}
      style={{
        background:
          'radial-gradient(circle at center, rgba(20, 38, 28, 0.91) 0%, rgba(11, 20, 15, 0.96) 72%, rgba(7, 13, 10, 0.985) 100%)',
      }}
      className="fixed inset-0 z-[75] h-[100dvh] flex flex-col items-center justify-center p-3 sm:p-4 pt-[max(3rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain select-none"
    >
      {/* Layer 1A: 60 FPS Pixel-Art Particle Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 w-full h-full z-10"
      />

      {/* Top Controls: Audio toggle + Skip button */}
      <div className="fixed top-[max(0.75rem,env(safe-area-inset-top))] inset-x-3 sm:top-4 sm:inset-x-4 z-40 flex items-center justify-between max-w-2xl mx-auto pointer-events-none">
        <div className="px-3 py-1 rounded-full bg-[#111E17]/85 border border-[#254634] text-[11px] font-mono font-semibold text-[#8EA89A] pointer-events-auto truncate max-w-[68%]">
          {packDef.name} · {pack.label}
        </div>
        <div className="flex items-center gap-2 pointer-events-auto">
          {!isRevealed && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSkipToReveal();
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#111E17]/85 hover:bg-[#183024] border border-[#254634] text-[11px] font-semibold text-[#EDF5F0] cursor-pointer transition-colors"
            >
              Saltar
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              const next = !muted;
              setMuted(next);
              setAudioMuted(next);
              if (next) stopPackAudio();
            }}
            aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
            className="w-8 h-8 rounded-lg bg-[#111E17]/85 hover:bg-[#183024] border border-[#254634] text-[#EDF5F0] inline-flex items-center justify-center cursor-pointer transition-colors"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Theatrical Stage */}
      <div
        className={`relative z-20 w-full max-w-md flex flex-col items-center justify-center ${screenShakeClass}`}
      >
        {/* Layer 1B: Radial Aura + Rotating Sunburst Beams */}
        <div className="relative flex items-center justify-center min-h-[260px] sm:min-h-[355px] w-full">
          {/* Pulsing radial halo */}
          <div
            aria-hidden="true"
            style={{
              background: `radial-gradient(circle, ${activeCoreColor}66 0%, ${activeGlowColor}44 36%, transparent 72%)`,
              transition: 'background 320ms ease',
            }}
            className={`pointer-events-none absolute w-[330px] h-[330px] sm:w-[410px] sm:h-[410px] rounded-full blur-2xl ${
              isCharge ? 'scale-105 opacity-90' : 'scale-110 opacity-100'
            }`}
          />

          {/* Soft rotating rays behind Gold/Diamond/Revealed */}
          {(isRevealed ||
            isWalkout ||
            phase === 'gold_pause' ||
            (isCharge && (tier === 'gold' || tier === 'diamond'))) && (
            <div
              aria-hidden="true"
              style={{
                background: `repeating-conic-gradient(from 0deg, ${activeGlowColor}2B 0deg 12deg, transparent 12deg 28deg)`,
                maskImage: 'radial-gradient(circle, black 10%, transparent 70%)',
                WebkitMaskImage: 'radial-gradient(circle, black 10%, transparent 70%)',
              }}
              className="pack-rays-spin pointer-events-none absolute w-[370px] h-[370px] sm:w-[450px] sm:h-[450px] rounded-full"
            />
          )}

          {/* Burst radial flash on spark / tear / reveal */}
          {flashKey > 0 && !reducedMotion && (
            <div
              key={flashKey}
              aria-hidden="true"
              style={{
                background: `radial-gradient(circle, #FFFFFF 0%, ${activeCoreColor} 30%, ${activeGlowColor}88 58%, transparent 74%)`,
              }}
              className="pack-flash-burst pointer-events-none absolute w-[310px] h-[310px] sm:w-[380px] sm:h-[380px] rounded-full z-30"
            />
          )}

          {/* PHASE 1: CLOSED PACK CHARGING */}
          {isCharge && (
            <div
              className={`relative z-20 ${
                (tier === 'gold' && goldIntense) || (tier === 'diamond' && diamondSparked)
                  ? 'pack-charge-intense'
                  : 'pack-charge-mild'
              }`}
            >
              {/* Glowing seam light behind & through center on Gold (stage 2) / Diamond */}
              {((tier === 'gold' && goldIntense) || tier === 'diamond') && (
                <div
                  aria-hidden="true"
                  style={{
                    background: `linear-gradient(180deg, transparent 4%, ${activeCoreColor} 45%, ${activeGlowColor} 55%, transparent 96%)`,
                    boxShadow: `0 0 28px ${activeGlowColor}`,
                  }}
                  className={`pointer-events-none absolute inset-y-2 left-1/2 -translate-x-1/2 rounded-full blur-md transition-all duration-300 ${
                    diamondSparked ? 'w-7 opacity-100' : 'w-5 opacity-90'
                  }`}
                />
              )}
              <ClosedPackVisual packType={pack.type} height={240} floating={false} sheen />
            </div>
          )}

          {/* PHASE 2: TORN LEFT + RIGHT HALVES SPLITTING APART */}
          {isSplit && (
            <div
              style={splitDurationStyle}
              className="relative z-20 flex items-center justify-center h-[240px]"
            >
              <img
                src={packSprites.left}
                alt=""
                aria-hidden="true"
                draggable={false}
                style={{ height: '240px', width: 'auto', imageRendering: 'auto' }}
                className="pack-split-left object-contain pointer-events-none -mr-1.5"
              />
              <img
                src={packSprites.right}
                alt=""
                aria-hidden="true"
                draggable={false}
                style={{ height: '240px', width: 'auto', imageRendering: 'auto' }}
                className="pack-split-right object-contain pointer-events-none -ml-1.5"
              />
            </div>
          )}

          {/* PHASE 3A: GOLD DRAMATIC PAUSE (600ms rotating golden rays) */}
          {phase === 'gold_pause' && (
            <div className="relative z-20 flex flex-col items-center justify-center gap-2 pack-walkout-pop">
              <Sparkles className="w-14 h-14 text-[#FDE047] drop-shadow-[0_0_24px_rgba(250,204,21,0.9)]" />
              <span className="font-display text-4xl font-extrabold tracking-[0.22em] text-[#FEF9C3] uppercase pixel-text-outline">
                {player.isFranchisePlayer ? '★ INSIGNIA ★' : 'ORO'}
              </span>
            </div>
          )}

          {/* PHASE 3B: DIAMOND GRAND 4-STEP FIFA-STYLE WALKOUT */}
          {phase === 'walkout_country' && country && (
            <div
              key="wo-country"
              style={{ '--walkout-step-dur': '1850ms' } as React.CSSProperties}
              className="relative z-20 flex flex-col items-center justify-center text-center pack-walkout-step"
            >
              <span className="font-mono text-xs font-bold tracking-[0.28em] uppercase text-[#7DD3FC]">
                ★ WALKOUT DIAMANTE ★
              </span>
              <div
                style={{
                  border: '3px solid #14201A',
                  boxShadow: '0 0 36px rgba(56, 189, 248, 0.58), 0 6px 18px rgba(0, 0, 0, 0.65)',
                }}
                className="mt-5 inline-flex rounded-[4px] overflow-hidden bg-[#14201A]"
              >
                <CountryFlag
                  code={player.nationality}
                  size={84}
                  showTooltip={false}
                  className="!rounded-none !ring-0"
                />
              </div>
              <div className="mt-5 font-display text-5xl sm:text-6xl font-extrabold uppercase tracking-wider text-white pixel-text-outline drop-shadow-[0_4px_24px_rgba(56,189,248,0.8)]">
                {country.name}
              </div>
            </div>
          )}

          {phase === 'walkout_position' && (
            <div
              key="wo-pos"
              style={{ '--walkout-step-dur': '1800ms' } as React.CSSProperties}
              className="relative z-20 flex flex-col items-center justify-center text-center pack-walkout-step"
            >
              <span className="font-mono text-xs font-bold tracking-[0.28em] uppercase text-[#7DD3FC]">
                DEMARCACIÓN
              </span>
              <div className="mt-2 font-display text-8xl sm:text-9xl font-extrabold tracking-wide text-white leading-none pixel-text-outline drop-shadow-[0_6px_30px_rgba(56,189,248,0.85)]">
                {player.position}
              </div>
              <div className="mt-3 font-display text-2xl sm:text-3xl font-bold uppercase tracking-wider text-[#BAE6FD] pixel-text-outline-sm">
                {getPositionFullName(player.position)}
              </div>
            </div>
          )}

          {phase === 'walkout_age' && ageStage && (
            <div
              key="wo-age"
              style={{ '--walkout-step-dur': '1750ms' } as React.CSSProperties}
              className="relative z-20 flex flex-col items-center justify-center text-center pack-walkout-step"
            >
              <span className="font-mono text-xs font-bold tracking-[0.28em] uppercase text-[#7DD3FC]">
                EDAD
              </span>
              <div className="mt-2 font-display text-7xl sm:text-8xl font-extrabold tracking-wide text-white leading-none pixel-text-outline drop-shadow-[0_6px_30px_rgba(56,189,248,0.85)]">
                {player.age} AÑOS
              </div>
              <div className="mt-3 px-4 py-1 rounded-full bg-[#0284C7]/40 border border-[#7DD3FC]/70 font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#E0F2FE] shadow-[0_0_20px_rgba(56,189,248,0.4)]">
                {ageStage.label}
              </div>
            </div>
          )}

          {phase === 'walkout_ovr' && (
            <div
              key="wo-ovr"
              style={{ '--walkout-step-dur': '1850ms' } as React.CSSProperties}
              className="relative z-20 flex flex-col items-center justify-center text-center pack-walkout-step"
            >
              <div className="inline-flex items-center gap-1.5 font-mono text-xs font-bold tracking-[0.28em] uppercase text-[#BAE6FD]">
                <Sparkles className="w-4 h-4 text-[#7DD3FC]" />
                JUGADOR DIAMANTE
                <Sparkles className="w-4 h-4 text-[#7DD3FC]" />
              </div>
              <div className="mt-2 pack-ovr-pulse flex items-baseline justify-center gap-2.5 leading-none">
                <span className="font-display text-8xl sm:text-9xl font-extrabold tabular-nums text-[#E0F7FF] pixel-text-outline">
                  {player.ovr}
                </span>
                <span className="font-display text-4xl sm:text-5xl font-extrabold tracking-wider text-[#7DD3FC] pixel-text-outline">
                  OVR
                </span>
              </div>
            </div>
          )}

          {/* PHASE 3C: FINAL REVEALED 4-LAYER CARD (compact width on mobile so stats + CTA fit within 680px iOS Safari) */}
          {isRevealed && (
            <div className={`relative z-20 ${reducedMotion ? '' : 'pack-card-slam'}`}>
              <span className="sm:hidden block">
                <RevealedPlayerCard player={player} club={club} width={186} interactiveTilt />
              </span>
              <span className="hidden sm:block">
                <RevealedPlayerCard player={player} club={club} width={236} interactiveTilt />
              </span>
            </div>
          )}
        </div>

        {/* Bottom Stats Bar + Single CTA ("Incorporar a la plantilla") — fades in smoothly right after impact */}
        {isRevealed ? (
          <div
            className={`mt-2 sm:mt-3 w-full rounded-xl bg-[#111E17]/95 border border-[#254634] p-3 sm:p-4 shadow-2xl space-y-2.5 sm:space-y-3.5 transition-all duration-500 ease-out ${
              revealStatsVisible
                ? 'opacity-100 translate-y-0'
                : 'opacity-0 translate-y-3 pointer-events-none'
            }`}
          >
            {player.isFranchisePlayer && (
              <div className="text-center">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#2B2210] border border-[#7A5B1A] text-[#F5C451] text-[11px] font-bold tracking-wider uppercase">
                  ★ Jugador Insignia · Intransferible
                </span>
              </div>
            )}

            {/* 5 Core Stats */}
            <div className="grid grid-cols-5 gap-1.5 text-center">
              {(
                [
                  ['ATQ', player.stats.atk],
                  ['DEF', player.stats.def],
                  ['POR', player.stats.gk],
                  ['PAS', player.stats.pas],
                  ['REG', player.stats.dri],
                ] as const
              ).map(([label, val]) => (
                <div
                  key={label}
                  className="py-1.5 px-1 rounded-lg bg-[#17281F] border border-[#1F382B]"
                >
                  <div className="text-[10px] font-mono text-[#8EA89A]">{label}</div>
                  <div
                    className={`mt-0.5 inline-block px-1.5 py-0.5 rounded font-mono text-xs font-bold tabular-nums ${getStatBadgeClass(
                      val
                    )}`}
                  >
                    {val}
                  </div>
                </div>
              ))}
            </div>

            {/* Age, Value & Annual Salary */}
            <div className="grid grid-cols-3 gap-2 text-center text-xs font-mono tabular-nums pt-1 border-t border-[#1F382B]">
              <div>
                <div className="text-[10px] font-sans text-[#8EA89A]">Edad</div>
                <div className="font-bold text-[#EDF5F0] mt-0.5">{player.age} años</div>
              </div>
              <div>
                <div className="text-[10px] font-sans text-[#8EA89A]">Valor</div>
                <div className="font-bold text-[#56D382] mt-0.5">
                  {formatExactMoney(player.marketValue)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-sans text-[#8EA89A]">Salario/temp.</div>
                <div className="font-bold text-[#EDF5F0] mt-0.5">
                  {formatExactMoney(player.seasonSalary)}
                </div>
              </div>
            </div>

            {/* Single Primary CTA (0 extra Firestore writes) */}
            <button
              type="button"
              onClick={handleCloseComplete}
              data-testid="pack-confirm-btn"
              className="w-full py-2.5 sm:py-3 px-4 min-h-[44px] rounded-xl bg-[#3E8E52] hover:bg-[#4DA864] text-white font-display text-lg sm:text-xl font-bold tracking-wide uppercase cursor-pointer transition-colors shadow-lg"
            >
              Incorporar a la plantilla
            </button>
          </div>
        ) : (
          <p className="mt-4 text-xs font-mono text-[#8EA89A]/85 animate-pulse">
            Haz clic o toca para saltar
          </p>
        )}
      </div>
    </div>
  );
};
