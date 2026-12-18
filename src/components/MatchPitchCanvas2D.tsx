import React, { useEffect, useRef } from 'react';
import type { Club, FormationId, MatchEvent } from '../types/game';
import { drawSoccerBall } from '../minigames/arcadeSprites';

export interface PitchSlotVisual2D {
  active: boolean;
  isSub?: boolean;
}

export interface MatchPitchCanvas2DProps {
  matchKey?: string;
  homeClub: Club;
  awayClub: Club;
  latestEvent?: MatchEvent;
  homeRedCards: number;
  awayRedCards: number;
  homeSlotStates?: PitchSlotVisual2D[];
  awaySlotStates?: PitchSlotVisual2D[];
  isPaused: boolean;
}

const PITCH_W = 740;
const PITCH_H = 420;
const PAD_X = 28;
const PAD_Y = 22;

interface TacticalPoint {
  x: number; // 0..1 along pitch length (home attacks left -> right)
  y: number; // 0..1 across pitch width
  role: 'gk' | 'def' | 'mid' | 'fwd';
  num: number;
}

/**
 * Exact 11-player tactical coordinates (1 GK + 10 outfield) for every supported formation.
 * Home uses (x, y) attacking left -> right; Away mirrors to (1 - x, 1 - y) attacking right -> left.
 */
export const PITCH_FORMATIONS_2D: Record<FormationId, TacticalPoint[]> = {
  '4-4-2': [
    { x: 0.06, y: 0.50, role: 'gk', num: 1 },
    { x: 0.22, y: 0.16, role: 'def', num: 2 },
    { x: 0.20, y: 0.39, role: 'def', num: 4 },
    { x: 0.20, y: 0.61, role: 'def', num: 5 },
    { x: 0.22, y: 0.84, role: 'def', num: 3 },
    { x: 0.41, y: 0.16, role: 'mid', num: 7 },
    { x: 0.39, y: 0.39, role: 'mid', num: 6 },
    { x: 0.39, y: 0.61, role: 'mid', num: 8 },
    { x: 0.41, y: 0.84, role: 'mid', num: 11 },
    { x: 0.58, y: 0.37, role: 'fwd', num: 9 },
    { x: 0.58, y: 0.63, role: 'fwd', num: 10 },
  ],
  '4-3-3': [
    { x: 0.06, y: 0.50, role: 'gk', num: 1 },
    { x: 0.22, y: 0.15, role: 'def', num: 2 },
    { x: 0.20, y: 0.38, role: 'def', num: 4 },
    { x: 0.20, y: 0.62, role: 'def', num: 5 },
    { x: 0.22, y: 0.85, role: 'def', num: 3 },
    { x: 0.39, y: 0.27, role: 'mid', num: 8 },
    { x: 0.36, y: 0.50, role: 'mid', num: 6 },
    { x: 0.39, y: 0.73, role: 'mid', num: 10 },
    { x: 0.56, y: 0.18, role: 'fwd', num: 7 },
    { x: 0.60, y: 0.50, role: 'fwd', num: 9 },
    { x: 0.56, y: 0.82, role: 'fwd', num: 11 },
  ],
  '3-5-2': [
    { x: 0.06, y: 0.50, role: 'gk', num: 1 },
    { x: 0.21, y: 0.24, role: 'def', num: 4 },
    { x: 0.19, y: 0.50, role: 'def', num: 5 },
    { x: 0.21, y: 0.76, role: 'def', num: 3 },
    { x: 0.39, y: 0.12, role: 'mid', num: 2 },
    { x: 0.37, y: 0.33, role: 'mid', num: 6 },
    { x: 0.42, y: 0.50, role: 'mid', num: 10 },
    { x: 0.37, y: 0.67, role: 'mid', num: 8 },
    { x: 0.39, y: 0.88, role: 'mid', num: 11 },
    { x: 0.59, y: 0.37, role: 'fwd', num: 9 },
    { x: 0.59, y: 0.63, role: 'fwd', num: 7 },
  ],
  '5-3-2': [
    { x: 0.06, y: 0.50, role: 'gk', num: 1 },
    { x: 0.24, y: 0.12, role: 'def', num: 2 },
    { x: 0.19, y: 0.31, role: 'def', num: 4 },
    { x: 0.18, y: 0.50, role: 'def', num: 5 },
    { x: 0.19, y: 0.69, role: 'def', num: 6 },
    { x: 0.24, y: 0.88, role: 'def', num: 3 },
    { x: 0.39, y: 0.28, role: 'mid', num: 8 },
    { x: 0.37, y: 0.50, role: 'mid', num: 14 },
    { x: 0.39, y: 0.72, role: 'mid', num: 10 },
    { x: 0.58, y: 0.37, role: 'fwd', num: 9 },
    { x: 0.58, y: 0.63, role: 'fwd', num: 11 },
  ],
  '4-2-3-1': [
    { x: 0.06, y: 0.50, role: 'gk', num: 1 },
    { x: 0.21, y: 0.16, role: 'def', num: 2 },
    { x: 0.19, y: 0.39, role: 'def', num: 4 },
    { x: 0.19, y: 0.61, role: 'def', num: 5 },
    { x: 0.21, y: 0.84, role: 'def', num: 3 },
    { x: 0.34, y: 0.38, role: 'mid', num: 6 },
    { x: 0.34, y: 0.62, role: 'mid', num: 8 },
    { x: 0.48, y: 0.20, role: 'mid', num: 7 },
    { x: 0.49, y: 0.50, role: 'mid', num: 10 },
    { x: 0.48, y: 0.80, role: 'mid', num: 11 },
    { x: 0.62, y: 0.50, role: 'fwd', num: 9 },
  ],
};

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [30, 41, 59];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function colorDist(a: string, b: string): number {
  const [r1, g1, b1] = parseHexRgb(a);
  const [r2, g2, b2] = parseHexRgb(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

function getLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function resolveKitVisuals(homeClub: Club, awayClub: Club) {
  const grass = '#1B6E3A';
  const homeFill = homeClub.primaryColor;
  const homeLum = getLuminance(homeFill);
  const homeBorder = homeLum > 0.65 ? '#0F172A' : '#FFFFFF';
  const homeNum = homeLum > 0.62 ? '#0F172A' : '#FFFFFF';

  // Pick a high-contrast away kit if away primary clashes with home OR blends into grass green
  let awayFill = awayClub.primaryColor;
  const clashesWithHome = colorDist(homeFill, awayFill) < 125;
  const blendsWithGrass = colorDist(awayFill, grass) < 88;

  if (clashesWithHome || blendsWithGrass) {
    const candidates = [awayClub.secondaryColor, '#F8FAFC', '#FACC15', '#DC2626', '#2563EB'];
    awayFill =
      candidates.find(
        (c) => colorDist(homeFill, c) >= 130 && colorDist(grass, c) >= 95
      ) ?? '#F8FAFC';
  }

  const awayLum = getLuminance(awayFill);
  const awayBorder = awayLum > 0.65 ? '#0F172A' : '#FEF08A';
  const awayNum = awayLum > 0.62 ? '#0F172A' : '#FFFFFF';

  return {
    home: { fill: homeFill, border: homeBorder, text: homeNum, gkFill: '#0284C7', gkBorder: '#E0F2FE' },
    away: { fill: awayFill, border: awayBorder, text: awayNum, gkFill: '#EA580C', gkBorder: '#FFEDD5' },
  };
}

export const MatchPitchCanvas2D: React.FC<MatchPitchCanvas2DProps> = ({
  matchKey,
  homeClub,
  awayClub,
  latestEvent,
  homeRedCards,
  awayRedCards,
  homeSlotStates,
  awaySlotStates,
  isPaused,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    latestEvent,
    homeRedCards,
    awayRedCards,
    homeSlotStates,
    awaySlotStates,
    isPaused,
  });
  stateRef.current = {
    latestEvent,
    homeRedCards,
    awayRedCards,
    homeSlotStates,
    awaySlotStates,
    isPaused,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const kits = resolveKitVisuals(homeClub, awayClub);
    const homeFormation = PITCH_FORMATIONS_2D[homeClub.tactics.formation] ?? PITCH_FORMATIONS_2D['4-3-3'];
    const awayFormation = PITCH_FORMATIONS_2D[awayClub.tactics.formation] ?? PITCH_FORMATIONS_2D['4-4-2'];

    const fieldW = PITCH_W - PAD_X * 2;
    const fieldH = PITCH_H - PAD_Y * 2;

    let rafId = 0;
    let ballX = PITCH_W / 2;
    let ballY = PITCH_H / 2;
    let ballSpin = 0;
    let phase = 0;

    // Smooth interpolated positions for all 11 home & 11 away players
    const homePos = homeFormation.map((pt) => ({
      x: PAD_X + pt.x * fieldW,
      y: PAD_Y + pt.y * fieldH,
    }));
    const awayPos = awayFormation.map((pt) => ({
      x: PAD_X + (1 - pt.x) * fieldW,
      y: PAD_Y + (1 - pt.y) * fieldH,
    }));

    const drawGoalNet = (gx: number, gy: number, gw: number, gh: number) => {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fillRect(gx, gy, gw, gh);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.lineWidth = 1;
      for (let x = gx + 4; x < gx + gw; x += 5) {
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.lineTo(x, gy + gh);
        ctx.stroke();
      }
      for (let y = gy + 6; y < gy + gh; y += 8) {
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx + gw, y);
        ctx.stroke();
      }
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(gx, gy, gw, gh);
    };

    const render = () => {
      const {
        latestEvent: ev,
        homeRedCards: hRed,
        awayRedCards: aRed,
        homeSlotStates: hSlots,
        awaySlotStates: aSlots,
        isPaused: paused,
      } = stateRef.current;

      const targetX = PITCH_W / 2 + (ev?.ballZone ?? 0) * (fieldW * 0.46);
      const targetY = PAD_Y + 18 + (ev?.ballY ?? 0.5) * (fieldH - 36);

      if (!paused) {
        const dx = targetX - ballX;
        const dy = targetY - ballY;
        ballX += dx * 0.115;
        ballY += dy * 0.115;
        ballSpin += Math.hypot(dx, dy) * 0.022 + 0.055;
        phase += 0.075;
      }

      // 1. Mowed stadium grass vertical stripes
      const stripeCount = 14;
      const stripeW = PITCH_W / stripeCount;
      for (let i = 0; i < stripeCount; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#1C713C' : '#176233';
        ctx.fillRect(i * stripeW, 0, stripeW + 1, PITCH_H);
      }

      // Subtle stadium vignette around outer border
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.lineWidth = 16;
      ctx.strokeRect(0, 0, PITCH_W, PITCH_H);

      // 2. Crisp pitch chalk markings
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = 2;
      ctx.strokeRect(PAD_X, PAD_Y, fieldW, fieldH);

      // Halfway line, center circle & center spot
      ctx.beginPath();
      ctx.moveTo(PITCH_W / 2, PAD_Y);
      ctx.lineTo(PITCH_W / 2, PITCH_H - PAD_Y);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(PITCH_W / 2, PITCH_H / 2, 54, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(PITCH_W / 2, PITCH_H / 2, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Penalty boxes, 6-yard boxes, penalty spots & D-arcs
      const boxW = 94;
      const boxH = 196;
      const boxY = (PITCH_H - boxH) / 2;
      const sixW = 34;
      const sixH = 104;
      const sixY = (PITCH_H - sixH) / 2;

      // Left (Home) penalty area
      ctx.strokeRect(PAD_X, boxY, boxW, boxH);
      ctx.strokeRect(PAD_X, sixY, sixW, sixH);
      ctx.beginPath();
      ctx.arc(PAD_X + 68, PITCH_H / 2, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(PAD_X + 68, PITCH_H / 2, 42, -0.64, 0.64);
      ctx.stroke();

      // Right (Away) penalty area
      ctx.strokeRect(PITCH_W - PAD_X - boxW, boxY, boxW, boxH);
      ctx.strokeRect(PITCH_W - PAD_X - sixW, sixY, sixW, sixH);
      ctx.beginPath();
      ctx.arc(PITCH_W - PAD_X - 68, PITCH_H / 2, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(PITCH_W - PAD_X - 68, PITCH_H / 2, 42, Math.PI - 0.64, Math.PI + 0.64);
      ctx.stroke();

      // Corner arcs
      const cr = 10;
      ctx.beginPath();
      ctx.arc(PAD_X, PAD_Y, cr, 0, Math.PI / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(PITCH_W - PAD_X, PAD_Y, cr, Math.PI / 2, Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(PITCH_W - PAD_X, PITCH_H - PAD_Y, cr, Math.PI, Math.PI * 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(PAD_X, PITCH_H - PAD_Y, cr, Math.PI * 1.5, Math.PI * 2);
      ctx.stroke();

      // Detailed goals with net cross-hatching
      const goalH = 74;
      const goalY = (PITCH_H - goalH) / 2;
      drawGoalNet(PAD_X - 15, goalY, 15, goalH);
      drawGoalNet(PITCH_W - PAD_X, goalY, 15, goalH);

      // 3. Compute dynamic tactical team positions (respecting empty slots, red cards, and live injury subs)
      const zone = ev?.ballZone ?? 0;
      const ballYNorm = ev?.ballY ?? 0.5;
      const defaultHomeSlots: PitchSlotVisual2D[] = homeFormation.map((_, idx) => ({
        active: idx < Math.max(7, 11 - hRed),
      }));
      const defaultAwaySlots: PitchSlotVisual2D[] = awayFormation.map((_, idx) => ({
        active: idx < Math.max(7, 11 - aRed),
      }));
      const effHomeSlots = hSlots && hSlots.length === homeFormation.length ? hSlots : defaultHomeSlots;
      const effAwaySlots = aSlots && aSlots.length === awayFormation.length ? aSlots : defaultAwaySlots;
      const homeActiveCount = effHomeSlots.filter((s) => s.active).length;
      const awayActiveCount = effAwaySlots.filter((s) => s.active).length;
      const homeHasPossession = ev?.team === 'home';
      const awayHasPossession = ev?.team === 'away';

      const computeTeamTargets = (
        formation: TacticalPoint[],
        isHome: boolean,
        slotStates: PitchSlotVisual2D[],
        inPossession: boolean
      ) => {
        const targets: { slotIdx: number; x: number; y: number; pt: TacticalPoint; isSub: boolean }[] = [];
        const dir = isHome ? 1 : -1;
        const attackPush = inPossession ? 0.045 * dir : -0.025 * dir;

        for (let i = 0; i < formation.length; i++) {
          if (!slotStates[i]?.active) continue;
          const pt = formation[i];
          const baseX = isHome ? pt.x : 1 - pt.x;
          const baseY = isHome ? pt.y : 1 - pt.y;

          let shiftX = 0;
          let shiftY = 0;
          if (pt.role === 'gk') {
            shiftX = zone * 0.025;
            shiftY = (ballYNorm - 0.5) * 0.14;
          } else {
            const roleWeight = pt.role === 'def' ? 0.16 : pt.role === 'mid' ? 0.24 : 0.28;
            shiftX = zone * roleWeight + attackPush;
            shiftY = (ballYNorm - 0.5) * 0.16;
          }

          const clampedX = Math.max(0.045, Math.min(0.955, baseX + shiftX));
          const clampedY = Math.max(0.08, Math.min(0.92, baseY + shiftY));
          targets.push({
            slotIdx: i,
            x: PAD_X + clampedX * fieldW + Math.cos(phase + i * 1.1) * 1.8,
            y: PAD_Y + clampedY * fieldH + Math.sin(phase * 1.1 + i * 1.4) * 2.2,
            pt,
            isSub: Boolean(slotStates[i]?.isSub),
          });
        }
        return targets;
      };

      const homeTargets = computeTeamTargets(homeFormation, true, effHomeSlots, homeHasPossession);
      const awayTargets = computeTeamTargets(awayFormation, false, effAwaySlots, awayHasPossession);

      // Find nearest outfield player of the possessing team to act as ball carrier
      let homeCarrierSlotIdx = -1;
      let awayCarrierSlotIdx = -1;
      const findNearestOutfield = (
        targets: { slotIdx: number; x: number; y: number; pt: TacticalPoint }[]
      ) => {
        let bestTargetIdx = -1;
        let bestDist = Infinity;
        for (let i = 0; i < targets.length; i++) {
          if (targets[i].pt.role === 'gk') continue;
          const d = Math.hypot(targets[i].x - ballX, targets[i].y - ballY);
          if (d < bestDist) {
            bestDist = d;
            bestTargetIdx = i;
          }
        }
        return bestTargetIdx;
      };

      if (homeHasPossession) {
        const idx = findNearestOutfield(homeTargets);
        if (idx >= 0) {
          homeCarrierSlotIdx = homeTargets[idx].slotIdx;
          homeTargets[idx].x += (ballX - homeTargets[idx].x) * 0.45;
          homeTargets[idx].y += (ballY - homeTargets[idx].y) * 0.45;
        }
      } else if (awayHasPossession) {
        const idx = findNearestOutfield(awayTargets);
        if (idx >= 0) {
          awayCarrierSlotIdx = awayTargets[idx].slotIdx;
          awayTargets[idx].x += (ballX - awayTargets[idx].x) * 0.45;
          awayTargets[idx].y += (ballY - awayTargets[idx].y) * 0.45;
        }
      }

      // Interpolate positions smoothly
      if (!paused) {
        homeTargets.forEach((t) => {
          homePos[t.slotIdx].x += (t.x - homePos[t.slotIdx].x) * 0.105;
          homePos[t.slotIdx].y += (t.y - homePos[t.slotIdx].y) * 0.105;
        });
        awayTargets.forEach((t) => {
          awayPos[t.slotIdx].x += (t.x - awayPos[t.slotIdx].x) * 0.105;
          awayPos[t.slotIdx].y += (t.y - awayPos[t.slotIdx].y) * 0.105;
        });
      }

      // 4. Draw highlight trajectory ray on shot / goal / penalty / save
      if (
        ev &&
        (ev.kind === 'goal' ||
          ev.kind === 'penalty_goal' ||
          ev.kind === 'penalty_missed' ||
          ev.kind === 'shot_saved' ||
          ev.kind === 'shot_missed')
      ) {
        const goalX = ev.team === 'home' ? PITCH_W - PAD_X : PAD_X;
        const goalCenterY = PITCH_H / 2;
        const isGoal = ev.kind === 'goal' || ev.kind === 'penalty_goal';
        ctx.strokeStyle = isGoal ? '#FDE047' : 'rgba(255, 255, 255, 0.75)';
        ctx.lineWidth = isGoal ? 3.5 : 2.5;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(ballX, ballY);
        ctx.lineTo(goalX, goalCenterY);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = isGoal ? '#FDE047' : '#38BDF8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ballX, ballY, 15 + Math.abs(Math.sin(phase * 2.2)) * 11, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 5. Render players with drop shadows, kit numbers, goalkeeper differentiation, sub ring & possession halo
      const drawPlayers = (
        positions: { x: number; y: number }[],
        targets: { slotIdx: number; pt: TacticalPoint; isSub: boolean }[],
        kit: typeof kits.home,
        carrierSlotIdx: number
      ) => {
        for (let i = 0; i < targets.length; i++) {
          const { slotIdx, pt, isSub } = targets[i];
          const { x, y } = positions[slotIdx];
          const isGk = pt.role === 'gk';
          const isCarrier = slotIdx === carrierSlotIdx;

          // Active ball carrier pulsing possession halo
          if (isCarrier) {
            const haloR = 15 + Math.sin(phase * 2.5) * 3;
            ctx.fillStyle = 'rgba(253, 224, 71, 0.24)';
            ctx.beginPath();
            ctx.arc(x, y, haloR, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(x, y, haloR, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Ground shadow
          ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
          ctx.beginPath();
          ctx.ellipse(x, y + 8, 9.5, 4.5, 0, 0, Math.PI * 2);
          ctx.fill();

          // Token body
          ctx.fillStyle = isGk ? kit.gkFill : kit.fill;
          ctx.beginPath();
          ctx.arc(x, y, 10.5, 0, Math.PI * 2);
          ctx.fill();

          // Contrast ring (cyan accent when substituted on for an injured player)
          ctx.strokeStyle = isSub ? '#38BDF8' : isGk ? kit.gkBorder : kit.border;
          ctx.lineWidth = isCarrier ? 2.6 : isSub ? 2.4 : 2;
          ctx.stroke();

          // Subtle top specular dot
          ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
          ctx.beginPath();
          ctx.arc(x - 3, y - 3.5, 3, 0, Math.PI * 2);
          ctx.fill();

          // Shirt number (subbed players get 12+ squad number visual cue)
          ctx.fillStyle = isGk ? '#FFFFFF' : kit.text;
          ctx.font = '700 9px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(isSub ? pt.num + 11 : pt.num), x, y + 0.5);
        }
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
      };

      drawPlayers(homePos, homeTargets, kits.home, homeCarrierSlotIdx);
      drawPlayers(awayPos, awayTargets, kits.away, awayCarrierSlotIdx);

      // 6. Real classic black-and-white rotating soccer ball with drop shadow
      drawSoccerBall(ctx, ballX, ballY, 8.5, ballSpin, true);

      // 7. Compact subtle corner legend showing team colors & formations
      ctx.fillStyle = 'rgba(11, 20, 16, 0.72)';
      ctx.fillRect(PAD_X + 6, PITCH_H - PAD_Y - 24, 152, 18);
      ctx.fillRect(PITCH_W - PAD_X - 158, PITCH_H - PAD_Y - 24, 152, 18);

      ctx.fillStyle = kits.home.fill;
      ctx.beginPath();
      ctx.arc(PAD_X + 16, PITCH_H - PAD_Y - 15, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = kits.home.border;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#E2ECE6';
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.fillText(
        `${homeClub.shortName} · ${homeClub.tactics.formation} (${homeActiveCount})`,
        PAD_X + 25,
        PITCH_H - PAD_Y - 11.5
      );

      ctx.fillStyle = kits.away.fill;
      ctx.beginPath();
      ctx.arc(PITCH_W - PAD_X - 148, PITCH_H - PAD_Y - 15, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = kits.away.border;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#E2ECE6';
      ctx.fillText(
        `${awayClub.shortName} · ${awayClub.tactics.formation} (${awayActiveCount})`,
        PITCH_W - PAD_X - 139,
        PITCH_H - PAD_Y - 11.5
      );

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [
    matchKey,
    awayClub.primaryColor,
    awayClub.secondaryColor,
    awayClub.shortName,
    awayClub.tactics.formation,
    homeClub.primaryColor,
    homeClub.secondaryColor,
    homeClub.shortName,
    homeClub.tactics.formation,
  ]);

  return (
    <canvas
      ref={canvasRef}
      width={PITCH_W}
      height={PITCH_H}
      data-testid="match-pitch-2d-canvas"
      className="w-full h-auto block"
      aria-label="Retransmisión táctica 2D del partido"
    />
  );
};
