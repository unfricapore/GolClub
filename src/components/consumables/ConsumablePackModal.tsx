import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import type {
  Club,
  ConsumableRarity,
  PendingConsumablePack,
} from '../../types/game';
import {
  CONSUMABLE_LOCKER_LIMIT,
  CONSUMABLE_RARITY_META,
  getConsumableDisplayLabels,
  getConsumableRarityRank,
  RESULT_CONTEXT_LABELS,
} from '../../config/consumableBalance';
import { isAudioMuted, setAudioMuted } from '../AudioFx';
import {
  playPackCharge,
  playPackReveal,
  playPackTear,
  stopPackAudio,
} from '../../utils/packAudio';
import {
  ClosedConsumablePackVisual,
  CONSUMABLE_PACK_SPRITES,
  ConsumableCard,
  ConsumableCardsIcon,
} from './ConsumableVisual';

interface ConsumablePackModalProps {
  pack: PendingConsumablePack;
  club: Club;
  /** True when reopening an already-revealed pack (anti-reroll: skips animation directly to 1-of-3 choice). */
  skipOpeningAnimation?: boolean;
  busyAction?: string | null;
  onConfirmChoice: (
    choiceId: string | null,
    replaceConsumableId?: string
  ) => Promise<boolean> | boolean | void;
  onClose: () => void;
}

type ModalPhase = 'charge' | 'split' | 'choose' | 'locker_full';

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
 * Agile Post-Match 1-of-3 Consumable Pack Opening Modal:
 * - Always dark theatrical backdrop (`rgba(11, 20, 15, 0.90)` + `#0B140F` vignette) in both themes
 * - Fast post-match choreography (~1.0s total: charge -> tear with left/right sprites -> 3 cards)
 * - Extra glow, Canvas pixel particles & hybrid `packAudio.ts` SFX when Gold or Diamond appears (NO long walkout)
 * - Always skippable on click/tap & respects `prefers-reduced-motion`
 * - Built-in Locker Full (10/10) replacement step + "Descartar las 3"
 */
export const ConsumablePackModal: React.FC<ConsumablePackModalProps> = ({
  pack,
  club,
  skipOpeningAnimation = false,
  busyAction,
  onConfirmChoice,
  onClose,
}) => {
  const choices = pack.revealedChoices ?? [];
  const locker = club.consumables ?? [];
  const isLockerFull = locker.length >= CONSUMABLE_LOCKER_LIMIT;

  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const initialPhase: ModalPhase =
    skipOpeningAnimation || reducedMotion ? 'choose' : 'charge';

  const [phase, setPhase] = useState<ModalPhase>(initialPhase);
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);
  const [flashKey, setFlashKey] = useState(0);
  const [muted, setMuted] = useState(isAudioMuted());
  const [splitSpritesFailed, setSplitSpritesFailed] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<PixelParticle[]>([]);
  const timersRef = useRef<number[]>([]);

  const highestRarity: ConsumableRarity = useMemo(() => {
    let best: ConsumableRarity = 'bronze';
    for (const c of choices) {
      if (getConsumableRarityRank(c.rarity) > getConsumableRarityRank(best)) {
        best = c.rarity;
      }
    }
    return best;
  }, [choices]);

  const isPremiumDrop = highestRarity === 'gold' || highestRarity === 'diamond';
  const auraMeta = CONSUMABLE_RARITY_META[highestRarity];

  const spawnBurst = useCallback((colors: readonly string[], count: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const speed = 2.4 + Math.random() * 6.2;
      particlesRef.current.push({
        x: cx + (Math.random() - 0.5) * 32,
        y: cy + (Math.random() - 0.5) * 32,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.85,
        size: Math.random() > 0.45 ? 6 : 4,
        color: colors[i % colors.length],
        alpha: 1,
        life: 0,
        maxLife: 42 + Math.random() * 34,
      });
    }
  }, []);

  // Lock background body scroll while open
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

  // Canvas 2D square pixel-art particles loop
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

      if (
        phase === 'choose' &&
        isPremiumDrop &&
        tick % 8 === 0 &&
        particlesRef.current.length < 45
      ) {
        const cx = canvas.width / 2;
        const cy = canvas.height / 2;
        particlesRef.current.push({
          x: cx + (Math.random() - 0.5) * Math.min(540, canvas.width * 0.8),
          y: cy + 80 + Math.random() * 100,
          vx: (Math.random() - 0.5) * 0.35,
          vy: -(0.5 + Math.random() * 1.1),
          size: Math.random() > 0.5 ? 4 : 5,
          color: auraMeta.particles[Math.floor(Math.random() * auraMeta.particles.length)],
          alpha: 0.8,
          life: 0,
          maxLife: 65 + Math.random() * 45,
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
          p.vy = p.vy * 0.955 + 0.05;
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
  }, [auraMeta.particles, isPremiumDrop, phase, reducedMotion]);

  // Agile ~0.95-1.15s choreography (NO long walkout)
  useEffect(() => {
    if (choices.length === 0) return;
    if (skipOpeningAnimation || reducedMotion) {
      return () => stopPackAudio();
    }

    const schedule = (fn: () => void, delayMs: number) => {
      const id = window.setTimeout(fn, delayMs);
      timersRef.current.push(id);
    };

    const chargeMs = isPremiumDrop ? 500 : 420;
    const splitMs = isPremiumDrop ? 580 : 500;

    playPackCharge(chargeMs, highestRarity);

    schedule(() => {
      setPhase('split');
      setFlashKey((k) => k + 1);
      playPackTear(highestRarity);
      spawnBurst(auraMeta.particles, isPremiumDrop ? 28 : 16);
    }, chargeMs);

    schedule(() => {
      setPhase('choose');
      setFlashKey((k) => k + 1);
      playPackReveal(highestRarity);
      spawnBurst(auraMeta.particles, isPremiumDrop ? 32 : 14);
    }, chargeMs + splitMs);

    return () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
      stopPackAudio();
    };
  }, [
    auraMeta.particles,
    choices.length,
    highestRarity,
    isPremiumDrop,
    reducedMotion,
    skipOpeningAnimation,
    spawnBurst,
  ]);

  const handleSkipAnimation = () => {
    if (phase === 'choose' || phase === 'locker_full') return;
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
    stopPackAudio();
    setPhase('choose');
    setFlashKey((k) => k + 1);
    playPackReveal(highestRarity);
    spawnBurst(auraMeta.particles, isPremiumDrop ? 24 : 12);
  };

  const handleSafeClose = () => {
    stopPackAudio();
    onClose();
  };

  if (choices.length === 0) return null;

  const isAnimating = phase === 'charge' || phase === 'split';
  const selectedChoice = choices.find((c) => c.id === selectedChoiceId) ?? null;
  const selectedLabels = selectedChoice ? getConsumableDisplayLabels(selectedChoice) : null;
  const isSubmitting = Boolean(busyAction);

  const handlePrimaryChooseClick = async () => {
    if (!selectedChoice || isSubmitting) return;
    if (isLockerFull) {
      setReplaceTargetId(null);
      setPhase('locker_full');
      return;
    }
    stopPackAudio();
    await onConfirmChoice(selectedChoice.id);
  };

  const handleConfirmReplace = async () => {
    if (!selectedChoice || !replaceTargetId || isSubmitting) return;
    stopPackAudio();
    await onConfirmChoice(selectedChoice.id, replaceTargetId);
  };

  const handleDiscardAllThree = async () => {
    if (isSubmitting) return;
    stopPackAudio();
    await onConfirmChoice(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Apertura de Sobre de Consumibles"
      onClick={isAnimating ? handleSkipAnimation : undefined}
      style={{
        background:
          'radial-gradient(circle at center, rgba(17, 32, 24, 0.90) 0%, rgba(11, 20, 15, 0.95) 68%, rgba(7, 13, 10, 0.985) 100%)',
      }}
      className="fixed inset-0 z-[75] h-[100dvh] flex flex-col items-center justify-center p-2.5 sm:p-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] overflow-hidden select-none"
    >
      {/* Pixel-art particle canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 w-full h-full z-10"
      />

      {/* Top Controls Bar */}
      <div className="fixed top-[max(0.75rem,env(safe-area-inset-top))] inset-x-3 sm:top-4 sm:inset-x-4 z-40 flex items-center justify-between max-w-3xl mx-auto pointer-events-none">
        <div className="px-3 py-1 rounded-full bg-[#111E17]/90 border border-[#254634] text-[11px] font-mono font-semibold text-[#9AB3A3] pointer-events-auto truncate max-w-[65%]">
          Jornada {pack.matchday} · {RESULT_CONTEXT_LABELS[pack.resultContext]}
        </div>
        <div className="flex items-center gap-2 pointer-events-auto">
          {isAnimating && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSkipAnimation();
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#111E17]/90 hover:bg-[#183024] border border-[#254634] text-[11px] font-semibold text-[#EDF5F0] cursor-pointer transition-colors"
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
            className="w-8 h-8 rounded-lg bg-[#111E17]/90 hover:bg-[#183024] border border-[#254634] text-[#EDF5F0] inline-flex items-center justify-center cursor-pointer transition-colors"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          {!isAnimating && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSafeClose();
              }}
              title="Cerrar (las 3 cartas se conservan en tu buzón)"
              aria-label="Cerrar temporalmente"
              className="w-8 h-8 rounded-lg bg-[#111E17]/90 hover:bg-[#183024] border border-[#254634] text-[#9AB3A3] hover:text-[#EDF5F0] inline-flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* PHASE 1 & 2: AGILE PACK OPENING ANIMATION (~1.0s) */}
      {isAnimating && (
        <div className="relative z-20 flex flex-col items-center justify-center min-h-[320px]">
          {/* Radial glow */}
          <div
            aria-hidden="true"
            style={{
              background: `radial-gradient(circle, ${auraMeta.core}55 0%, ${auraMeta.glow}38 40%, transparent 72%)`,
            }}
            className="pointer-events-none absolute w-[320px] h-[320px] rounded-full blur-2xl"
          />

          {flashKey > 0 && !reducedMotion && (
            <div
              key={flashKey}
              aria-hidden="true"
              style={{
                background: `radial-gradient(circle, #FFFFFF 0%, ${auraMeta.core} 30%, ${auraMeta.glow}80 58%, transparent 74%)`,
              }}
              className="pack-flash-burst pointer-events-none absolute w-[300px] h-[300px] rounded-full z-30"
            />
          )}

          {phase === 'charge' && (
            <div className={`relative z-20 ${isPremiumDrop ? 'pack-charge-intense' : 'pack-charge-mild'}`}>
              <ClosedConsumablePackVisual height={230} floating={false} sheen />
            </div>
          )}

          {phase === 'split' && (
            <div
              style={{ '--pack-split-dur': `${isPremiumDrop ? 580 : 500}ms` } as React.CSSProperties}
              className="relative z-20 flex items-center justify-center h-[230px]"
            >
              {splitSpritesFailed ? (
                <div className="w-[156px] h-[230px] rounded-xl bg-gradient-to-b from-[#173624] to-[#0B1912] border-2 border-[#D4A64A]/80 flex items-center justify-center text-[#56D382]">
                  <ConsumableCardsIcon className="w-12 h-12" />
                </div>
              ) : (
                <>
                  <img
                    src={CONSUMABLE_PACK_SPRITES.left}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    onError={() => setSplitSpritesFailed(true)}
                    style={{ height: '230px', width: 'auto' }}
                    className="pack-split-left object-contain pixel-crisp pointer-events-none -mr-1.5"
                  />
                  <img
                    src={CONSUMABLE_PACK_SPRITES.right}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    onError={() => setSplitSpritesFailed(true)}
                    style={{ height: '230px', width: 'auto' }}
                    className="pack-split-right object-contain pixel-crisp pointer-events-none -ml-1.5"
                  />
                </>
              )}
            </div>
          )}

          <p className="mt-6 text-xs font-mono text-[#9AB3A3] animate-pulse">
            Haz clic o toca para saltar
          </p>
        </div>
      )}

      {/* PHASE 3: CHOICE 1 OF 3 SCREEN (strict dvh 3-zone layout so CTA is ALWAYS visible on mobile) */}
      {phase === 'choose' && (
        <div className="relative z-20 w-full max-w-[720px] h-full max-h-full flex flex-col items-center pt-10 sm:pt-10 pb-0">
          <div className="shrink-0 text-center space-y-1 sm:space-y-1.5 mb-2.5 sm:mb-6 px-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-0.5 rounded-full bg-[#17281F] border border-[#56D382]/35 text-[10px] sm:text-[11px] font-mono font-bold text-[#56D382] uppercase tracking-wider">
              <ConsumableCardsIcon className="w-3.5 h-3.5" />
              Sobre de Consumibles · Jornada {pack.matchday}
            </div>
            <h2 className="font-display text-xl sm:text-4xl font-extrabold text-[#EDF5F0] tracking-tight leading-tight">
              ¡Sobre Abierto! Elige 1 de 3
            </h2>
            <p className="text-[11px] sm:text-sm text-[#9AB3A3]">
              Elige tu carta favorita (las otras 2 se descartarán) ·{' '}
              <span
                className={`font-mono font-bold ${
                  isLockerFull ? 'text-[#FDE047]' : 'text-[#56D382]'
                }`}
              >
                Taquilla {locker.length}/{CONSUMABLE_LOCKER_LIMIT}
              </span>
            </p>
          </div>

          {/* 3-Card Choice Grid: cleanly readable at 375px mobile AND desktop with zero horizontal overflow */}
          <div className="flex-1 min-h-0 w-full overflow-y-auto overscroll-contain flex items-center justify-center py-1">
            <div className="w-full grid grid-cols-3 gap-2 sm:gap-5 px-0.5 sm:px-2">
              {choices.map((item, idx) => {
                const isSelected = selectedChoiceId === item.id;
                return (
                  <div
                    key={item.id}
                    style={{ animationDelay: reducedMotion ? '0ms' : `${idx * 75}ms` }}
                    className={`flex flex-col items-center ${reducedMotion ? '' : 'consumable-card-pop'}`}
                  >
                    <ConsumableCard
                      consumable={item}
                      selected={isSelected}
                      showAura={isSelected || item.rarity === 'gold' || item.rarity === 'diamond'}
                      showFoil
                      onClick={() => setSelectedChoiceId(item.id)}
                    />
                    {isSelected && (
                      <span className="mt-1.5 sm:mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#15803D]/30 border border-[#56D382]/60 text-[10px] font-mono font-bold text-[#56D382] uppercase">
                        <Check className="w-3 h-3" />
                        Elegida
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pinned Selected Card Detail + Action Footer */}
          <div className="shrink-0 mt-2.5 sm:mt-6 w-full max-w-xl rounded-xl bg-[#111E17]/95 border border-[#254634] p-3 sm:p-4 shadow-2xl space-y-2.5 sm:space-y-3.5">
            {selectedLabels ? (
              <div className="text-center space-y-1">
                <div className="flex items-center justify-center gap-1.5 sm:gap-2 flex-wrap">
                  <span className="font-card font-bold text-xs sm:text-base uppercase text-[#EDF5F0]">
                    {selectedLabels.name}
                  </span>
                  <span
                    style={{
                      backgroundColor: CONSUMABLE_RARITY_META[selectedLabels.rarity].badgeBg,
                      color: CONSUMABLE_RARITY_META[selectedLabels.rarity].badgeText,
                      borderColor: `${CONSUMABLE_RARITY_META[selectedLabels.rarity].accent}70`,
                    }}
                    className="px-2 py-0.5 rounded-full border text-[10px] font-mono font-bold uppercase"
                  >
                    {CONSUMABLE_RARITY_META[selectedLabels.rarity].label}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#17281F] border border-[#254634] text-[10px] font-mono font-bold text-[#56D382]">
                    {selectedLabels.effectPill}
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-[#9AB3A3] leading-snug sm:leading-relaxed line-clamp-2 sm:line-clamp-none">
                  {selectedLabels.description}
                </p>
              </div>
            ) : (
              <p className="text-center text-xs sm:text-sm text-[#9AB3A3]">
                Toca sobre una de las 3 cartas para ver su efecto y seleccionarla.
              </p>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button
                type="button"
                disabled={!selectedChoice || isSubmitting}
                onClick={() => void handlePrimaryChooseClick()}
                data-testid="consumable-confirm-choice-btn"
                className={`flex-1 py-2.5 sm:py-3 px-4 min-h-[44px] rounded-xl font-display text-sm sm:text-lg font-bold tracking-wide uppercase transition-colors shadow-lg ${
                  selectedChoice && !isSubmitting
                    ? 'bg-[#3E8E52] hover:bg-[#4DA864] text-white cursor-pointer'
                    : 'bg-[#17281F] border border-[#254634] text-[#6B8574] cursor-not-allowed'
                }`}
              >
                {isSubmitting
                  ? 'Guardando...'
                  : isLockerFull
                    ? `ELEGIR Y GESTIONAR TAQUILLA (${locker.length}/${CONSUMABLE_LOCKER_LIMIT})`
                    : 'ELEGIR CARTA · GUARDAR EN TAQUILLA'}
              </button>

              {isLockerFull && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleDiscardAllThree()}
                  data-testid="consumable-discard-all-btn"
                  className="py-2.5 sm:py-3 px-4 min-h-[40px] rounded-xl bg-[#17281F] hover:bg-[#2A1B1B] border border-[#254634] hover:border-[#F87171]/60 text-xs font-semibold text-[#9AB3A3] hover:text-[#FCA5A5] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Descartar las 3
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PHASE 4: LOCKER FULL (10/10) REPLACEMENT STEP (3-zone fixed header + scrollable 10-card grid + fixed footer) */}
      {phase === 'locker_full' && selectedChoice && (
        <div className="relative z-20 w-full max-w-4xl h-full max-h-full flex flex-col items-center pt-10 sm:pt-12 pb-0 gap-2.5 sm:gap-4">
          <div className="shrink-0 text-center space-y-0.5 sm:space-y-1 px-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-0.5 rounded-full bg-[#2B2210] border border-[#FACC15]/50 text-[10px] sm:text-[11px] font-mono font-bold text-[#FDE047] uppercase">
              Taquilla Llena ({locker.length}/{CONSUMABLE_LOCKER_LIMIT})
            </span>
            <h2 className="font-display text-xl sm:text-3xl font-extrabold text-[#EDF5F0] leading-tight">
              Elige qué consumible sustituir
            </h2>
          </div>

          {/* Chosen New Card on top (compact horizontal bar on mobile so the 10-card grid has space) */}
          <div className="shrink-0 w-full sm:w-auto flex flex-row items-center gap-3 sm:gap-4 px-3 sm:px-5 py-2 sm:py-3.5 rounded-xl bg-[#111E17]/95 border border-[#56D382]/50 shadow-xl">
            <div className="w-[62px] sm:w-[112px] shrink-0">
              <ConsumableCard consumable={selectedChoice} selected showAura showFoil />
            </div>
            <div className="text-left space-y-0.5 sm:space-y-1 min-w-0 flex-1 max-w-sm">
              <div className="text-[10px] sm:text-[11px] font-mono font-bold uppercase text-[#56D382]">
                Nueva carta elegida
              </div>
              <div className="font-card text-xs sm:text-base font-bold uppercase text-[#EDF5F0] truncate">
                {selectedLabels?.name}
              </div>
              <div className="text-[11px] sm:text-xs font-mono text-[#56D382]">{selectedLabels?.effectPill}</div>
              <p className="text-[11px] sm:text-xs text-[#9AB3A3] leading-snug line-clamp-2 sm:line-clamp-none">
                {selectedLabels?.description}
              </p>
            </div>
          </div>

          {/* Scrollable Grid of 10 Current Locker Cards */}
          <div className="flex-1 min-h-0 w-full rounded-xl bg-[#111E17]/95 border border-[#254634] p-2.5 sm:p-4 flex flex-col overflow-hidden">
            <div className="shrink-0 text-[11px] sm:text-xs font-semibold text-[#9AB3A3] mb-2 sm:mb-3">
              Tu Taquilla actual (toca la carta que quieres reemplazar):
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain app-scrollbar pr-0.5">
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-3 pb-1">
                {locker.map((existing) => {
                  const isTarget = replaceTargetId === existing.id;
                  return (
                    <div key={existing.id} className="flex flex-col items-center">
                      <ConsumableCard
                        consumable={existing}
                        replaceTarget={isTarget}
                        showFoil={false}
                        onClick={() => setReplaceTargetId(existing.id)}
                      />
                      {isTarget && (
                        <span className="mt-1 px-2 py-0.5 rounded-full bg-[#7F1D1D]/70 border border-[#F87171]/70 text-[9px] font-mono font-bold text-[#FECACA] uppercase">
                          Sustituir
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Fixed Footer Buttons */}
          <div className="shrink-0 w-full max-w-2xl flex items-center justify-between gap-1.5 sm:gap-2 pt-0.5">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => setPhase('choose')}
              className="inline-flex items-center justify-center gap-1 px-2.5 sm:px-4 py-2.5 min-h-[42px] rounded-xl bg-[#17281F] hover:bg-[#1E3529] border border-[#254634] text-xs font-semibold text-[#EDF5F0] cursor-pointer transition-colors shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span className="hidden sm:inline">Volver atrás</span>
              <span className="sm:hidden">Volver</span>
            </button>

            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 ml-auto">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleDiscardAllThree()}
                className="inline-flex items-center justify-center gap-1 px-2.5 sm:px-4 py-2.5 min-h-[42px] rounded-xl bg-[#17281F] hover:bg-[#2A1B1B] border border-[#254634] hover:border-[#F87171]/60 text-xs font-semibold text-[#9AB3A3] hover:text-[#FCA5A5] cursor-pointer transition-colors shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Descartar las 3</span>
                <span className="sm:hidden">Descartar</span>
              </button>
              <button
                type="button"
                disabled={!replaceTargetId || isSubmitting}
                onClick={() => void handleConfirmReplace()}
                data-testid="consumable-confirm-replace-btn"
                className={`inline-flex items-center justify-center gap-1 px-3 sm:px-5 py-2.5 min-h-[42px] rounded-xl font-display text-sm sm:text-base font-bold uppercase tracking-wide transition-colors whitespace-nowrap ${
                  replaceTargetId && !isSubmitting
                    ? 'bg-[#3E8E52] hover:bg-[#4DA864] text-white cursor-pointer shadow-lg'
                    : 'bg-[#17281F] border border-[#254634] text-[#6B8574] cursor-not-allowed'
                }`}
              >
                <Check className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">{isSubmitting ? 'Sustituyendo...' : 'Confirmar Sustitución'}</span>
                <span className="sm:hidden">{isSubmitting ? '...' : 'Sustituir'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
