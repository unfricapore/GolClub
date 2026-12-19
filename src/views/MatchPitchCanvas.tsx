import React, { useEffect, useRef, useState } from 'react';
import type { Club, Player } from '../types/game';
import type { VisualMatchEvent } from '../engine/matchVisualTimeline';
import {
  createInitialMatchSimState,
  stepMatchSimulationFixed,
  triggerPostOverlayKickoff,
  type MatchSimState,
  type SimPlayerEntity,
} from '../engine/matchPlayDirector';
import {
  buildMatchSpriteBank,
  getCachedRawMatchAssets,
  loadMatchVisualAssets,
  type GkSpriteKey,
  type MatchSpriteBank,
  type OutfieldSpriteKey,
  type RawMatchAssets,
  type RefRunSpriteKey,
} from '../utils/matchSpritePalette';
import {
  computeClampedCameraTransform,
  PLAYER_SPRITE_HEIGHT_RATIO,
  projectToPitch,
  STADIUM_BASE_H,
  STADIUM_BASE_W,
} from '../utils/matchProjection';
import type { MatchSfxKey } from '../utils/matchAudio';

export interface PitchAssetLoadCallbacks {
  getCached: () => RawMatchAssets | null;
  loadAsync: () => Promise<RawMatchAssets>;
  onBankBuilt: (raw: RawMatchAssets) => void;
  onSettled: () => void;
  safetyTimeoutMs?: number;
}

/**
 * Shared synchronous/asynchronous asset loader for `MatchPitchCanvas`.
 * Guarantees `onSettled()` runs once per match session across sync cache hits,
 * cold async loads, network errors, and stalled requests (safety fallback).
 */
export function startPitchAssetLoad(cb: PitchAssetLoadCallbacks): () => void {
  let cancelled = false;
  let settled = false;

  const settleOnce = () => {
    if (cancelled || settled) return;
    settled = true;
    cb.onSettled();
  };

  const cachedRaw = cb.getCached();
  if (cachedRaw) {
    cb.onBankBuilt(cachedRaw);
    settleOnce();
    return () => {
      cancelled = true;
    };
  }

  const safetyTimer = setTimeout(() => {
    settleOnce();
  }, cb.safetyTimeoutMs ?? 1400);

  void cb
    .loadAsync()
    .then((raw) => {
      if (cancelled) return;
      clearTimeout(safetyTimer);
      cb.onBankBuilt(raw);
      settleOnce();
    })
    .catch((err) => {
      console.warn('Match 2.5D sprites failed to load:', err);
      if (!cancelled) {
        clearTimeout(safetyTimer);
        settleOnce();
      }
    });

  return () => {
    cancelled = true;
    clearTimeout(safetyTimer);
  };
}

export interface PitchSlotVisual {
  active: boolean;
  isSub?: boolean;
}

export interface MatchPitchCanvasProps {
  /** Unique immutable key per match viewing session (`${match.id}_${mode}`) */
  matchKey: string;
  homeClub: Club;
  awayClub: Club;
  homePlayers?: Player[];
  awayPlayers?: Player[];
  homeLineupIds?: (string | null)[];
  awayLineupIds?: (string | null)[];
  /** Full deterministic enriched visual timeline (passed once per match) */
  timeline: VisualMatchEvent[];
  /** Total broadcast duration in real seconds (120 Arcade / 360 Classic) */
  matchDurationSec: number;
  /** Initial elapsed match seconds when joining a live Classic match mid-game */
  initialMatchSec: number;
  /** Live target simulation second driven by synchronized match clock */
  targetMatchSec: number;
  homeRedCards: number;
  awayRedCards: number;
  homeSlotStates?: PitchSlotVisual[];
  awaySlotStates?: PitchSlotVisual[];
  homeLiveSlotIds?: (string | null)[];
  awayLiveSlotIds?: (string | null)[];
  isArcade?: boolean;
  isPaused: boolean;
  /** Triggered after Goal or Halftime overlay closes -> clean 220ms TV cut kickoff */
  postOverlayKickoff?: { seq: number; team: 'home' | 'away' } | null;
  onImpactAudio?: (sound: MatchSfxKey) => void;
  onEventsRevealed?: (eventIds: string[]) => void;
  onGoalOverlay?: (event: VisualMatchEvent) => void;
  onHalftimeOverlay?: (event: VisualMatchEvent) => void;
  onFulltimeReached?: () => void;
  onHoldClockChange?: (hold: boolean) => void;
  /** Fired once per `matchKey` as soon as images & recolored sprite bank are ready to paint frame 0 */
  onReady?: () => void;
}

const RUN_CYCLE: readonly OutfieldSpriteKey[] = ['run_mid', 'run_a', 'idle', 'run_b'];
const REF_RUN_CYCLE: readonly RefRunSpriteKey[] = ['run_mid', 'run_a', 'idle', 'run_b'];

const GOAL_MOUTH_TOP_Y = 39;
const GOAL_MOUTH_BOTTOM_Y = 61;
const GOAL_HEIGHT_Z = 14.5;
const GOAL_DEPTH_X = 4.6;

function drawProjectedPolyline(
  ctx: CanvasRenderingContext2D,
  pts: [number, number][],
  canvasW: number,
  canvasH: number,
  closePath = false
): void {
  if (pts.length === 0) return;
  ctx.beginPath();
  pts.forEach(([x, y], idx) => {
    const p = projectToPitch(x, y, 0, canvasW, canvasH);
    if (idx === 0) ctx.moveTo(p.sx, p.sy);
    else ctx.lineTo(p.sx, p.sy);
  });
  if (closePath) ctx.closePath();
  ctx.stroke();
}

function drawProjectedArc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startRad: number,
  endRad: number,
  segments: number,
  canvasW: number,
  canvasH: number
): void {
  ctx.beginPath();
  for (let i = 0; i <= segments; i++) {
    const a = startRad + ((endRad - startRad) * i) / segments;
    const x = cx + Math.cos(a) * rx;
    const y = cy + Math.sin(a) * ry;
    const p = projectToPitch(x, y, 0, canvasW, canvasH);
    if (i === 0) ctx.moveTo(p.sx, p.sy);
    else ctx.lineTo(p.sx, p.sy);
  }
  ctx.stroke();
}

/**
 * Renders mathematically projected white chalk lines onto `stadium-25d.webp`
 * using `projectToPitch` so perspective matches the stadium trapezoid 1:1.
 */
function drawProjectedPitchLines(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.80)';
  ctx.lineWidth = Math.max(1.5, w * 0.0022);
  ctx.lineJoin = 'round';

  // Outer pitch perimeter
  drawProjectedPolyline(
    ctx,
    [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ],
    w,
    h,
    true
  );

  // Halfway line
  drawProjectedPolyline(
    ctx,
    [
      [50, 0],
      [50, 100],
    ],
    w,
    h
  );

  // Center circle ellipse (logical radius 9.2 in X, 14.2 in Y to look circular in pitch proportions)
  drawProjectedArc(ctx, 50, 50, 9.2, 14.2, 0, Math.PI * 2, 36, w, h);

  // Center spot
  const cSpot = projectToPitch(50, 50, 0, w, h);
  ctx.beginPath();
  ctx.ellipse(cSpot.sx, cSpot.sy, w * 0.0042, h * 0.0042, 0, 0, Math.PI * 2);
  ctx.fill();

  // Left penalty box (16.5% length, 58% width) & 6-yard box
  drawProjectedPolyline(
    ctx,
    [
      [0, 21],
      [16.5, 21],
      [16.5, 79],
      [0, 79],
    ],
    w,
    h
  );
  drawProjectedPolyline(
    ctx,
    [
      [0, 35],
      [6, 35],
      [6, 65],
      [0, 65],
    ],
    w,
    h
  );
  const lPen = projectToPitch(11.5, 50, 0, w, h);
  ctx.beginPath();
  ctx.ellipse(lPen.sx, lPen.sy, w * 0.0034, h * 0.0034, 0, 0, Math.PI * 2);
  ctx.fill();
  drawProjectedArc(ctx, 11.5, 50, 8.2, 12.6, -0.92, 0.92, 18, w, h);

  // Right penalty box & 6-yard box
  drawProjectedPolyline(
    ctx,
    [
      [100, 21],
      [83.5, 21],
      [83.5, 79],
      [100, 79],
    ],
    w,
    h
  );
  drawProjectedPolyline(
    ctx,
    [
      [100, 35],
      [94, 35],
      [94, 65],
      [100, 65],
    ],
    w,
    h
  );
  const rPen = projectToPitch(88.5, 50, 0, w, h);
  ctx.beginPath();
  ctx.ellipse(rPen.sx, rPen.sy, w * 0.0034, h * 0.0034, 0, 0, Math.PI * 2);
  ctx.fill();
  drawProjectedArc(ctx, 88.5, 50, 8.2, 12.6, Math.PI - 0.92, Math.PI + 0.92, 18, w, h);

  // 4 Corner arcs
  drawProjectedArc(ctx, 0, 0, 2.2, 3.2, 0, Math.PI / 2, 8, w, h);
  drawProjectedArc(ctx, 100, 0, 2.2, 3.2, Math.PI / 2, Math.PI, 8, w, h);
  drawProjectedArc(ctx, 100, 100, 2.2, 3.2, Math.PI, Math.PI * 1.5, 8, w, h);
  drawProjectedArc(ctx, 0, 100, 2.2, 3.2, Math.PI * 1.5, Math.PI * 2, 8, w, h);

  ctx.restore();
}

/**
 * Draws a crisp 32-bit pixel-art 2.5D goal strictly projected through `projectToPitch(x, y, z)`
 * so BOTH posts stand 100% vertically on the white goal line and the net extends straight back
 * onto the grass (matching `mockup_referencia_visual.jpeg` and the metallic palette of
 * `lamina_porteria.jpeg`), with dynamic physical net bulging on goal impact!
 * - `pass = 'back'`: back net, roof net, far side net, rear support bars & far vertical post.
 * - `pass = 'front'`: semi-transparent near side net, near vertical post & front crossbar.
 */
function drawGoal25D(
  ctx: CanvasRenderingContext2D,
  side: 'left' | 'right',
  canvasW: number,
  canvasH: number,
  pass: 'back' | 'front',
  bulge: { intensity: number; impactY: number } | null,
  timeSec: number
): void {
  const goalX = side === 'left' ? 0 : 100;
  const backDir = side === 'left' ? -1 : 1;
  const yTop = GOAL_MOUTH_TOP_Y;
  const yBot = GOAL_MOUTH_BOTTOM_Y;
  const hFront = GOAL_HEIGHT_Z;
  const hBack = GOAL_HEIGHT_Z * 0.88;

  // Dynamic net displacement for any (y, z) on the rear net when a goal hits!
  const netPoint = (depthFrac: number, y: number, z: number) => {
    let extraDepth = 0;
    if (bulge && bulge.intensity > 0.02 && depthFrac > 0.2) {
      const dy = (y - bulge.impactY) / 7.5;
      const dz = (z - 5.5) / 6.5;
      const gauss = Math.exp(-(dy * dy + dz * dz));
      const ripple = 0.86 + 0.14 * Math.sin(timeSec * 28 - Math.abs(y - bulge.impactY) * 0.7);
      extraDepth = bulge.intensity * 2.9 * gauss * ripple * depthFrac;
    }
    const x = goalX + backDir * (GOAL_DEPTH_X * depthFrac + extraDepth);
    return projectToPitch(x, y, z, canvasW, canvasH);
  };

  // Crisp 3-tone metallic pixel-art bar (dark #14201A outline + cool shadow + bright white core)
  const drawPostBar = (
    a: { sx: number; sy: number },
    b: { sx: number; sy: number },
    thickness: number
  ) => {
    ctx.lineCap = 'round';
    // 1. Dark pixel-art outline
    ctx.strokeStyle = '#14201A';
    ctx.lineWidth = thickness + 2.4;
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
    ctx.stroke();
    // 2. Metallic cool blue-grey body
    ctx.strokeStyle = '#C7D8E2';
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
    ctx.stroke();
    // 3. Crisp bright white highlight stripe
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.2, thickness * 0.46);
    ctx.beginPath();
    ctx.moveTo(a.sx - 0.5, a.sy - 0.5);
    ctx.lineTo(b.sx - 0.5, b.sy - 0.5);
    ctx.stroke();
  };

  const fTopBot = netPoint(0, yTop, 0);
  const fTopTop = netPoint(0, yTop, hFront);
  const fBotBot = netPoint(0, yBot, 0);
  const fBotTop = netPoint(0, yBot, hFront);
  const bTopBot = netPoint(1, yTop, 0);
  const bTopTop = netPoint(1, yTop, hBack);
  const bBotBot = netPoint(1, yBot, 0);
  const bBotTop = netPoint(1, yBot, hBack);

  ctx.save();
  ctx.lineJoin = 'round';

  if (pass === 'back') {
    // 1. Subtle translucent net interior tint (keeps grass 100% visible through mesh)
    ctx.fillStyle = 'rgba(230, 242, 248, 0.08)';
    ctx.beginPath();
    ctx.moveTo(bTopBot.sx, bTopBot.sy);
    ctx.lineTo(bTopTop.sx, bTopTop.sy);
    ctx.lineTo(bBotTop.sx, bBotTop.sy);
    ctx.lineTo(bBotBot.sx, bBotBot.sy);
    ctx.closePath();
    ctx.fill();

    // 2. Back vertical net mesh (follows bulge dynamically!)
    ctx.strokeStyle = 'rgba(232, 242, 247, 0.52)';
    ctx.lineWidth = 1.05;
    const colsY = 10;
    const rowsZ = 6;
    for (let i = 0; i <= colsY; i++) {
      const y = yTop + ((yBot - yTop) * i) / colsY;
      ctx.beginPath();
      for (let j = 0; j <= rowsZ; j++) {
        const z = (hBack * j) / rowsZ;
        const p = netPoint(1, y, z);
        if (j === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.stroke();
    }
    for (let j = 0; j <= rowsZ; j++) {
      const z = (hBack * j) / rowsZ;
      ctx.beginPath();
      for (let i = 0; i <= colsY; i++) {
        const y = yTop + ((yBot - yTop) * i) / colsY;
        const p = netPoint(1, y, z);
        if (i === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.stroke();
    }

    // 3. Top roof net mesh
    ctx.strokeStyle = 'rgba(235, 245, 250, 0.48)';
    const depthCols = 4;
    for (let d = 1; d < depthCols; d++) {
      const df = d / depthCols;
      const zRoof = hFront + (hBack - hFront) * df;
      ctx.beginPath();
      for (let i = 0; i <= colsY; i++) {
        const y = yTop + ((yBot - yTop) * i) / colsY;
        const p = netPoint(df, y, zRoof);
        if (i === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.stroke();
    }
    for (let i = 0; i <= colsY; i++) {
      const y = yTop + ((yBot - yTop) * i) / colsY;
      const pFront = netPoint(0, y, hFront);
      const pBack = netPoint(1, y, hBack);
      ctx.beginPath();
      ctx.moveTo(pFront.sx, pFront.sy);
      ctx.lineTo(pBack.sx, pBack.sy);
      ctx.stroke();
    }

    // 4. Far side net (y = yTop)
    ctx.strokeStyle = 'rgba(225, 238, 245, 0.5)';
    for (let d = 1; d <= depthCols; d++) {
      const df = d / depthCols;
      const zRoof = hFront + (hBack - hFront) * df;
      const pb = netPoint(df, yTop, 0);
      const pt = netPoint(df, yTop, zRoof);
      ctx.beginPath();
      ctx.moveTo(pb.sx, pb.sy);
      ctx.lineTo(pt.sx, pt.sy);
      ctx.stroke();
    }
    for (let j = 1; j < rowsZ; j++) {
      const zf = (hFront * j) / rowsZ;
      const zb = (hBack * j) / rowsZ;
      const pf = netPoint(0, yTop, zf);
      const pb = netPoint(1, yTop, zb);
      ctx.beginPath();
      ctx.moveTo(pf.sx, pf.sy);
      ctx.lineTo(pb.sx, pb.sy);
      ctx.stroke();
    }

    // 5. Ground & rear frame bars + far vertical post
    drawPostBar(bTopBot, bBotBot, 2.2);
    drawPostBar(fTopBot, bTopBot, 2.2);
    drawPostBar(fTopTop, bTopTop, 2.2);
    drawPostBar(bTopBot, bTopTop, 2.0);
    drawPostBar(bBotBot, bBotTop, 2.0);
    drawPostBar(bTopTop, bBotTop, 2.0);
    drawPostBar(fTopBot, fTopTop, 4.0);
  } else {
    // FRONT PASS: near side net (y = yBot), near support bars, near vertical post & crossbar
    const depthCols = 4;
    const rowsZ = 6;
    ctx.strokeStyle = 'rgba(235, 245, 250, 0.45)';
    ctx.lineWidth = 1.05;
    for (let d = 1; d < depthCols; d++) {
      const df = d / depthCols;
      const zRoof = hFront + (hBack - hFront) * df;
      const pb = netPoint(df, yBot, 0);
      const pt = netPoint(df, yBot, zRoof);
      ctx.beginPath();
      ctx.moveTo(pb.sx, pb.sy);
      ctx.lineTo(pt.sx, pt.sy);
      ctx.stroke();
    }
    for (let j = 1; j < rowsZ; j++) {
      const zf = (hFront * j) / rowsZ;
      const zb = (hBack * j) / rowsZ;
      const pf = netPoint(0, yBot, zf);
      const pb = netPoint(1, yBot, zb);
      ctx.beginPath();
      ctx.moveTo(pf.sx, pf.sy);
      ctx.lineTo(pb.sx, pb.sy);
      ctx.stroke();
    }

    drawPostBar(fBotBot, bBotBot, 2.4);
    drawPostBar(fBotTop, bBotTop, 2.4);
    drawPostBar(fBotBot, fBotTop, 4.4);
    drawPostBar(fTopTop, fBotTop, 4.2);
  }

  ctx.restore();
}

function drawFloatingSurnamePill(
  ctx: CanvasRenderingContext2D,
  label: string,
  cx: number,
  topY: number,
  accentHex: string,
  isCarrier: boolean
): void {
  if (!label) return;
  ctx.save();
  ctx.font = `700 ${isCarrier ? 10 : 9}px "JetBrains Mono", ui-monospace, monospace`;
  const textW = ctx.measureText(label).width;
  const padX = 5;
  const pillW = Math.ceil(textW + padX * 2);
  const pillH = isCarrier ? 15 : 14;
  const x = Math.round(cx - pillW / 2);
  const y = Math.round(topY - pillH - 3);

  ctx.fillStyle = isCarrier ? 'rgba(11, 20, 15, 0.88)' : 'rgba(11, 20, 15, 0.74)';
  ctx.strokeStyle = isCarrier ? accentHex : 'rgba(148, 197, 165, 0.45)';
  ctx.lineWidth = isCarrier ? 1.25 : 1;

  ctx.beginPath();
  ctx.roundRect(x, y, pillW, pillH, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, y + pillH / 2 + 0.5);
  ctx.restore();
}

function drawCrowdFlashes(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  intensity: number,
  timeSec: number
): void {
  if (intensity <= 0.02) return;
  ctx.save();
  const flashCount = 14;
  for (let i = 0; i < flashCount; i++) {
    const phase = (timeSec * 6.5 + i * 1.73) % 1;
    const alpha = Math.max(0, 1 - phase * 2.4) * intensity * 0.9;
    if (alpha <= 0.02) continue;
    // Upper stand (0.14..0.24 Y) + side stands
    const sidePick = i % 5;
    let fx = 0;
    let fy = 0;
    if (sidePick === 0) {
      fx = (0.02 + ((i * 0.07) % 0.08)) * w;
      fy = (0.12 + ((i * 0.13) % 0.28)) * h;
    } else if (sidePick === 1) {
      fx = (0.90 + ((i * 0.06) % 0.08)) * w;
      fy = (0.12 + ((i * 0.17) % 0.28)) * h;
    } else {
      fx = (0.14 + ((i * 0.19) % 0.72)) * w;
      fy = (0.15 + ((i * 0.04) % 0.07)) * h;
    }
    const r = 2.5 + (1 - phase) * 5;
    const grad = ctx.createRadialGradient(fx, fy, 0.5, fx, fy, r);
    grad.addColorStop(0, `rgba(255, 255, 240, ${alpha})`);
    grad.addColorStop(0.45, `rgba(254, 240, 138, ${alpha * 0.55})`);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(fx, fy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export const MatchPitchCanvas: React.FC<MatchPitchCanvasProps> = ({
  matchKey,
  homeClub,
  awayClub,
  homePlayers = [],
  awayPlayers = [],
  homeLineupIds,
  awayLineupIds,
  timeline,
  matchDurationSec,
  initialMatchSec,
  targetMatchSec,
  homeRedCards,
  awayRedCards,
  homeSlotStates,
  awaySlotStates,
  homeLiveSlotIds,
  awayLiveSlotIds,
  isArcade = false,
  isPaused,
  postOverlayKickoff = null,
  onImpactAudio,
  onEventsRevealed,
  onGoalOverlay,
  onHalftimeOverlay,
  onFulltimeReached,
  onHoldClockChange,
  onReady,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spriteBankRef = useRef<MatchSpriteBank | null>(null);
  const simRef = useRef<MatchSimState | null>(null);
  const lastKickoffSeqRef = useRef<number>(0);
  const lastHoldClockRef = useRef<boolean>(false);
  const bankLoadSettledRef = useRef<string | null>(null);
  const lastReportedReadyKeyRef = useRef<string | null>(null);
  const [settledMatchKey, setSettledMatchKey] = useState<string | null>(null);
  const isBankReady = settledMatchKey === matchKey;

  // All reactive props live in a ref so the 60 FPS rAF loop NEVER restarts on React re-renders!
  const propsRef = useRef({
    homeClub,
    awayClub,
    homePlayers,
    awayPlayers,
    homeLineupIds,
    awayLineupIds,
    timeline,
    matchDurationSec,
    initialMatchSec,
    targetMatchSec,
    homeRedCards,
    awayRedCards,
    homeSlotStates,
    awaySlotStates,
    homeLiveSlotIds,
    awayLiveSlotIds,
    isArcade,
    isPaused,
    postOverlayKickoff,
    onImpactAudio,
    onEventsRevealed,
    onGoalOverlay,
    onHalftimeOverlay,
    onFulltimeReached,
    onHoldClockChange,
    onReady,
  });
  propsRef.current = {
    homeClub,
    awayClub,
    homePlayers,
    awayPlayers,
    homeLineupIds,
    awayLineupIds,
    timeline,
    matchDurationSec,
    initialMatchSec,
    targetMatchSec,
    homeRedCards,
    awayRedCards,
    homeSlotStates,
    awaySlotStates,
    homeLiveSlotIds,
    awayLiveSlotIds,
    isArcade,
    isPaused,
    postOverlayKickoff,
    onImpactAudio,
    onEventsRevealed,
    onGoalOverlay,
    onHalftimeOverlay,
    onFulltimeReached,
    onHoldClockChange,
    onReady,
  };

  // Load & build pre-indexed HSL sprite bank once per match (instant <10ms if preloaded!)
  useEffect(() => {
    return startPitchAssetLoad({
      getCached: getCachedRawMatchAssets,
      loadAsync: loadMatchVisualAssets,
      onBankBuilt: (raw) => {
        spriteBankRef.current = buildMatchSpriteBank(
          raw,
          homeClub,
          awayClub,
          propsRef.current.homePlayers,
          propsRef.current.awayPlayers
        );
      },
      onSettled: () => {
        bankLoadSettledRef.current = matchKey;
        setSettledMatchKey(matchKey);
      },
      safetyTimeoutMs: 1400,
    });
  }, [
    matchKey,
    homeClub.id,
    homeClub.primaryColor,
    homeClub.secondaryColor,
    awayClub.id,
    awayClub.primaryColor,
    awayClub.secondaryColor,
    homePlayers.length,
    awayPlayers.length,
  ]);

  // Emit `onReady` once per `matchKey` as soon as the sprite bank is ready (StrictMode-safe)
  useEffect(() => {
    if (!isBankReady) return;
    if (lastReportedReadyKeyRef.current !== matchKey) {
      lastReportedReadyKeyRef.current = matchKey;
      onReady?.();
    }
    return () => {
      if (lastReportedReadyKeyRef.current === matchKey) {
        lastReportedReadyKeyRef.current = null;
      }
    };
  }, [isBankReady, matchKey, onReady]);

  // Persistent 60 FPS continuous simulation & rendering loop — keyed STRICTLY on `matchKey` ONLY!
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(STADIUM_BASE_W * dpr);
    canvas.height = Math.round(STADIUM_BASE_H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Initialize `simRef` ONCE per `matchKey` (survives React StrictMode cleanly!)
    if (!simRef.current || simRef.current.matchKey !== matchKey) {
      const init = propsRef.current;
      simRef.current = createInitialMatchSimState({
        matchKey,
        homeClub: init.homeClub,
        awayClub: init.awayClub,
        homePlayers: init.homePlayers,
        awayPlayers: init.awayPlayers,
        homeLineupIds: init.homeLineupIds,
        awayLineupIds: init.awayLineupIds,
        timeline: init.timeline,
        isArcade: init.isArcade,
        matchDurationSec: init.matchDurationSec,
        initialMatchSec: init.initialMatchSec,
      });
      lastKickoffSeqRef.current = init.postOverlayKickoff?.seq ?? 0;
      lastHoldClockRef.current = false;
    }

    let lastFrameMs = performance.now();
    let rafId = 0;

    const renderFrame = (nowPerf: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (nowPerf - lastFrameMs) / 1000));
      lastFrameMs = nowPerf;
      const sim = simRef.current;
      if (!sim) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }

      const p = propsRef.current;

      // Trigger clean 220ms TV-cut kickoff after Goal / Halftime overlay closes
      if (
        p.postOverlayKickoff &&
        p.postOverlayKickoff.seq !== lastKickoffSeqRef.current
      ) {
        lastKickoffSeqRef.current = p.postOverlayKickoff.seq;
        triggerPostOverlayKickoff(sim, p.postOverlayKickoff.team);
      }

      // Active slots (11 vs 11 exact unless red cards / empty slots exist)
      const homeActiveSlots: boolean[] =
        p.homeSlotStates && p.homeSlotStates.length === 11
          ? p.homeSlotStates.map((s) => s.active)
          : sim.home.map((_, i) => i < Math.max(7, 11 - p.homeRedCards));
      const awayActiveSlots: boolean[] =
        p.awaySlotStates && p.awaySlotStates.length === 11
          ? p.awaySlotStates.map((s) => s.active)
          : sim.away.map((_, i) => i < Math.max(7, 11 - p.awayRedCards));

      // Step continuous 60 FPS fixed-timestep physics (1/60s accumulator for 100% deterministic replays)
      const effectivePaused = p.isPaused || bankLoadSettledRef.current !== matchKey;
      const stepOut = stepMatchSimulationFixed(sim, dt, {
        targetMatchSec: p.targetMatchSec,
        isPaused: effectivePaused,
        homeActiveSlots,
        awayActiveSlots,
        homeLiveSlotIds: p.homeLiveSlotIds,
        awayLiveSlotIds: p.awayLiveSlotIds,
      });

      // Emit one-shot callbacks cleanly to MatchSimulatorModal
      if (stepOut.holdMatchClock !== lastHoldClockRef.current) {
        lastHoldClockRef.current = stepOut.holdMatchClock;
        p.onHoldClockChange?.(stepOut.holdMatchClock);
      }
      if (!p.isPaused) {
        for (const sfx of stepOut.sounds) {
          p.onImpactAudio?.(sfx);
        }
        if (stepOut.revealedEventIds.length > 0) {
          p.onEventsRevealed?.(stepOut.revealedEventIds);
        }
        if (stepOut.goalOverlayEvent) {
          p.onGoalOverlay?.(stepOut.goalOverlayEvent);
        }
        if (stepOut.halftimeOverlayEvent) {
          p.onHalftimeOverlay?.(stepOut.halftimeOverlayEvent);
        }
        if (stepOut.fulltimeReached) {
          p.onFulltimeReached?.();
        }
      }

      // -----------------------------------------------------------------------
      // RENDER PIPELINE (CAMERA -> STADIUM -> LINES -> SHADOWS -> Y-SORT -> LABELS -> FX)
      // -----------------------------------------------------------------------
      const bank = spriteBankRef.current;
      const W = STADIUM_BASE_W;
      const H = STADIUM_BASE_H;
      const timeSec = sim.simTimeSec;
      const b = sim.ball;
      const hideLooseBall = b.mode === 'HELD_BY_GK';

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;

      // Apply clamped camera zoom + micro screen-shake
      const cam = computeClampedCameraTransform(sim.camZoom, sim.camFocusX, sim.camFocusY, W, H);
      const shakeX =
        sim.shakeTimer > 0
          ? Math.sin(nowPerf * 0.085) * sim.shakeAmp * (sim.shakeTimer / 0.28)
          : 0;
      const shakeY =
        sim.shakeTimer > 0
          ? Math.cos(nowPerf * 0.11) * sim.shakeAmp * 0.7 * (sim.shakeTimer / 0.28)
          : 0;

      ctx.translate(cam.translateX + shakeX, cam.translateY + shakeY);
      ctx.scale(cam.zoom, cam.zoom);

      // LAYER 1: Stadium 2.5D background + projected white chalk lines
      if (bank?.stadium) {
        ctx.drawImage(bank.stadium, 0, 0, W, H);
      } else {
        ctx.fillStyle = '#1B6E3A';
        ctx.fillRect(0, 0, W, H);
      }
      drawProjectedPitchLines(ctx, W, H);

      // LAYER 2: Ground carrier ring + elliptical shadows under every entity & ball
      const activeCarrier = b.carrier ?? b.passTarget;
      if (activeCarrier) {
        const cEnt =
          activeCarrier.team === 'home'
            ? sim.home[activeCarrier.slotIdx]
            : sim.away[activeCarrier.slotIdx];
        if (cEnt && cEnt.active) {
          const cp = projectToPitch(cEnt.x, cEnt.y, 0, W, H);
          ctx.save();
          ctx.strokeStyle = b.carrier
            ? 'rgba(86, 211, 130, 0.75)'
            : 'rgba(148, 197, 165, 0.45)';
          ctx.fillStyle = b.carrier
            ? 'rgba(86, 211, 130, 0.16)'
            : 'rgba(148, 197, 165, 0.08)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(cp.sx, cp.groundY, 16 * cp.depthScale, 6.5 * cp.depthScale, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      const drawShadow = (x: number, y: number, rx: number, ry: number, alpha = 0.36) => {
        const proj = projectToPitch(x, y, 0, W, H);
        ctx.fillStyle = `rgba(7, 18, 12, ${alpha})`;
        ctx.beginPath();
        ctx.ellipse(proj.sx, proj.groundY + 1, rx * proj.depthScale, ry * proj.depthScale, 0, 0, Math.PI * 2);
        ctx.fill();
      };

      for (const e of sim.home) {
        if (e.active) drawShadow(e.x, e.y, 12, 4.8);
      }
      for (const e of sim.away) {
        if (e.active) drawShadow(e.x, e.y, 12, 4.8);
      }
      drawShadow(sim.referee.x, sim.referee.y, 11, 4.4);

      if (!hideLooseBall) {
        const zFactor = Math.max(0.42, 1 - b.z * 0.032);
        drawShadow(b.x, b.y, 8 * zFactor, 3.4 * zFactor, 0.4 * zFactor);
      }

      // Goal back-net pass (drawn behind entities inside the 6-yard box & behind entering ball)
      const leftBulge =
        sim.goalBulge?.side === 'left'
          ? { intensity: sim.goalBulge.intensity, impactY: sim.goalBulge.impactY }
          : null;
      const rightBulge =
        sim.goalBulge?.side === 'right'
          ? { intensity: sim.goalBulge.intensity, impactY: sim.goalBulge.impactY }
          : null;

      drawGoal25D(ctx, 'left', W, H, 'back', leftBulge, timeSec);
      drawGoal25D(ctx, 'right', W, H, 'back', rightBulge, timeSec);

      // LAYER 3: Y-Sorted draw list (22 players + referee + ball)
      type DrawItem = {
        sortY: number;
        draw: () => void;
      };
      const drawList: DrawItem[] = [];
      const baseSpriteH = H * PLAYER_SPRITE_HEIGHT_RATIO;

      const pushPlayerDraw = (ent: SimPlayerEntity, isGk: boolean) => {
        const proj = projectToPitch(ent.x, ent.y, 0, W, H);
        const speed = Math.hypot(ent.vx, ent.vy);

        drawList.push({
          sortY: proj.groundY,
          draw: () => {
            if (!bank) {
              ctx.fillStyle =
                ent.team === 'home' ? p.homeClub.primaryColor : p.awayClub.primaryColor;
              ctx.beginPath();
              ctx.arc(proj.sx, proj.groundY - 12, 8 * proj.depthScale, 0, Math.PI * 2);
              ctx.fill();
              return;
            }

            let spriteCanvas: HTMLCanvasElement;
            let bobY = 0;

            if (isGk) {
              const gkKey: GkSpriteKey =
                ent.forcedPose === 'gk_dive' ||
                ent.forcedPose === 'gk_catch' ||
                ent.forcedPose === 'gk_idle'
                  ? ent.forcedPose
                  : 'gk_idle';
              spriteCanvas = bank.getGkSprite(ent.team, ent.appearanceKey, gkKey);
            } else {
              let key: OutfieldSpriteKey = 'idle';
              if (
                ent.forcedPose &&
                ent.forcedPose !== 'gk_idle' &&
                ent.forcedPose !== 'gk_dive' &&
                ent.forcedPose !== 'gk_catch'
              ) {
                key = ent.forcedPose;
              } else if (speed >= 1.8) {
                const step = Math.floor(ent.animPhase) % RUN_CYCLE.length;
                key = RUN_CYCLE[step];
                bobY = step % 2 === 1 ? -1.2 : 0;
              }
              spriteCanvas = bank.getOutfieldSprite(ent.team, ent.appearanceKey, key);
            }

            const scale = (baseSpriteH * proj.depthScale) / bank.referenceSpriteHeight;
            const dw = spriteCanvas.width * scale;
            const dh = spriteCanvas.height * scale;

            ctx.save();
            ctx.translate(Math.round(proj.sx), Math.round(proj.groundY + bobY));
            if (ent.facing === -1) ctx.scale(-1, 1);
            ctx.drawImage(spriteCanvas, -dw / 2, -dh + 2 * proj.depthScale, dw, dh);
            ctx.restore();
          },
        });
      };

      sim.home.forEach((e, i) => {
        if (e.active) pushPlayerDraw(e, i === 0);
      });
      sim.away.forEach((e, i) => {
        if (e.active) pushPlayerDraw(e, i === 0);
      });

      // Push live Referee
      {
        const ref = sim.referee;
        const rp = projectToPitch(ref.x, ref.y, 0, W, H);
        const rSpd = Math.hypot(ref.vx, ref.vy);
        drawList.push({
          sortY: rp.groundY,
          draw: () => {
            if (!bank) return;
            let sprite: HTMLCanvasElement | HTMLImageElement;
            let bobY = 0;
            if (ref.mode === 'yellow_card') {
              sprite = bank.refYellowCard;
            } else if (ref.mode === 'red_card') {
              sprite = bank.refRedCard;
            } else if (rSpd >= 1.8) {
              const step = Math.floor(ref.animPhase) % REF_RUN_CYCLE.length;
              sprite = bank.refRun[REF_RUN_CYCLE[step]];
              bobY = step % 2 === 1 ? -1 : 0;
            } else {
              sprite = bank.refRun.idle;
            }
            const sw = 'naturalWidth' in sprite ? sprite.naturalWidth : sprite.width;
            const sh = 'naturalHeight' in sprite ? sprite.naturalHeight : sprite.height;
            const scale = (baseSpriteH * 0.96 * rp.depthScale) / bank.referenceSpriteHeight;
            const dw = sw * scale;
            const dh = sh * scale;
            ctx.save();
            ctx.translate(Math.round(rp.sx), Math.round(rp.groundY + bobY));
            if (ref.facing === -1) ctx.scale(-1, 1);
            ctx.drawImage(sprite, -dw / 2, -dh + 2 * rp.depthScale, dw, dh);
            ctx.restore();
          },
        });
      }

      // Push 3D Ball (drawn at elevated `sy = groundY - zLift` with velocity rotation)
      if (!hideLooseBall) {
        const bp = projectToPitch(b.x, b.y, b.z, W, H);
        drawList.push({
          sortY: bp.groundY + 0.5,
          draw: () => {
            const ballSize = Math.max(10, 15 * bp.depthScale * (1 + b.z * 0.012));
            ctx.save();
            ctx.translate(bp.sx, bp.sy - ballSize * 0.45);
            ctx.rotate(b.rot);
            if (bank?.ball) {
              ctx.drawImage(bank.ball, -ballSize / 2, -ballSize / 2, ballSize, ballSize);
            } else {
              ctx.fillStyle = '#FFFFFF';
              ctx.beginPath();
              ctx.arc(0, 0, ballSize / 2, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          },
        });
      }

      drawList.sort((a, bItem) => a.sortY - bItem.sortY);
      for (const item of drawList) {
        item.draw();
      }

      // Goal foreground near-post & crossbar pass (so ball entering net visually goes behind near post)
      drawGoal25D(ctx, 'left', W, H, 'front', leftBulge, timeSec);
      drawGoal25D(ctx, 'right', W, H, 'front', rightBulge, timeSec);

      // LAYER 4: Floating surname labels (max 2-3 active: carrier, receiver, pressing defender)
      const labelQueue: { ent: SimPlayerEntity; isCarrier: boolean }[] = [];
      if (b.carrier) {
        const list = b.carrier.team === 'home' ? sim.home : sim.away;
        const e = list[b.carrier.slotIdx];
        if (e?.active) labelQueue.push({ ent: e, isCarrier: true });
      }
      if (b.passTarget) {
        const list = b.passTarget.team === 'home' ? sim.home : sim.away;
        const e = list[b.passTarget.slotIdx];
        if (e?.active && !labelQueue.some((l) => l.ent === e)) {
          labelQueue.push({ ent: e, isCarrier: false });
        }
      }
      if (sim.pressingSlot && labelQueue.length < 3) {
        const list = sim.pressingSlot.team === 'home' ? sim.home : sim.away;
        const e = list[sim.pressingSlot.slotIdx];
        if (
          e?.active &&
          !labelQueue.some((l) => l.ent === e) &&
          Math.hypot(e.x - b.x, e.y - b.y) < 16
        ) {
          labelQueue.push({ ent: e, isCarrier: false });
        }
      }

      for (const item of labelQueue) {
        const proj = projectToPitch(item.ent.x, item.ent.y, 0, W, H);
        const headTopY = proj.groundY - baseSpriteH * 0.92 * proj.depthScale;
        const accent =
          item.ent.team === 'home'
            ? bank?.kits.home.primary ?? p.homeClub.primaryColor
            : bank?.kits.away.primary ?? p.awayClub.primaryColor;
        drawFloatingSurnamePill(ctx, item.ent.surname, proj.sx, headTopY, accent, item.isCarrier);
      }

      // LAYER 5: Stadium camera flash sparkles on goals / big saves / woodwork
      if (sim.crowdFlashIntensity > 0.02) {
        drawCrowdFlashes(ctx, W, H, sim.crowdFlashIntensity, timeSec);
      }

      ctx.restore();

      // Subtle 220ms broadcast TV-cut fade overlay for set pieces (Kickoff, Corner, Free Kick, Penalty)
      if (sim.cutFadeAlpha > 0.01) {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = `rgba(7, 15, 11, ${sim.cutFadeAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }

      // Compact live kit legend bar (subtle bottom-left/right overlay showing exact active kit colors & 11v11 count)
      const homeActiveCount = sim.home.filter((s) => s.active).length;
      const awayActiveCount = sim.away.filter((s) => s.active).length;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const pillY = H - 24;
      const drawKitBadge = (
        x: number,
        alignRight: boolean,
        shortName: string,
        color: string,
        activeCount: number
      ) => {
        const text = `${shortName} · ${activeCount}`;
        ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
        const tw = ctx.measureText(text).width;
        const bw = tw + 24;
        const bx = alignRight ? x - bw : x;
        ctx.fillStyle = 'rgba(11, 20, 15, 0.78)';
        ctx.strokeStyle = 'rgba(148, 197, 165, 0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(bx, pillY, bw, 18, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(bx + 9, pillY + 9, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#EDF5F0';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, bx + 17, pillY + 9.5);
      };

      drawKitBadge(
        10,
        false,
        p.homeClub.shortName,
        bank?.kits.home.primary ?? p.homeClub.primaryColor,
        homeActiveCount
      );
      drawKitBadge(
        W - 10,
        true,
        p.awayClub.shortName,
        bank?.kits.away.primary ?? p.awayClub.primaryColor,
        awayActiveCount
      );
      ctx.restore();

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [matchKey]);

  return (
    <div className="relative w-full aspect-[16/10] bg-[#16572E] overflow-hidden">
      <canvas
        ref={canvasRef}
        data-testid="match-pitch-25d-canvas"
        className="w-full h-full block"
        aria-label="Retransmisión 2.5D pixel-art del partido"
      />
      {!isBankReady && (
        <div
          data-testid="match-pitch-loading-overlay"
          className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-gradient-to-b from-[#0E261A]/95 via-[#154A2A]/92 to-[#0E261A]/95 text-[#EDF5F0]"
        >
          <span className="w-2.5 h-2.5 rounded-full bg-[#56D382] animate-ping" />
          <span className="font-display text-sm sm:text-base font-bold tracking-wider uppercase text-[#D8F3E0]">
            Saltando al césped...
          </span>
        </div>
      )}
    </div>
  );
};
