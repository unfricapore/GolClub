import type { Club, FormationId, Player } from '../types/game';
import type { VisualMatchEvent } from './matchVisualTimeline';
import { TOTAL_MATCH_MINUTES } from './matchSimulator';
import {
  getPlayerVisualVariant,
  type GkSpriteKey,
  type OutfieldSpriteKey,
} from '../utils/matchSpritePalette';
import type { MatchSfxKey } from '../utils/matchAudio';

/**
 * ============================================================================
 * GOLCLUB — CONTINUOUS 60 FPS FOOTBALL PHYSICS & MATCH STATE MACHINE
 * ============================================================================
 * Pure stateful simulation engine owned by a single persistent `simRef` per
 * match (completely isolated from React re-renders):
 *
 * 1. Strict speed & acceleration kinematics (in logical pitch units [0..100]/s):
 *      - Jog / tactical shift:   <= 10.2 u/s
 *      - Dribble with ball:      <= 12.0 u/s
 *      - Sprint / press / run:   <= 16.0 u/s
 *      - Goalkeeper tracking:    <= 10.8 u/s
 *      - Acceleration limit:     28..36 u/s² (real inertia, zero teleporting!)
 *      - Soft separation added to desiredVel BEFORE clamping maxSpeed.
 * 2. Continuous ball-chained football (`CARRIED`, `PASS_FLIGHT`, `SHOT_FLIGHT`,
 *    `LOOSE`, `HELD_BY_GK`) — possession only changes via physical steal (<3.5u)
 *    or pass interception, and carrier only switches when ball physically arrives.
 * 3. Monotonic immutable `eventQueue` (`nextEventIndex++` + `consumedIds` Set) —
 *    mathematically impossible to repeat any play, even under StrictMode.
 * 4. Clean `220 ms` broadcast TV-cut fade (`SET_PIECE_CUT`) for Kickoff,
 *    post-goal/halftime restart, Corner, Free Kick, Penalty, and Goal Kick.
 * 5. Smooth exponential camera damping (`camFollow ~ 2.4`) with gentle zoom
 *    (`1.16x..1.24x`) only when the ball dwells in the final quarter or set piece.
 */

export const MAX_SPEED_JOG = 10.2;
export const MAX_SPEED_DRIBBLE = 12.0;
export const MAX_SPEED_SPRINT = 16.0;
export const MAX_SPEED_GK = 10.8;
export const MAX_SPEED_REF = 12.6;
export const MAX_ACCEL_DEFAULT = 32.0;
export const MAX_ACCEL_SPRINT = 36.0;
export const SET_PIECE_CUT_DURATION_SEC = 0.22;

export interface TacticalAnchor {
  x: number; // 0..100 for home (away mirrors x -> 100 - x, y -> 100 - y)
  y: number; // 0..100
  role: 'gk' | 'def' | 'mid' | 'fwd';
}

export const PITCH_ANCHORS_100: Record<FormationId, TacticalAnchor[]> = {
  '4-4-2': [
    { x: 4.5, y: 50, role: 'gk' },
    { x: 20, y: 15, role: 'def' },
    { x: 18, y: 38, role: 'def' },
    { x: 18, y: 62, role: 'def' },
    { x: 20, y: 85, role: 'def' },
    { x: 40, y: 15, role: 'mid' },
    { x: 38, y: 38, role: 'mid' },
    { x: 38, y: 62, role: 'mid' },
    { x: 40, y: 85, role: 'mid' },
    { x: 58, y: 36, role: 'fwd' },
    { x: 58, y: 64, role: 'fwd' },
  ],
  '4-3-3': [
    { x: 4.5, y: 50, role: 'gk' },
    { x: 20, y: 14, role: 'def' },
    { x: 18, y: 38, role: 'def' },
    { x: 18, y: 62, role: 'def' },
    { x: 20, y: 86, role: 'def' },
    { x: 39, y: 26, role: 'mid' },
    { x: 35, y: 50, role: 'mid' },
    { x: 39, y: 74, role: 'mid' },
    { x: 57, y: 17, role: 'fwd' },
    { x: 61, y: 50, role: 'fwd' },
    { x: 57, y: 83, role: 'fwd' },
  ],
  '3-5-2': [
    { x: 4.5, y: 50, role: 'gk' },
    { x: 19, y: 24, role: 'def' },
    { x: 17, y: 50, role: 'def' },
    { x: 19, y: 76, role: 'def' },
    { x: 39, y: 12, role: 'mid' },
    { x: 36, y: 33, role: 'mid' },
    { x: 43, y: 50, role: 'mid' },
    { x: 36, y: 67, role: 'mid' },
    { x: 39, y: 88, role: 'mid' },
    { x: 59, y: 36, role: 'fwd' },
    { x: 59, y: 64, role: 'fwd' },
  ],
  '5-3-2': [
    { x: 4.5, y: 50, role: 'gk' },
    { x: 22, y: 12, role: 'def' },
    { x: 17, y: 31, role: 'def' },
    { x: 16, y: 50, role: 'def' },
    { x: 17, y: 69, role: 'def' },
    { x: 22, y: 88, role: 'def' },
    { x: 39, y: 28, role: 'mid' },
    { x: 36, y: 50, role: 'mid' },
    { x: 39, y: 72, role: 'mid' },
    { x: 58, y: 36, role: 'fwd' },
    { x: 58, y: 64, role: 'fwd' },
  ],
  '4-2-3-1': [
    { x: 4.5, y: 50, role: 'gk' },
    { x: 19, y: 15, role: 'def' },
    { x: 17, y: 38, role: 'def' },
    { x: 17, y: 62, role: 'def' },
    { x: 19, y: 85, role: 'def' },
    { x: 33, y: 37, role: 'mid' },
    { x: 33, y: 63, role: 'mid' },
    { x: 48, y: 19, role: 'mid' },
    { x: 50, y: 50, role: 'mid' },
    { x: 48, y: 81, role: 'mid' },
    { x: 63, y: 50, role: 'fwd' },
  ],
};

export type MatchSimEventCategory =
  | 'kickoff'
  | 'goal'
  | 'save'
  | 'woodwork'
  | 'miss'
  | 'foul_card'
  | 'injury_sub'
  | 'corner'
  | 'free_kick'
  | 'penalty'
  | 'halftime'
  | 'fulltime';

export interface MatchSimQueuedEvent {
  id: string;
  event: VisualMatchEvent;
  category: MatchSimEventCategory;
  triggerSec: number;
  buildupLeadSec: number;
  isSetPiece: boolean;
}

export interface SimPlayerEntity {
  team: 'home' | 'away';
  slotIdx: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  animPhase: number;
  variant: 0 | 1 | 2 | 3;
  surname: string;
  forcedPose: OutfieldSpriteKey | GkSpriteKey | null;
  poseTimer: number;
  active: boolean;
}

export interface SimRefereeEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  animPhase: number;
  mode: 'run' | 'yellow_card' | 'red_card';
  cardTimer: number;
}

export type BallPhysicalMode =
  | 'CARRIED'
  | 'PASS_FLIGHT'
  | 'SHOT_FLIGHT'
  | 'LOOSE'
  | 'HELD_BY_GK';

export interface BallPhysicsState {
  mode: BallPhysicalMode;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rot: number;
  carrier: { team: 'home' | 'away'; slotIdx: number } | null;
  passer: { team: 'home' | 'away'; slotIdx: number } | null;
  passTarget: { team: 'home' | 'away'; slotIdx: number } | null;
  passElapsed: number;
  passDuration: number;
  passStartX: number;
  passStartY: number;
  passPeakZ: number;
  shotElapsed: number;
  shotDuration: number;
  shotStartX: number;
  shotStartY: number;
  shotEndX: number;
  shotEndY: number;
  shotPeakZ: number;
  shotOutcome: 'goal' | 'save_dive' | 'save_catch' | 'woodwork' | 'miss' | null;
  shotGoalSide: 'left' | 'right' | null;
  looseGraceTimer: number;
  gkHoldTimer: number;
  gkHoldTeam: 'home' | 'away' | null;
}

export type MatchSimPhase =
  | 'LIVE_POSSESSION'
  | 'EVENT_BUILDUP'
  | 'EVENT_CLIMAX'
  | 'EVENT_RESOLUTION'
  | 'SET_PIECE_CUT'
  | 'SET_PIECE_EXECUTE'
  | 'HALFTIME_WAIT'
  | 'FULLTIME';

export interface ActiveEventContext {
  queued: MatchSimQueuedEvent;
  atkTeam: 'home' | 'away';
  defTeam: 'home' | 'away';
  actorSlot: number;
  assistSlot: number;
  defSlot: number;
  stage:
    | 'steal'
    | 'pass_to_assist'
    | 'pass_to_actor'
    | 'actor_dribble'
    | 'shot'
    | 'set_piece_runup'
    | 'foul_approach'
    | 'ref_card'
    | 'resolve';
  stageTimer: number;
  totalElapsed: number;
  passesChained: number;
  impactFired: boolean;
  overlayFired: boolean;
  pocketX: number;
  pocketY: number;
  shotTargetY: number;
  setPieceSpotX: number;
  setPieceSpotY: number;
  isCatchSave: boolean;
  celebTargetX: number;
  celebTargetY: number;
}

export interface SetPieceCutContext {
  kind: 'kickoff' | 'corner' | 'free_kick' | 'penalty' | 'goal_kick';
  atkTeam: 'home' | 'away';
  elapsed: number;
  duration: number;
  snapped: boolean;
  queuedEvent: MatchSimQueuedEvent | null;
}

export interface MatchSimState {
  matchKey: string;
  isArcade: boolean;
  matchDurationSec: number;
  matchSec: number;
  simTimeSec: number;
  phase: MatchSimPhase;
  possessionTeam: 'home' | 'away';
  dribbleTimer: number;
  dribbleDirX: number;
  dribbleDirY: number;
  tackleCooldown: number;
  homeClub: Club;
  awayClub: Club;
  home: SimPlayerEntity[];
  away: SimPlayerEntity[];
  homeAnchors: TacticalAnchor[];
  awayAnchors: TacticalAnchor[];
  homeMentalityBias: number;
  awayMentalityBias: number;
  referee: SimRefereeEntity;
  ball: BallPhysicsState;
  eventQueue: MatchSimQueuedEvent[];
  nextEventIndex: number;
  consumedIds: Set<string>;
  revealedIds: Set<string>;
  activeEvent: ActiveEventContext | null;
  setPieceCut: SetPieceCutContext | null;
  cutFadeAlpha: number;
  goalBulge: { side: 'left' | 'right'; intensity: number; impactY: number } | null;
  crowdFlashIntensity: number;
  shakeTimer: number;
  shakeAmp: number;
  camZoom: number;
  camFocusX: number;
  camFocusY: number;
  finalQuarterDwellSec: number;
  pressingSlot: { team: 'home' | 'away'; slotIdx: number } | null;
  rngState: number;
  halftimeDone: boolean;
  fulltimeDone: boolean;
  /** Peak instantaneous speed recorded in live play (diagnostic/test telemetry) */
  peakLiveSpeed: number;
}

export interface MatchSimStepInputs {
  targetMatchSec: number;
  isPaused: boolean;
  homeActiveSlots?: boolean[];
  awayActiveSlots?: boolean[];
}

export interface MatchSimStepOutputs {
  sounds: MatchSfxKey[];
  revealedEventIds: string[];
  goalOverlayEvent: VisualMatchEvent | null;
  halftimeOverlayEvent: VisualMatchEvent | null;
  fulltimeReached: boolean;
  /** True while a goal climax is actively running on pitch so UI holds the clock briefly */
  holdMatchClock: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

function nextRand(sim: MatchSimState): number {
  sim.rngState = (Math.imul(sim.rngState, 1664525) + 1013904223) >>> 0;
  return sim.rngState / 4294967296;
}

/**
 * Deterministic unique ID shared between `MatchSimulatorModal` and `matchPlayDirector`
 * so zero-spoiler event revelation matches 1-to-1 with zero duplicates.
 */
export function getVisualEventId(ev: VisualMatchEvent, index: number): string {
  return `ev_${index}_${ev.minute}_${ev.kind}_${ev.visualKind ?? 'base'}_${ev.playerId ?? ev.team}`;
}

/**
 * Extracts clean uppercase surname for floating pitch labels (e.g. "S. ORTEGA" -> "ORTEGA").
 */
export function formatPitchSurname(player: Player | undefined, fallbackName?: string): string {
  const raw = (player?.name || fallbackName || '').trim();
  if (!raw) return '';
  const parts = raw.split(/\s+/);
  const surname = parts.length > 1 ? parts[parts.length - 1] : parts[0];
  return surname.toUpperCase().slice(0, 12);
}

export function classifyVisualEvent(ev: VisualMatchEvent): MatchSimEventCategory | null {
  if (ev.kind === 'kickoff') return 'kickoff';
  if (ev.kind === 'halftime') return 'halftime';
  if (ev.kind === 'fulltime') return 'fulltime';
  if (ev.kind === 'penalty_goal' || ev.kind === 'penalty_missed') return 'penalty';
  if (ev.kind === 'goal') return 'goal';
  if (ev.visualKind === 'corner') return 'corner';
  if (ev.visualKind === 'free_kick') return 'free_kick';
  if (ev.visualKind === 'woodwork') return 'woodwork';
  if (ev.visualKind === 'chance_saved' || ev.kind === 'shot_saved') return 'save';
  if (ev.visualKind === 'chance_missed' || ev.kind === 'shot_missed') return 'miss';
  if (ev.kind === 'yellow_card' || ev.kind === 'red_card' || ev.kind === 'foul') {
    return 'foul_card';
  }
  if (ev.kind === 'injury' || ev.kind === 'substitution') return 'injury_sub';
  return null;
}

function buildEventQueue(
  timeline: VisualMatchEvent[],
  matchDurationSec: number
): MatchSimQueuedEvent[] {
  const items: MatchSimQueuedEvent[] = [];
  for (let i = 0; i < timeline.length; i++) {
    const ev = timeline[i];
    const category = classifyVisualEvent(ev);
    if (!category) continue;
    // Skip minute 0 kickoff from queue — initial kickoff starts immediately in createInitialMatchSimState
    if (category === 'kickoff' && ev.minute <= 1) continue;

    const triggerSec = clamp(
      (ev.minute / TOTAL_MATCH_MINUTES) * matchDurationSec,
      0.5,
      matchDurationSec
    );
    const isSetPiece =
      category === 'corner' ||
      category === 'free_kick' ||
      category === 'penalty' ||
      category === 'kickoff';
    const buildupLeadSec =
      category === 'goal' ||
      category === 'save' ||
      category === 'woodwork' ||
      category === 'miss'
        ? 3.1
        : category === 'foul_card' || category === 'injury_sub'
          ? 1.6
          : 0;

    items.push({
      id: getVisualEventId(ev, i),
      event: ev,
      category,
      triggerSec,
      buildupLeadSec,
      isSetPiece,
    });
  }

  items.sort((a, b) => a.triggerSec - b.triggerSec);
  return items;
}

function resolveSlotIndex(
  club: Club,
  anchors: TacticalAnchor[],
  entities: SimPlayerEntity[],
  playerId: string | undefined,
  fallbackRole: 'fwd' | 'mid' | 'def' | 'gk',
  rngRoll: number
): number {
  if (playerId) {
    const idx = club.tactics.starterIds.indexOf(playerId);
    if (idx >= 0 && idx < 11 && entities[idx]?.active) return idx;
  }
  const matches = anchors
    .map((a, idx) => (a.role === fallbackRole && entities[idx]?.active ? idx : -1))
    .filter((idx) => idx >= 0);
  if (matches.length > 0) {
    return matches[Math.floor(rngRoll * matches.length) % matches.length];
  }
  for (let i = entities.length - 1; i >= 1; i--) {
    if (entities[i].active) return i;
  }
  return 0;
}

function getTeamEntities(sim: MatchSimState, team: 'home' | 'away'): SimPlayerEntity[] {
  return team === 'home' ? sim.home : sim.away;
}

function getTeamAnchors(sim: MatchSimState, team: 'home' | 'away'): TacticalAnchor[] {
  return team === 'home' ? sim.homeAnchors : sim.awayAnchors;
}

function getEntity(
  sim: MatchSimState,
  ref: { team: 'home' | 'away'; slotIdx: number } | null
): SimPlayerEntity | null {
  if (!ref) return null;
  const list = getTeamEntities(sim, ref.team);
  return list[ref.slotIdx] ?? null;
}

function findNearestActiveSlot(
  entities: SimPlayerEntity[],
  x: number,
  y: number,
  excludeGk = true,
  excludeSlot = -1
): number {
  let bestIdx = -1;
  let bestDist = Infinity;
  const start = excludeGk ? 1 : 0;
  for (let i = start; i < entities.length; i++) {
    if (!entities[i].active || i === excludeSlot) continue;
    const d = Math.hypot(entities[i].x - x, entities[i].y - y);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  if (bestIdx < 0) return entities[1]?.active ? 1 : 0;
  return bestIdx;
}

function snapFormationForSetPiece(
  sim: MatchSimState,
  kind: SetPieceCutContext['kind'],
  atkTeam: 'home' | 'away',
  queuedEvent: MatchSimQueuedEvent | null
): void {
  const defTeam: 'home' | 'away' = atkTeam === 'home' ? 'away' : 'home';
  const dir: 1 | -1 = atkTeam === 'home' ? 1 : -1;

  // Reset velocities & poses cleanly on cut midpoint (zero velocity spikes!)
  for (const e of [...sim.home, ...sim.away]) {
    e.vx = 0;
    e.vy = 0;
    e.forcedPose = null;
    e.poseTimer = 0;
  }
  sim.referee.vx = 0;
  sim.referee.vy = 0;
  sim.referee.mode = 'run';
  sim.referee.cardTimer = 0;
  sim.goalBulge = null;
  sim.possessionTeam = atkTeam;

  // Base formation coordinates in own half / neutral
  const placeBase = (ownHalfOnly: boolean) => {
    for (let i = 0; i < sim.home.length; i++) {
      const a = sim.homeAnchors[i];
      sim.home[i].x = ownHalfOnly ? Math.min(46, a.x * 0.84) : a.x;
      sim.home[i].y = a.y;
      sim.home[i].facing = 1;
    }
    for (let i = 0; i < sim.away.length; i++) {
      const a = sim.awayAnchors[i];
      sim.away[i].x = ownHalfOnly ? Math.max(54, 100 - a.x * 0.84) : 100 - a.x;
      sim.away[i].y = 100 - a.y;
      sim.away[i].facing = -1;
    }
  };

  if (kind === 'kickoff') {
    placeBase(true);
    const atkEntities = getTeamEntities(sim, atkTeam);
    const atkAnchors = getTeamAnchors(sim, atkTeam);
    const atkClub = atkTeam === 'home' ? sim.homeClub : sim.awayClub;
    const kickerSlot = resolveSlotIndex(atkClub, atkAnchors, atkEntities, undefined, 'fwd', 0.2);
    const partnerSlot = resolveSlotIndex(atkClub, atkAnchors, atkEntities, undefined, 'mid', 0.5);

    atkEntities[kickerSlot].x = 50 - dir * 1.6;
    atkEntities[kickerSlot].y = 50;
    atkEntities[kickerSlot].facing = dir;

    atkEntities[partnerSlot].x = 50 - dir * 12.5;
    atkEntities[partnerSlot].y = 53;
    atkEntities[partnerSlot].facing = dir;

    sim.ball.mode = 'CARRIED';
    sim.ball.x = 50;
    sim.ball.y = 50;
    sim.ball.z = 0;
    sim.ball.vx = 0;
    sim.ball.vy = 0;
    sim.ball.vz = 0;
    sim.ball.carrier = { team: atkTeam, slotIdx: kickerSlot };
    sim.ball.passTarget = { team: atkTeam, slotIdx: partnerSlot };
    sim.referee.x = 48;
    sim.referee.y = 35;
    sim.referee.facing = dir;
    sim.camZoom = 1.0;
    sim.camFocusX = 50;
    sim.camFocusY = 50;
    return;
  }

  if (kind === 'goal_kick') {
    placeBase(false);
    const gk = getTeamEntities(sim, atkTeam)[0];
    gk.x = atkTeam === 'home' ? 5.5 : 94.5;
    gk.y = 50;
    gk.facing = dir;
    sim.ball.mode = 'CARRIED';
    sim.ball.x = gk.x + dir * 1.4;
    sim.ball.y = 50;
    sim.ball.z = 0;
    sim.ball.vx = 0;
    sim.ball.vy = 0;
    sim.ball.vz = 0;
    sim.ball.carrier = { team: atkTeam, slotIdx: 0 };
    sim.ball.passTarget = null;
    sim.referee.x = 50;
    sim.referee.y = 42;
    return;
  }

  const atkEntities = getTeamEntities(sim, atkTeam);
  const defEntities = getTeamEntities(sim, defTeam);
  const atkAnchors = getTeamAnchors(sim, atkTeam);
  const defAnchors = getTeamAnchors(sim, defTeam);
  const atkClub = atkTeam === 'home' ? sim.homeClub : sim.awayClub;
  const defClub = defTeam === 'home' ? sim.homeClub : sim.awayClub;

  if (kind === 'penalty') {
    const spotX = atkTeam === 'home' ? 88.5 : 11.5;
    const arcX = atkTeam === 'home' ? 77 : 23;
    const actorSlot = resolveSlotIndex(
      atkClub,
      atkAnchors,
      atkEntities,
      queuedEvent?.event.playerId,
      'fwd',
      0.3
    );

    // Clear penalty box — everyone stands cleanly behind the arc
    for (let i = 1; i < 11; i++) {
      if (i !== actorSlot) {
        atkEntities[i].x = atkTeam === 'home' ? arcX - 2 - (i % 3) * 2.5 : arcX + 2 + (i % 3) * 2.5;
        atkEntities[i].y = 24 + ((i * 17) % 52);
        atkEntities[i].facing = dir;
      }
      defEntities[i].x = atkTeam === 'home' ? arcX - 0.5 - (i % 2) * 2 : arcX + 0.5 + (i % 2) * 2;
      defEntities[i].y = 20 + ((i * 21) % 60);
      defEntities[i].facing = dir;
    }
    atkEntities[0].x = atkTeam === 'home' ? 6 : 94;
    atkEntities[0].y = 50;
    atkEntities[0].facing = dir;

    defEntities[0].x = atkTeam === 'home' ? 97.5 : 2.5;
    defEntities[0].y = 50;
    defEntities[0].facing = -dir as 1 | -1;

    atkEntities[actorSlot].x = spotX - dir * 5.8;
    atkEntities[actorSlot].y = 50;
    atkEntities[actorSlot].facing = dir;

    sim.ball.mode = 'CARRIED';
    sim.ball.x = spotX;
    sim.ball.y = 50;
    sim.ball.z = 0;
    sim.ball.vx = 0;
    sim.ball.vy = 0;
    sim.ball.vz = 0;
    sim.ball.carrier = { team: atkTeam, slotIdx: actorSlot };
    sim.ball.passTarget = null;
    sim.referee.x = atkTeam === 'home' ? 81 : 19;
    sim.referee.y = 30;
    sim.referee.facing = dir;
    sim.camZoom = 1.22;
    sim.camFocusX = atkTeam === 'home' ? 86 : 14;
    sim.camFocusY = 50;
    return;
  }

  if (kind === 'corner') {
    const topFlag = (queuedEvent?.event.ballY ?? 0.5) < 0.5;
    const cornerX = atkTeam === 'home' ? 98.5 : 1.5;
    const cornerY = topFlag ? 3.5 : 96.5;
    const takerSlot = resolveSlotIndex(
      atkClub,
      atkAnchors,
      atkEntities,
      queuedEvent?.event.playerId,
      'mid',
      0.4
    );

    // GK + crowded box (5 attackers, 6 defenders) + 2 defenders staying back
    atkEntities[0].x = atkTeam === 'home' ? 14 : 86;
    atkEntities[0].y = 50;
    defEntities[0].x = atkTeam === 'home' ? 96.8 : 3.2;
    defEntities[0].y = topFlag ? 47 : 53;
    defEntities[0].facing = -dir as 1 | -1;

    let boxA = 0;
    for (let i = 1; i < 11; i++) {
      if (i === takerSlot) {
        atkEntities[i].x = cornerX - dir * 1.4;
        atkEntities[i].y = topFlag ? 5.5 : 94.5;
        atkEntities[i].facing = -dir as 1 | -1;
      } else if (boxA < 5) {
        atkEntities[i].x = atkTeam === 'home' ? 87 + (boxA % 3) * 3.2 : 13 - (boxA % 3) * 3.2;
        atkEntities[i].y = 34 + boxA * 7.8;
        atkEntities[i].facing = dir;
        boxA++;
      } else {
        atkEntities[i].x = atkTeam === 'home' ? 62 + (i % 2) * 8 : 38 - (i % 2) * 8;
        atkEntities[i].y = 28 + ((i * 15) % 44);
        atkEntities[i].facing = dir;
      }
    }
    for (let i = 1; i < 11; i++) {
      if (i <= 7) {
        defEntities[i].x = atkTeam === 'home' ? 89 + (i % 3) * 2.8 : 11 - (i % 3) * 2.8;
        defEntities[i].y = 31 + i * 5.2;
        defEntities[i].facing = -dir as 1 | -1;
      } else {
        defEntities[i].x = atkTeam === 'home' ? 74 : 26;
        defEntities[i].y = 34 + (i - 7) * 14;
        defEntities[i].facing = -dir as 1 | -1;
      }
    }

    sim.ball.mode = 'CARRIED';
    sim.ball.x = cornerX;
    sim.ball.y = cornerY;
    sim.ball.z = 0;
    sim.ball.vx = 0;
    sim.ball.vy = 0;
    sim.ball.vz = 0;
    sim.ball.carrier = { team: atkTeam, slotIdx: takerSlot };
    sim.referee.x = atkTeam === 'home' ? 80 : 20;
    sim.referee.y = topFlag ? 24 : 76;
    sim.referee.facing = dir;
    sim.camZoom = 1.18;
    sim.camFocusX = atkTeam === 'home' ? 86 : 14;
    sim.camFocusY = topFlag ? 34 : 66;
    return;
  }

  // Free kick: 4-man defensive wall + taker lined up cleanly
  const spotX = atkTeam === 'home' ? 73 : 27;
  const spotY = clamp((queuedEvent?.event.ballY ?? 0.5) * 100, 32, 68);
  const takerSlot = resolveSlotIndex(
    atkClub,
    atkAnchors,
    atkEntities,
    queuedEvent?.event.playerId,
    'mid',
    0.5
  );
  const wallX = spotX + dir * 9.5;
  const wallCenterY = lerp(spotY, 50, 0.35);

  atkEntities[0].x = atkTeam === 'home' ? 10 : 90;
  atkEntities[0].y = 50;
  defEntities[0].x = atkTeam === 'home' ? 97 : 3;
  defEntities[0].y = spotY < 50 ? 54 : 46;
  defEntities[0].facing = -dir as 1 | -1;

  // 4-man wall (defenders 1..4)
  for (let w = 0; w < 4; w++) {
    const idx = w + 1;
    if (defEntities[idx]) {
      defEntities[idx].x = wallX;
      defEntities[idx].y = wallCenterY - 4.5 + w * 3.0;
      defEntities[idx].facing = -dir as 1 | -1;
    }
  }
  for (let i = 5; i < 11; i++) {
    defEntities[i].x = atkTeam === 'home' ? 84 + (i % 2) * 4 : 16 - (i % 2) * 4;
    defEntities[i].y = 26 + ((i - 5) * 9.5);
    defEntities[i].facing = -dir as 1 | -1;
  }
  for (let i = 1; i < 11; i++) {
    if (i === takerSlot) {
      atkEntities[i].x = spotX - dir * 4.2;
      atkEntities[i].y = spotY;
      atkEntities[i].facing = dir;
    } else {
      atkEntities[i].x =
        i > 6
          ? atkTeam === 'home'
            ? 82 + (i % 2) * 3
            : 18 - (i % 2) * 3
          : atkTeam === 'home'
            ? 56 + (i % 3) * 4
            : 44 - (i % 3) * 4;
      atkEntities[i].y = 24 + ((i * 13) % 52);
      atkEntities[i].facing = dir;
    }
  }
  // Ensure defClub ref used to silence unused var
  void defClub;

  sim.ball.mode = 'CARRIED';
  sim.ball.x = spotX;
  sim.ball.y = spotY;
  sim.ball.z = 0;
  sim.ball.vx = 0;
  sim.ball.vy = 0;
  sim.ball.vz = 0;
  sim.ball.carrier = { team: atkTeam, slotIdx: takerSlot };
  sim.referee.x = spotX - dir * 5;
  sim.referee.y = spotY < 50 ? spotY + 14 : spotY - 14;
  sim.referee.facing = dir;
  sim.camZoom = 1.2;
  sim.camFocusX = atkTeam === 'home' ? 82 : 18;
  sim.camFocusY = spotY;
}

/**
 * Initializes the single persistent `MatchSimState` once per match (`matchKey`).
 * If entering a live Classic match mid-game (`initialMatchSec > 0`), silently
 * advances `nextEventIndex` / `consumedIds` / `revealedIds` past already-elapsed
 * events without firing any sounds or replaying past plays!
 */
export function createInitialMatchSimState(params: {
  matchKey: string;
  homeClub: Club;
  awayClub: Club;
  homePlayers: Player[];
  awayPlayers: Player[];
  homeLineupIds?: (string | null)[];
  awayLineupIds?: (string | null)[];
  timeline: VisualMatchEvent[];
  isArcade: boolean;
  matchDurationSec: number;
  initialMatchSec?: number;
}): MatchSimState {
  const {
    matchKey,
    homeClub,
    awayClub,
    homePlayers,
    awayPlayers,
    homeLineupIds,
    awayLineupIds,
    timeline,
    isArcade,
    matchDurationSec,
    initialMatchSec = 0,
  } = params;

  const homeAnchors =
    PITCH_ANCHORS_100[homeClub.tactics.formation] ?? PITCH_ANCHORS_100['4-3-3'];
  const awayAnchors =
    PITCH_ANCHORS_100[awayClub.tactics.formation] ?? PITCH_ANCHORS_100['4-4-2'];

  const homeMap = new Map(homePlayers.map((p) => [p.id, p]));
  const awayMap = new Map(awayPlayers.map((p) => [p.id, p]));

  const home: SimPlayerEntity[] = homeAnchors.map((a, idx) => {
    const id = homeLineupIds?.[idx] ?? homeClub.tactics.starterIds[idx];
    const p = id ? homeMap.get(id) : undefined;
    return {
      team: 'home',
      slotIdx: idx,
      x: a.x,
      y: a.y,
      vx: 0,
      vy: 0,
      facing: 1,
      animPhase: idx * 0.7,
      variant: getPlayerVisualVariant(p?.avatarSeed ?? `h_${homeClub.id}_${idx}`),
      surname: formatPitchSurname(p, `${homeClub.shortName} ${idx + 1}`),
      forcedPose: null,
      poseTimer: 0,
      active: homeLineupIds ? homeLineupIds[idx] !== null : true,
    };
  });

  const away: SimPlayerEntity[] = awayAnchors.map((a, idx) => {
    const id = awayLineupIds?.[idx] ?? awayClub.tactics.starterIds[idx];
    const p = id ? awayMap.get(id) : undefined;
    return {
      team: 'away',
      slotIdx: idx,
      x: 100 - a.x,
      y: 100 - a.y,
      vx: 0,
      vy: 0,
      facing: -1,
      animPhase: idx * 0.9,
      variant: getPlayerVisualVariant(p?.avatarSeed ?? `a_${awayClub.id}_${idx}`),
      surname: formatPitchSurname(p, `${awayClub.shortName} ${idx + 1}`),
      forcedPose: null,
      poseTimer: 0,
      active: awayLineupIds ? awayLineupIds[idx] !== null : true,
    };
  });

  const eventQueue = buildEventQueue(timeline, matchDurationSec);
  const consumedIds = new Set<string>();
  const revealedIds = new Set<string>();

  // Silently advance past already-elapsed events if joining a live match mid-game
  let nextEventIndex = 0;
  let halftimeDone = false;
  let fulltimeDone = false;
  const clampedInitSec = clamp(initialMatchSec, 0, matchDurationSec);

  if (clampedInitSec > 1.5) {
    // Mark all timeline events strictly before initialMatchSec as revealed & consumed silently
    for (let i = 0; i < timeline.length; i++) {
      const evSec = (timeline[i].minute / TOTAL_MATCH_MINUTES) * matchDurationSec;
      if (evSec <= clampedInitSec) {
        revealedIds.add(getVisualEventId(timeline[i], i));
      }
    }
    while (
      nextEventIndex < eventQueue.length &&
      eventQueue[nextEventIndex].triggerSec <= clampedInitSec
    ) {
      const skipped = eventQueue[nextEventIndex];
      consumedIds.add(skipped.id);
      revealedIds.add(skipped.id);
      if (skipped.category === 'halftime') halftimeDone = true;
      if (skipped.category === 'fulltime') fulltimeDone = true;
      nextEventIndex++;
    }
  } else {
    // Reveal minute 0 kickoff text immediately
    for (let i = 0; i < timeline.length; i++) {
      if (timeline[i].kind === 'kickoff' && timeline[i].minute <= 1) {
        revealedIds.add(getVisualEventId(timeline[i], i));
      }
    }
  }

  const mentalityVal = (club: Club, dir: 1 | -1) =>
    club.tactics.mentality === 'offensive'
      ? 5.0 * dir
      : club.tactics.mentality === 'defensive'
        ? -5.0 * dir
        : 0;

  const sim: MatchSimState = {
    matchKey,
    isArcade,
    matchDurationSec,
    matchSec: clampedInitSec,
    simTimeSec: 0,
    phase: fulltimeDone
      ? 'FULLTIME'
      : clampedInitSec > 1.5
        ? 'LIVE_POSSESSION'
        : 'SET_PIECE_EXECUTE',
    possessionTeam: 'home',
    dribbleTimer: 1.3,
    dribbleDirX: 1,
    dribbleDirY: 0,
    tackleCooldown: 0.6,
    homeClub,
    awayClub,
    home,
    away,
    homeAnchors,
    awayAnchors,
    homeMentalityBias: mentalityVal(homeClub, 1),
    awayMentalityBias: mentalityVal(awayClub, -1),
    referee: {
      x: 48,
      y: 36,
      vx: 0,
      vy: 0,
      facing: 1,
      animPhase: 0,
      mode: 'run',
      cardTimer: 0,
    },
    ball: {
      mode: 'CARRIED',
      x: 50,
      y: 50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rot: 0,
      carrier: { team: 'home', slotIdx: 9 },
      passer: null,
      passTarget: null,
      passElapsed: 0,
      passDuration: 0.5,
      passStartX: 50,
      passStartY: 50,
      passPeakZ: 0.5,
      shotElapsed: 0,
      shotDuration: 0.5,
      shotStartX: 50,
      shotStartY: 50,
      shotEndX: 100,
      shotEndY: 50,
      shotPeakZ: 4,
      shotOutcome: null,
      shotGoalSide: null,
      looseGraceTimer: 0,
      gkHoldTimer: 0,
      gkHoldTeam: null,
    },
    eventQueue,
    nextEventIndex,
    consumedIds,
    revealedIds,
    activeEvent: null,
    setPieceCut: null,
    cutFadeAlpha: 0,
    goalBulge: null,
    crowdFlashIntensity: 0,
    shakeTimer: 0,
    shakeAmp: 0,
    camZoom: 1.0,
    camFocusX: 50,
    camFocusY: 50,
    finalQuarterDwellSec: 0,
    pressingSlot: null,
    rngState: hashString(matchKey),
    halftimeDone,
    fulltimeDone,
    peakLiveSpeed: 0,
  };

  if (clampedInitSec <= 1.5) {
    // Start cleanly in kickoff formation at center spot
    snapFormationForSetPiece(sim, 'kickoff', 'home', null);
    sim.setPieceCut = {
      kind: 'kickoff',
      atkTeam: 'home',
      elapsed: SET_PIECE_CUT_DURATION_SEC,
      duration: SET_PIECE_CUT_DURATION_SEC,
      snapped: true,
      queuedEvent: null,
    };
    sim.phase = 'SET_PIECE_EXECUTE';
    sim.dribbleTimer = 0.45;
  } else {
    // Joined mid-game: give ball to a midfielder naturally in live play
    const midSlot = resolveSlotIndex(homeClub, homeAnchors, home, undefined, 'mid', 0.5);
    sim.ball.carrier = { team: 'home', slotIdx: midSlot };
    sim.ball.x = home[midSlot].x + 1.4;
    sim.ball.y = home[midSlot].y;
    sim.dribbleTimer = 1.1;
  }

  return sim;
}

/**
 * Initiates a clean 220ms broadcast TV-cut fade into a center-spot kickoff
 * right after a Goal Overlay or Halftime Overlay closes.
 */
export function triggerPostOverlayKickoff(
  sim: MatchSimState,
  kickoffTeam: 'home' | 'away'
): void {
  if (sim.phase === 'FULLTIME') return;
  sim.activeEvent = null;
  sim.goalBulge = null;
  sim.phase = 'SET_PIECE_CUT';
  sim.setPieceCut = {
    kind: 'kickoff',
    atkTeam: kickoffTeam,
    elapsed: 0,
    duration: SET_PIECE_CUT_DURATION_SEC,
    snapped: false,
    queuedEvent: null,
  };
  sim.cutFadeAlpha = 0;
}

function launchPhysicalPass(
  sim: MatchSimState,
  from: { team: 'home' | 'away'; slotIdx: number },
  to: { team: 'home' | 'away'; slotIdx: number },
  speedUnitsPerSec: number,
  loftScale = 1.0,
  sounds?: MatchSfxKey[]
): void {
  const passer = getEntity(sim, from);
  const recv = getEntity(sim, to);
  if (!passer || !recv) return;

  const dist = Math.hypot(recv.x - passer.x, recv.y - passer.y);
  const spd = clamp(speedUnitsPerSec, 28, 44);
  const dur = clamp(dist / spd, 0.24, 1.35);

  passer.forcedPose = 'kick';
  passer.poseTimer = 0.24;
  passer.facing = recv.x >= passer.x ? 1 : -1;

  const isLongOrSwitch = dist > 26 || Math.abs(recv.y - passer.y) > 28;
  sim.ball.mode = 'PASS_FLIGHT';
  sim.ball.carrier = null;
  sim.ball.passer = { ...from };
  sim.ball.passTarget = { ...to };
  sim.ball.passStartX = sim.ball.x;
  sim.ball.passStartY = sim.ball.y;
  sim.ball.passElapsed = 0;
  sim.ball.passDuration = dur;
  sim.ball.passPeakZ = isLongOrSwitch ? Math.min(13, (dist * 0.22) * loftScale) : 0.75 * loftScale;

  if (sounds && dist > 16) {
    sounds.push('kick');
  }
}

function launchPhysicalShot(
  sim: MatchSimState,
  shooterRef: { team: 'home' | 'away'; slotIdx: number },
  endX: number,
  endY: number,
  peakZ: number,
  outcome: NonNullable<BallPhysicsState['shotOutcome']>,
  goalSide: 'left' | 'right',
  sounds: MatchSfxKey[]
): void {
  const shooter = getEntity(sim, shooterRef);
  if (shooter) {
    shooter.forcedPose = 'kick';
    shooter.poseTimer = 0.28;
    shooter.facing = endX >= shooter.x ? 1 : -1;
  }

  const dist = Math.hypot(endX - sim.ball.x, endY - sim.ball.y);
  const shotSpeed = outcome === 'goal' ? 54 : 50;
  const dur = clamp(dist / shotSpeed, 0.26, 0.85);

  sim.ball.mode = 'SHOT_FLIGHT';
  sim.ball.carrier = null;
  sim.ball.passTarget = null;
  sim.ball.passer = { ...shooterRef };
  sim.ball.shotStartX = sim.ball.x;
  sim.ball.shotStartY = sim.ball.y;
  sim.ball.shotEndX = endX;
  sim.ball.shotEndY = endY;
  sim.ball.shotElapsed = 0;
  sim.ball.shotDuration = dur;
  sim.ball.shotPeakZ = peakZ;
  sim.ball.shotOutcome = outcome;
  sim.ball.shotGoalSide = goalSide;

  sounds.push('kick');
}

function pickBestPassReceiver(
  sim: MatchSimState,
  team: 'home' | 'away',
  carrierSlot: number
): number {
  const entities = getTeamEntities(sim, team);
  const dir: 1 | -1 = team === 'home' ? 1 : -1;
  const carrier = entities[carrierSlot];
  let bestSlot = -1;
  let bestScore = -Infinity;

  for (let i = 1; i < entities.length; i++) {
    if (i === carrierSlot || !entities[i].active) continue;
    const cand = entities[i];
    const dist = Math.hypot(cand.x - carrier.x, cand.y - carrier.y);
    if (dist < 7 || dist > 46) continue;

    // Prefer progressive forward / diagonal passes at comfortable passing distances (14..32 u)
    const forwardGain = (cand.x - carrier.x) * dir;
    const distScore = 1 - Math.abs(dist - 22) / 28;
    const noise = (nextRand(sim) - 0.5) * 1.1;
    const score = distScore * 2.0 + clamp(forwardGain / 25, -0.6, 1.3) + noise;
    if (score > bestScore) {
      bestScore = score;
      bestSlot = i;
    }
  }

  if (bestSlot >= 0) return bestSlot;
  for (let i = 1; i < entities.length; i++) {
    if (i !== carrierSlot && entities[i].active) return i;
  }
  return 0;
}

function computeAntiOverlapVectors(
  home: SimPlayerEntity[],
  away: SimPlayerEntity[]
): { homeSep: { x: number; y: number }[]; awaySep: { x: number; y: number }[] } {
  const homeSep = home.map(() => ({ x: 0, y: 0 }));
  const awaySep = away.map(() => ({ x: 0, y: 0 }));

  const refs: { ent: SimPlayerEntity; out: { x: number; y: number } }[] = [];
  for (let i = 0; i < home.length; i++) {
    if (home[i].active) refs.push({ ent: home[i], out: homeSep[i] });
  }
  for (let i = 0; i < away.length; i++) {
    if (away[i].active) refs.push({ ent: away[i], out: awaySep[i] });
  }

  const minSep = 4.0;
  for (let i = 0; i < refs.length; i++) {
    for (let j = i + 1; j < refs.length; j++) {
      const a = refs[i].ent;
      const b = refs[j].ent;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.001 && dist < minSep) {
        const strength = ((minSep - dist) / minSep) * 7.5;
        const nx = dx / dist;
        const ny = dy / dist;
        refs[i].out.x -= nx * strength;
        refs[i].out.y -= ny * strength;
        refs[j].out.x += nx * strength;
        refs[j].out.y += ny * strength;
      }
    }
  }
  return { homeSep, awaySep };
}

/**
 * Strictly speed- and acceleration-clamped kinematics.
 * Guarantees NO player can ever exceed `maxSpeed` or teleport in live play!
 */
function steerEntityKinematic(
  ent: SimPlayerEntity,
  targetX: number,
  targetY: number,
  maxSpeed: number,
  maxAccel: number,
  sepX: number,
  sepY: number,
  dt: number,
  forcedFacing?: 1 | -1
): number {
  const tx = clamp(targetX, 2.2, 97.8);
  const ty = clamp(targetY, 5.0, 95.0);
  const dx = tx - ent.x;
  const dy = ty - ent.y;
  const dist = Math.hypot(dx, dy);

  let desVx = 0;
  let desVy = 0;
  if (dist > 0.25) {
    // Smooth arrival deceleration within 4.2 units so players stop naturally with weight
    const arrivalSpeed = dist < 4.2 ? maxSpeed * (dist / 4.2) : maxSpeed;
    desVx = (dx / dist) * arrivalSpeed;
    desVy = (dy / dist) * arrivalSpeed;
  }

  // Add soft anti-overlap separation BEFORE clamping to maxSpeed
  desVx += sepX;
  desVy += sepY;
  const desMag = Math.hypot(desVx, desVy);
  if (desMag > maxSpeed) {
    desVx = (desVx / desMag) * maxSpeed;
    desVy = (desVy / desMag) * maxSpeed;
  }

  // Smooth inertia: steer current velocity toward desired velocity bounded by maxAccel
  const dvx = desVx - ent.vx;
  const dvy = desVy - ent.vy;
  const dvMag = Math.hypot(dvx, dvy);
  const maxDv = maxAccel * dt;
  if (dvMag > maxDv && dvMag > 0.0001) {
    ent.vx += (dvx / dvMag) * maxDv;
    ent.vy += (dvy / dvMag) * maxDv;
  } else {
    ent.vx = desVx;
    ent.vy = desVy;
  }

  // Final hard speed clamp (mathematical guarantee: zero flying!)
  const finalSpeed = Math.hypot(ent.vx, ent.vy);
  if (finalSpeed > maxSpeed && finalSpeed > 0.0001) {
    ent.vx = (ent.vx / finalSpeed) * maxSpeed;
    ent.vy = (ent.vy / finalSpeed) * maxSpeed;
  }

  ent.x = clamp(ent.x + ent.vx * dt, 2.2, 97.8);
  ent.y = clamp(ent.y + ent.vy * dt, 5.0, 95.0);

  if (ent.poseTimer > 0) {
    ent.poseTimer = Math.max(0, ent.poseTimer - dt);
    if (ent.poseTimer <= 0) ent.forcedPose = null;
  }

  const actualSpeed = Math.hypot(ent.vx, ent.vy);
  if (forcedFacing) {
    ent.facing = forcedFacing;
  } else if (Math.abs(ent.vx) > 1.5) {
    ent.facing = ent.vx > 0 ? 1 : -1;
  }

  if (actualSpeed >= 1.8) {
    ent.animPhase += actualSpeed * dt * 0.62;
  }

  return actualSpeed;
}

function beginQueuedEvent(
  sim: MatchSimState,
  queued: MatchSimQueuedEvent,
  outputs: MatchSimStepOutputs
): MatchSimPhase {
  const ev = queued.event;

  if (queued.category === 'halftime') {
    sim.halftimeDone = true;
    sim.revealedIds.add(queued.id);
    outputs.revealedEventIds.push(queued.id);
    outputs.sounds.push('whistle-start');
    outputs.halftimeOverlayEvent = ev;
    sim.phase = 'HALFTIME_WAIT';
    return sim.phase;
  }

  if (queued.category === 'fulltime') {
    sim.fulltimeDone = true;
    sim.revealedIds.add(queued.id);
    outputs.revealedEventIds.push(queued.id);
    outputs.sounds.push('whistle-fulltime');
    outputs.fulltimeReached = true;
    sim.phase = 'FULLTIME';
    sim.crowdFlashIntensity = 0.45;
    return sim.phase;
  }

  const atkTeam: 'home' | 'away' = ev.team === 'away' ? 'away' : 'home';
  const defTeam: 'home' | 'away' = atkTeam === 'home' ? 'away' : 'home';
  const atkClub = atkTeam === 'home' ? sim.homeClub : sim.awayClub;
  const defClub = defTeam === 'home' ? sim.homeClub : sim.awayClub;
  const atkEntities = getTeamEntities(sim, atkTeam);
  const defEntities = getTeamEntities(sim, defTeam);
  const atkAnchors = getTeamAnchors(sim, atkTeam);
  const defAnchors = getTeamAnchors(sim, defTeam);

  const actorSlot = resolveSlotIndex(
    atkClub,
    atkAnchors,
    atkEntities,
    ev.playerId,
    queued.category === 'foul_card' ? 'def' : 'fwd',
    nextRand(sim)
  );
  let assistSlot = resolveSlotIndex(
    atkClub,
    atkAnchors,
    atkEntities,
    ev.assistPlayerId,
    'mid',
    nextRand(sim)
  );
  if (assistSlot === actorSlot) {
    assistSlot = resolveSlotIndex(atkClub, atkAnchors, atkEntities, undefined, 'mid', nextRand(sim));
  }
  const defSlot = resolveSlotIndex(defClub, defAnchors, defEntities, undefined, 'def', nextRand(sim));

  // Set pieces use a clean 220ms broadcast TV-cut fade!
  if (queued.isSetPiece) {
    const cutKind: SetPieceCutContext['kind'] =
      queued.category === 'penalty'
        ? 'penalty'
        : queued.category === 'corner'
          ? 'corner'
          : queued.category === 'free_kick'
            ? 'free_kick'
            : 'kickoff';

    sim.activeEvent = {
      queued,
      atkTeam,
      defTeam,
      actorSlot,
      assistSlot,
      defSlot,
      stage: 'set_piece_runup',
      stageTimer: 0,
      totalElapsed: 0,
      passesChained: 0,
      impactFired: false,
      overlayFired: false,
      pocketX: atkTeam === 'home' ? 86 : 14,
      pocketY: 42 + nextRand(sim) * 16,
      shotTargetY: nextRand(sim) < 0.5 ? 43 : 57,
      setPieceSpotX: atkTeam === 'home' ? 73 : 27,
      setPieceSpotY: clamp((ev.ballY ?? 0.5) * 100, 32, 68),
      isCatchSave: nextRand(sim) < 0.4,
      celebTargetX: atkTeam === 'home' ? 91 : 9,
      celebTargetY: nextRand(sim) < 0.5 ? 16 : 84,
    };
    sim.phase = 'SET_PIECE_CUT';
    sim.setPieceCut = {
      kind: cutKind,
      atkTeam,
      elapsed: 0,
      duration: SET_PIECE_CUT_DURATION_SEC,
      snapped: false,
      queuedEvent: queued,
    };
    sim.cutFadeAlpha = 0;
    return sim.phase;
  }

  // Open-play event (goal / save / woodwork / miss / foul_card / injury_sub)
  // NEVER teleports! Starts from CURRENT ball & player coordinates.
  const isFoulOrSub = queued.category === 'foul_card' || queued.category === 'injury_sub';
  const hasBall = sim.possessionTeam === atkTeam && sim.ball.mode !== 'LOOSE';
  const pocketX =
    atkTeam === 'home'
      ? 78 + nextRand(sim) * 10
      : 12 + nextRand(sim) * 10;
  const pocketY = 30 + nextRand(sim) * 40;

  sim.activeEvent = {
    queued,
    atkTeam,
    defTeam,
    actorSlot,
    assistSlot,
    defSlot,
    stage: isFoulOrSub
      ? 'foul_approach'
      : hasBall
        ? sim.ball.carrier?.team === atkTeam && sim.ball.carrier.slotIdx === actorSlot
          ? 'actor_dribble'
          : 'pass_to_assist'
        : 'steal',
    stageTimer: 0,
    totalElapsed: 0,
    passesChained: 0,
    impactFired: false,
    overlayFired: false,
    pocketX,
    pocketY,
    shotTargetY: 43 + nextRand(sim) * 14,
    setPieceSpotX: sim.ball.x,
    setPieceSpotY: sim.ball.y,
    isCatchSave: nextRand(sim) < 0.38,
    celebTargetX: atkTeam === 'home' ? 92 : 8,
    celebTargetY: pocketY < 50 ? 15 : 85,
  };
  sim.phase = 'EVENT_BUILDUP';
  return sim.phase;
}

function resolveShotImpact(sim: MatchSimState, outputs: MatchSimStepOutputs): void {
  const ctx = sim.activeEvent;
  const b = sim.ball;
  const outcome = b.shotOutcome;
  const goalSide = b.shotGoalSide ?? (ctx?.atkTeam === 'home' ? 'right' : 'left');
  const dir: 1 | -1 = goalSide === 'right' ? 1 : -1;

  if (ctx && !ctx.impactFired) {
    ctx.impactFired = true;
    sim.revealedIds.add(ctx.queued.id);
    outputs.revealedEventIds.push(ctx.queued.id);
  }

  const defTeam: 'home' | 'away' = goalSide === 'right' ? 'away' : 'home';
  const defGk = getTeamEntities(sim, defTeam)[0];

  if (outcome === 'goal') {
    b.mode = 'LOOSE';
    b.x = goalSide === 'right' ? 102.3 : -2.3;
    b.y = b.shotEndY;
    b.z = 1.6;
    b.vx = 0;
    b.vy = 0;
    b.vz = 0;
    b.looseGraceTimer = 99; // Keep inside net until overlay!
    sim.goalBulge = { side: goalSide, intensity: 1.0, impactY: b.shotEndY };
    sim.crowdFlashIntensity = 1.0;
    sim.shakeTimer = 0.28;
    sim.shakeAmp = 3.4;
    outputs.sounds.push('goal-roar');
    if (defGk) {
      defGk.forcedPose = 'gk_dive';
      defGk.poseTimer = 1.4;
    }
    if (ctx) {
      const scorer = getTeamEntities(sim, ctx.atkTeam)[ctx.actorSlot];
      const assister = getTeamEntities(sim, ctx.atkTeam)[ctx.assistSlot];
      if (scorer) {
        scorer.forcedPose = 'celebrate';
        scorer.poseTimer = 1.6;
      }
      if (assister && ctx.assistSlot !== ctx.actorSlot) {
        assister.forcedPose = 'celebrate';
        assister.poseTimer = 1.5;
      }
      ctx.stage = 'resolve';
      ctx.stageTimer = 0;
    }
    sim.phase = 'EVENT_RESOLUTION';
    return;
  }

  if (outcome === 'save_catch') {
    b.mode = 'HELD_BY_GK';
    b.x = defGk ? defGk.x : b.shotEndX;
    b.y = defGk ? defGk.y : b.shotEndY;
    b.z = 2;
    b.vx = 0;
    b.vy = 0;
    b.vz = 0;
    b.gkHoldTeam = defTeam;
    b.gkHoldTimer = 0.65;
    sim.possessionTeam = defTeam;
    sim.crowdFlashIntensity = 0.42;
    outputs.sounds.push('save');
    if (defGk) {
      defGk.forcedPose = 'gk_catch';
      defGk.poseTimer = 0.85;
    }
    if (ctx) {
      ctx.stage = 'resolve';
      ctx.stageTimer = 0;
    }
    sim.phase = 'EVENT_RESOLUTION';
    return;
  }

  if (outcome === 'save_dive') {
    b.mode = 'LOOSE';
    b.x = b.shotEndX;
    b.y = b.shotEndY;
    b.z = 2.5;
    b.vx = -dir * 16;
    b.vy = (b.shotEndY < 50 ? -1 : 1) * 14;
    b.vz = 8;
    b.looseGraceTimer = 0.25;
    sim.possessionTeam = defTeam;
    sim.crowdFlashIntensity = 0.48;
    outputs.sounds.push('save');
    if (defGk) {
      defGk.forcedPose = 'gk_dive';
      defGk.poseTimer = 0.75;
    }
    if (ctx) {
      ctx.stage = 'resolve';
      ctx.stageTimer = 0;
    }
    sim.phase = 'EVENT_RESOLUTION';
    return;
  }

  if (outcome === 'woodwork') {
    b.mode = 'LOOSE';
    b.x = goalSide === 'right' ? 99.2 : 0.8;
    b.y = b.shotEndY;
    b.z = 5.0;
    b.vx = -dir * 19;
    b.vy = (b.shotEndY < 50 ? 1 : -1) * 11;
    b.vz = 11;
    b.looseGraceTimer = 0.25;
    sim.shakeTimer = 0.24;
    sim.shakeAmp = 2.8;
    sim.crowdFlashIntensity = 0.55;
    outputs.sounds.push('woodwork');
    if (defGk) {
      defGk.forcedPose = 'gk_dive';
      defGk.poseTimer = 0.65;
    }
    if (ctx) {
      ctx.stage = 'resolve';
      ctx.stageTimer = 0;
    }
    sim.phase = 'EVENT_RESOLUTION';
    return;
  }

  // Miss (sails just wide past goal line)
  b.mode = 'LOOSE';
  b.x = goalSide === 'right' ? 101.8 : -1.8;
  b.y = b.shotEndY;
  b.z = 1.2;
  b.vx = dir * 2.5;
  b.vy = 0;
  b.vz = 0;
  b.looseGraceTimer = 2.0;
  if (defGk) {
    defGk.forcedPose = 'gk_dive';
    defGk.poseTimer = 0.55;
  }
  if (ctx) {
    ctx.stage = 'resolve';
    ctx.stageTimer = 0;
  }
  sim.phase = 'EVENT_RESOLUTION';
}

/**
 * Advances the entire 2.5D football simulation by `rawDt` seconds.
 * Pure deterministic update on `sim`; returns one-shot sounds, revealed event IDs,
 * and overlay triggers.
 */
export function stepMatchSimulation(
  sim: MatchSimState,
  rawDt: number,
  inputs: MatchSimStepInputs
): MatchSimStepOutputs {
  const outputs: MatchSimStepOutputs = {
    sounds: [],
    revealedEventIds: [],
    goalOverlayEvent: null,
    halftimeOverlayEvent: null,
    fulltimeReached: false,
    holdMatchClock: false,
  };

  // Sync active slots (expulsions / injury subs) without ever resetting positions
  if (inputs.homeActiveSlots && inputs.homeActiveSlots.length === 11) {
    for (let i = 0; i < 11; i++) sim.home[i].active = inputs.homeActiveSlots[i];
  }
  if (inputs.awayActiveSlots && inputs.awayActiveSlots.length === 11) {
    for (let i = 0; i < 11; i++) sim.away[i].active = inputs.awayActiveSlots[i];
  }

  const dt = Math.min(0.05, Math.max(0.001, rawDt));
  if (inputs.isPaused || sim.phase === 'FULLTIME' || sim.phase === 'HALFTIME_WAIT') {
    return outputs;
  }

  sim.simTimeSec += dt;
  if (sim.tackleCooldown > 0) sim.tackleCooldown = Math.max(0, sim.tackleCooldown - dt);
  if (sim.shakeTimer > 0) sim.shakeTimer = Math.max(0, sim.shakeTimer - dt);
  if (sim.crowdFlashIntensity > 0) {
    sim.crowdFlashIntensity = Math.max(0, sim.crowdFlashIntensity - dt * 0.75);
  }
  if (sim.goalBulge) {
    sim.goalBulge.intensity = Math.max(0, sim.goalBulge.intensity - dt * 0.45);
    if (sim.goalBulge.intensity <= 0.02) sim.goalBulge = null;
  }

  // Hold match clock cleanly while a Goal is in climax/resolution so the celebration never cuts off
  const isGoalSequenceActive =
    sim.activeEvent !== null &&
    (sim.activeEvent.queued.category === 'goal' ||
      sim.activeEvent.queued.event.kind === 'penalty_goal');
  outputs.holdMatchClock = isGoalSequenceActive;

  if (!isGoalSequenceActive) {
    sim.matchSec = Math.max(sim.matchSec, Math.min(sim.matchDurationSec, inputs.targetMatchSec));
  }

  // ---------------------------------------------------------------------------
  // PHASE A: 220ms BROADCAST TV-CUT FADE FOR SET PIECES
  // ---------------------------------------------------------------------------
  if (sim.phase === 'SET_PIECE_CUT' && sim.setPieceCut) {
    const cut = sim.setPieceCut;
    cut.elapsed += dt;
    const half = cut.duration * 0.5;
    if (cut.elapsed < half) {
      sim.cutFadeAlpha = clamp((cut.elapsed / half) * 0.88, 0, 0.88);
    } else {
      if (!cut.snapped) {
        cut.snapped = true;
        snapFormationForSetPiece(sim, cut.kind, cut.atkTeam, cut.queuedEvent);
      }
      sim.cutFadeAlpha = clamp(((cut.duration - cut.elapsed) / half) * 0.88, 0, 0.88);
    }
    if (cut.elapsed >= cut.duration) {
      sim.cutFadeAlpha = 0;
      sim.phase = 'SET_PIECE_EXECUTE';
      sim.dribbleTimer = 0.45;
      if (sim.activeEvent) {
        sim.activeEvent.stage = 'set_piece_runup';
        sim.activeEvent.stageTimer = 0;
      }
    }
    return outputs;
  }

  // ---------------------------------------------------------------------------
  // DEQUEUE NEXT IMMUTABLE EVENT FROM MONOTONIC `eventQueue` (ZERO REPEATS!)
  // ---------------------------------------------------------------------------
  if (sim.phase === 'LIVE_POSSESSION') {
    if (sim.nextEventIndex < sim.eventQueue.length) {
      const nextEv = sim.eventQueue[sim.nextEventIndex];
      const startWindowSec = nextEv.triggerSec - nextEv.buildupLeadSec;
      if (sim.matchSec >= startWindowSec) {
        sim.nextEventIndex++;
        if (!sim.consumedIds.has(nextEv.id)) {
          sim.consumedIds.add(nextEv.id);
          const nextPhase = beginQueuedEvent(sim, nextEv, outputs);
          if (
            nextPhase === 'SET_PIECE_CUT' ||
            nextPhase === 'HALFTIME_WAIT' ||
            nextPhase === 'FULLTIME'
          ) {
            return outputs;
          }
        }
      }
    } else if (sim.matchSec >= sim.matchDurationSec && !sim.fulltimeDone) {
      sim.fulltimeDone = true;
      sim.phase = 'FULLTIME';
      outputs.fulltimeReached = true;
      outputs.sounds.push('whistle-fulltime');
      return outputs;
    }
  }

  // ---------------------------------------------------------------------------
  // PHASE B: UPDATE PHYSICAL BALL
  // ---------------------------------------------------------------------------
  const b = sim.ball;
  let ballJustArrived = false;
  let shotJustHit = false;

  if (b.mode === 'CARRIED' && b.carrier) {
    const cEnt = getEntity(sim, b.carrier);
    if (cEnt && cEnt.active) {
      const targetBx = clamp(cEnt.x + cEnt.facing * 1.35, 1.5, 98.5);
      const targetBy = clamp(cEnt.y + 0.35, 3, 97);
      const prevBx = b.x;
      const prevBy = b.y;
      b.x = lerp(b.x, targetBx, Math.min(1, dt * 18));
      b.y = lerp(b.y, targetBy, Math.min(1, dt * 18));
      b.z = 0;
      b.rot += Math.hypot(b.x - prevBx, b.y - prevBy) * 0.45;
    } else {
      b.mode = 'LOOSE';
      b.carrier = null;
    }
  } else if (b.mode === 'PASS_FLIGHT' && b.passTarget) {
    b.passElapsed += dt;
    const recv = getEntity(sim, b.passTarget);
    const endX = recv ? recv.x : b.x;
    const endY = recv ? recv.y : b.y;
    const p = clamp(b.passElapsed / Math.max(0.08, b.passDuration), 0, 1);
    const prevBx = b.x;
    const prevBy = b.y;
    b.x = lerp(b.passStartX, endX, p);
    b.y = lerp(b.passStartY, endY, p);
    b.z = Math.sin(p * Math.PI) * b.passPeakZ;
    b.rot += Math.hypot(b.x - prevBx, b.y - prevBy) * 0.55;

    // Interception check during live possession only (not during scripted buildup)
    if (sim.phase === 'LIVE_POSSESSION' && p > 0.25 && p < 0.78 && b.z < 3.0) {
      const oppTeam: 'home' | 'away' = b.passTarget.team === 'home' ? 'away' : 'home';
      const oppList = getTeamEntities(sim, oppTeam);
      for (let i = 1; i < oppList.length; i++) {
        if (!oppList[i].active) continue;
        if (Math.hypot(oppList[i].x - b.x, oppList[i].y - b.y) < 2.15) {
          b.mode = 'CARRIED';
          b.carrier = { team: oppTeam, slotIdx: i };
          b.passTarget = null;
          b.z = 0;
          sim.possessionTeam = oppTeam;
          sim.dribbleTimer = 0.95 + nextRand(sim) * 0.9;
          sim.tackleCooldown = 0.7;
          ballJustArrived = true;
          break;
        }
      }
    }

    if (!ballJustArrived && b.passTarget && (p >= 1 || (recv && Math.hypot(recv.x - b.x, recv.y - b.y) < 2.2 && p > 0.55))) {
      const arrivedTarget = { team: b.passTarget.team, slotIdx: b.passTarget.slotIdx };
      b.mode = 'CARRIED';
      b.carrier = arrivedTarget;
      b.passTarget = null;
      b.z = 0;
      sim.possessionTeam = arrivedTarget.team;
      sim.dribbleTimer = 0.9 + nextRand(sim) * 1.1;
      const dir: 1 | -1 = arrivedTarget.team === 'home' ? 1 : -1;
      sim.dribbleDirX = dir * (0.75 + nextRand(sim) * 0.25);
      sim.dribbleDirY = (nextRand(sim) - 0.5) * 0.9;
      ballJustArrived = true;
    }
  } else if (b.mode === 'SHOT_FLIGHT') {
    b.shotElapsed += dt;
    const p = clamp(b.shotElapsed / Math.max(0.08, b.shotDuration), 0, 1);
    const prevBx = b.x;
    const prevBy = b.y;
    b.x = lerp(b.shotStartX, b.shotEndX, p);
    b.y = lerp(b.shotStartY, b.shotEndY, p);
    b.z = Math.sin(p * Math.PI) * b.shotPeakZ;
    b.rot += Math.hypot(b.x - prevBx, b.y - prevBy) * 0.72;
    if (p >= 1) {
      shotJustHit = true;
    }
  } else if (b.mode === 'LOOSE') {
    if (b.looseGraceTimer > 0) b.looseGraceTimer = Math.max(0, b.looseGraceTimer - dt);
    const prevBx = b.x;
    const prevBy = b.y;
    b.x = clamp(b.x + b.vx * dt, -3, 103);
    b.y = clamp(b.y + b.vy * dt, 2, 98);
    b.z += b.vz * dt;
    b.vz -= 48 * dt;
    if (b.z <= 0) {
      b.z = 0;
      if (Math.abs(b.vz) > 2.2) {
        b.vz = -b.vz * 0.48;
      } else {
        b.vz = 0;
      }
    }
    const drag = Math.exp(-2.6 * dt);
    b.vx *= drag;
    b.vy *= drag;
    b.rot += Math.hypot(b.x - prevBx, b.y - prevBy) * 0.5;

    // Pickup by nearest active player once grace timer ends
    if (b.looseGraceTimer <= 0 && b.z < 2.6 && b.x >= 0 && b.x <= 100) {
      let best: { team: 'home' | 'away'; slotIdx: number } | null = null;
      let bestD = 3.0;
      for (const team of ['home', 'away'] as const) {
        const list = getTeamEntities(sim, team);
        for (let i = 0; i < list.length; i++) {
          if (!list[i].active) continue;
          const d = Math.hypot(list[i].x - b.x, list[i].y - b.y);
          if (d < bestD) {
            bestD = d;
            best = { team, slotIdx: i };
          }
        }
      }
      if (best) {
        b.mode = 'CARRIED';
        b.carrier = best;
        b.vx = 0;
        b.vy = 0;
        b.vz = 0;
        b.z = 0;
        sim.possessionTeam = best.team;
        sim.dribbleTimer = 0.8 + nextRand(sim) * 0.8;
      }
    }
  } else if (b.mode === 'HELD_BY_GK' && b.gkHoldTeam) {
    const gk = getTeamEntities(sim, b.gkHoldTeam)[0];
    if (gk) {
      b.x = gk.x;
      b.y = gk.y;
      b.z = 2;
    }
    b.gkHoldTimer -= dt;
    if (b.gkHoldTimer <= 0) {
      const defTeam = b.gkHoldTeam;
      const targetSlot = pickBestPassReceiver(sim, defTeam, 0);
      b.gkHoldTeam = null;
      launchPhysicalPass(
        sim,
        { team: defTeam, slotIdx: 0 },
        { team: defTeam, slotIdx: targetSlot },
        33,
        1.1,
        outputs.sounds
      );
      if (sim.phase === 'EVENT_RESOLUTION') {
        sim.activeEvent = null;
        sim.phase = 'LIVE_POSSESSION';
      }
    }
  }

  if (shotJustHit) {
    resolveShotImpact(sim, outputs);
  }

  // ---------------------------------------------------------------------------
  // PHASE C: STATE MACHINE DECISIONS (POSSESSION, BUILDUP, CLIMAX, SET PIECES)
  // ---------------------------------------------------------------------------
  if (sim.phase === 'SET_PIECE_EXECUTE' && sim.setPieceCut) {
    const cut = sim.setPieceCut;
    const atkTeam = cut.atkTeam;
    const defTeam: 'home' | 'away' = atkTeam === 'home' ? 'away' : 'home';
    const dir: 1 | -1 = atkTeam === 'home' ? 1 : -1;

    if (cut.kind === 'kickoff') {
      sim.dribbleTimer -= dt;
      if (sim.dribbleTimer <= 0 && b.carrier) {
        const target = b.passTarget ?? {
          team: atkTeam,
          slotIdx: pickBestPassReceiver(sim, atkTeam, b.carrier.slotIdx),
        };
        outputs.sounds.push('whistle-start');
        launchPhysicalPass(sim, b.carrier, target, 32, 0.4);
        sim.setPieceCut = null;
        sim.phase = 'LIVE_POSSESSION';
      }
    } else if (cut.kind === 'goal_kick') {
      sim.dribbleTimer -= dt;
      if (sim.dribbleTimer <= 0) {
        const targetSlot = pickBestPassReceiver(sim, atkTeam, 0);
        launchPhysicalPass(
          sim,
          { team: atkTeam, slotIdx: 0 },
          { team: atkTeam, slotIdx: targetSlot },
          36,
          1.3,
          outputs.sounds
        );
        sim.setPieceCut = null;
        sim.phase = 'LIVE_POSSESSION';
      }
    } else if (sim.activeEvent) {
      const ctx = sim.activeEvent;
      ctx.stageTimer += dt;
      ctx.totalElapsed += dt;

      if (cut.kind === 'penalty') {
        const taker = getTeamEntities(sim, atkTeam)[ctx.actorSlot];
        const spotX = atkTeam === 'home' ? 88.5 : 11.5;
        if (ctx.stage === 'set_piece_runup') {
          if (taker && (Math.abs(taker.x - spotX) < 1.8 || ctx.stageTimer > 0.72)) {
            const isScored = ctx.queued.event.kind === 'penalty_goal';
            const endX = atkTeam === 'home' ? 100 : 0;
            const endY = isScored
              ? ctx.shotTargetY
              : ctx.shotTargetY < 50
                ? 36
                : 64;
            launchPhysicalShot(
              sim,
              { team: atkTeam, slotIdx: ctx.actorSlot },
              endX,
              endY,
              4.2,
              isScored ? 'goal' : 'save_dive',
              atkTeam === 'home' ? 'right' : 'left',
              outputs.sounds
            );
            const defGk = getTeamEntities(sim, defTeam)[0];
            if (defGk) {
              defGk.forcedPose = 'gk_dive';
              defGk.poseTimer = 0.8;
            }
            ctx.stage = 'shot';
            ctx.stageTimer = 0;
            sim.setPieceCut = null;
            sim.phase = 'EVENT_CLIMAX';
          }
        }
      } else if (cut.kind === 'free_kick') {
        const taker = getTeamEntities(sim, atkTeam)[ctx.actorSlot];
        if (ctx.stage === 'set_piece_runup' && ctx.stageTimer > 0.58) {
          const endX = atkTeam === 'home' ? 98 : 2;
          const endY = ctx.shotTargetY;
          const isSave = nextRand(sim) < 0.65;
          launchPhysicalShot(
            sim,
            { team: atkTeam, slotIdx: taker?.slotIdx ?? ctx.actorSlot },
            endX,
            isSave ? clamp(endY, 41, 59) : endY < 50 ? 35 : 65,
            9.2,
            isSave ? 'save_dive' : 'miss',
            atkTeam === 'home' ? 'right' : 'left',
            outputs.sounds
          );
          ctx.stage = 'shot';
          ctx.stageTimer = 0;
          sim.setPieceCut = null;
          sim.phase = 'EVENT_CLIMAX';
        }
      } else if (cut.kind === 'corner') {
        if (ctx.stage === 'set_piece_runup' && ctx.stageTimer > 0.48 && b.carrier) {
          // Parabolic cross into penalty area to an attacker
          const headerSlot =
            ctx.assistSlot !== b.carrier.slotIdx
              ? ctx.assistSlot
              : pickBestPassReceiver(sim, atkTeam, b.carrier.slotIdx);
          launchPhysicalPass(
            sim,
            b.carrier,
            { team: atkTeam, slotIdx: headerSlot },
            34,
            1.7,
            outputs.sounds
          );
          if (!ctx.impactFired) {
            ctx.impactFired = true;
            sim.revealedIds.add(ctx.queued.id);
            outputs.revealedEventIds.push(ctx.queued.id);
          }
          ctx.stage = 'resolve';
          ctx.stageTimer = 0;
          sim.setPieceCut = null;
          sim.phase = 'EVENT_RESOLUTION';
        }
      }
    }
    void dir;
  } else if (sim.phase === 'LIVE_POSSESSION') {
    if (b.mode === 'CARRIED' && b.carrier) {
      const carrierEnt = getEntity(sim, b.carrier);
      sim.dribbleTimer -= dt;

      // Check real physical steal by pressing opponent (< 3.5 u)
      const oppTeam: 'home' | 'away' = b.carrier.team === 'home' ? 'away' : 'home';
      const oppEntities = getTeamEntities(sim, oppTeam);
      let stolen = false;
      if (carrierEnt && sim.tackleCooldown <= 0) {
        for (let i = 1; i < oppEntities.length; i++) {
          if (!oppEntities[i].active) continue;
          const d = Math.hypot(oppEntities[i].x - carrierEnt.x, oppEntities[i].y - carrierEnt.y);
          if (d < 3.45 && nextRand(sim) < dt * 2.1) {
            oppEntities[i].forcedPose = 'tackle_fall';
            oppEntities[i].poseTimer = 0.28;
            b.carrier = { team: oppTeam, slotIdx: i };
            sim.possessionTeam = oppTeam;
            sim.dribbleTimer = 1.0 + nextRand(sim) * 0.9;
            sim.tackleCooldown = 1.1;
            const oppDir: 1 | -1 = oppTeam === 'home' ? 1 : -1;
            sim.dribbleDirX = oppDir * 0.85;
            sim.dribbleDirY = (nextRand(sim) - 0.5) * 0.8;
            stolen = true;
            break;
          }
        }
      }

      // After natural dribble (0.9..2.0s) or nearing touchline/box, execute a real physical pass!
      const nearEdge =
        carrierEnt &&
        (carrierEnt.x < 10 || carrierEnt.x > 90 || carrierEnt.y < 10 || carrierEnt.y > 90);
      if (!stolen && (sim.dribbleTimer <= 0 || nearEdge)) {
        const recvSlot = pickBestPassReceiver(sim, b.carrier.team, b.carrier.slotIdx);
        launchPhysicalPass(
          sim,
          b.carrier,
          { team: b.carrier.team, slotIdx: recvSlot },
          33 + nextRand(sim) * 6,
          1.0
        );
      }
    }
  } else if (sim.phase === 'EVENT_BUILDUP' && sim.activeEvent) {
    const ctx = sim.activeEvent;
    ctx.stageTimer += dt;
    ctx.totalElapsed += dt;
    const cat = ctx.queued.category;

    if (cat === 'foul_card' || cat === 'injury_sub') {
      if (ctx.stage === 'foul_approach') {
        const isCardFoul = cat === 'foul_card';
        const tackler = isCardFoul
          ? getTeamEntities(sim, ctx.atkTeam)[ctx.actorSlot]
          : getTeamEntities(sim, ctx.defTeam)[ctx.defSlot];
        const fouled = isCardFoul
          ? (b.carrier && b.carrier.team === ctx.defTeam
              ? getEntity(sim, b.carrier)
              : getTeamEntities(sim, ctx.defTeam)[ctx.defSlot])
          : getTeamEntities(sim, ctx.atkTeam)[ctx.actorSlot];
        const dist = fouled && tackler ? Math.hypot(tackler.x - fouled.x, tackler.y - fouled.y) : 99;
        if (dist < 3.8 || ctx.stageTimer >= 0.85) {
          if (tackler) {
            tackler.forcedPose = 'tackle_fall';
            tackler.poseTimer = 0.45;
          }
          if (fouled) {
            fouled.forcedPose = 'tackle_fall';
            fouled.poseTimer = 0.95;
          }
          b.mode = 'LOOSE';
          b.vx = 0;
          b.vy = 0;
          b.vz = 0;
          b.looseGraceTimer = 2.0;
          ctx.setPieceSpotX = fouled ? fouled.x : b.x;
          ctx.setPieceSpotY = fouled ? fouled.y : b.y;
          outputs.sounds.push('whistle-foul');
          ctx.stage = 'ref_card';
          ctx.stageTimer = 0;
        }
      } else if (ctx.stage === 'ref_card') {
        const refDist = Math.hypot(
          sim.referee.x - ctx.setPieceSpotX,
          sim.referee.y - ctx.setPieceSpotY
        );
        if (refDist < 7.5 || ctx.stageTimer >= 0.75) {
          if (!ctx.impactFired) {
            ctx.impactFired = true;
            sim.revealedIds.add(ctx.queued.id);
            outputs.revealedEventIds.push(ctx.queued.id);
            if (ctx.queued.event.kind === 'red_card') {
              sim.referee.mode = 'red_card';
              sim.referee.cardTimer = 1.1;
            } else if (ctx.queued.event.kind === 'yellow_card') {
              sim.referee.mode = 'yellow_card';
              sim.referee.cardTimer = 1.0;
            }
          }
          if (ctx.stageTimer >= 1.55) {
            sim.referee.mode = 'run';
            // Resume live possession cleanly from spot (fouled team takes free kick)
            const restartTeam: 'home' | 'away' = cat === 'foul_card' ? ctx.defTeam : ctx.atkTeam;
            const restartSlot = findNearestActiveSlot(
              getTeamEntities(sim, restartTeam),
              ctx.setPieceSpotX,
              ctx.setPieceSpotY,
              true
            );
            b.mode = 'CARRIED';
            b.carrier = { team: restartTeam, slotIdx: restartSlot };
            sim.possessionTeam = restartTeam;
            sim.dribbleTimer = 0.85;
            sim.activeEvent = null;
            sim.phase = 'LIVE_POSSESSION';
          }
        }
      }
    } else {
      // Attacking open-play buildup (goal / save / woodwork / miss) from REAL positions!
      const atkEntities = getTeamEntities(sim, ctx.atkTeam);
      const actor = atkEntities[ctx.actorSlot];
      const assister = atkEntities[ctx.assistSlot];

      if (ctx.stage === 'steal') {
        // Nearest active attacker sprints to steal the ball cleanly where it is
        const stealerSlot = findNearestActiveSlot(atkEntities, b.x, b.y, true);
        const stealer = atkEntities[stealerSlot];
        const dist = stealer ? Math.hypot(stealer.x - b.x, stealer.y - b.y) : 99;
        if (b.mode === 'CARRIED' && b.carrier?.team === ctx.atkTeam) {
          ctx.stage = b.carrier.slotIdx === ctx.actorSlot ? 'actor_dribble' : 'pass_to_assist';
          ctx.stageTimer = 0;
        } else if (dist < 3.6 || ctx.stageTimer >= 1.05) {
          if (stealer) {
            stealer.forcedPose = 'tackle_fall';
            stealer.poseTimer = 0.25;
          }
          b.mode = 'CARRIED';
          b.carrier = { team: ctx.atkTeam, slotIdx: stealerSlot };
          b.passTarget = null;
          sim.possessionTeam = ctx.atkTeam;
          ctx.stage = stealerSlot === ctx.actorSlot ? 'actor_dribble' : 'pass_to_assist';
          ctx.stageTimer = 0;
        }
      } else if (ctx.stage === 'pass_to_assist') {
        if (b.mode === 'CARRIED' && b.carrier?.team === ctx.atkTeam) {
          if (b.carrier.slotIdx === ctx.actorSlot) {
            ctx.stage = 'actor_dribble';
            ctx.stageTimer = 0;
          } else if (
            b.carrier.slotIdx !== ctx.assistSlot &&
            ctx.assistSlot !== ctx.actorSlot &&
            ctx.passesChained === 0 &&
            ctx.totalElapsed < 1.5 &&
            assister?.active
          ) {
            ctx.passesChained++;
            launchPhysicalPass(
              sim,
              b.carrier,
              { team: ctx.atkTeam, slotIdx: ctx.assistSlot },
              38,
              1.0,
              outputs.sounds
            );
            ctx.stage = 'pass_to_actor';
            ctx.stageTimer = 0;
          } else {
            // Pass directly to protagonist while they sprint into space!
            ctx.passesChained++;
            launchPhysicalPass(
              sim,
              b.carrier,
              { team: ctx.atkTeam, slotIdx: ctx.actorSlot },
              39,
              1.2,
              outputs.sounds
            );
            ctx.stage = 'pass_to_actor';
            ctx.stageTimer = 0;
          }
        } else if (ctx.stageTimer > 1.2) {
          // Ensure progress even if ball was mid-flight
          if (b.mode === 'CARRIED' && b.carrier) {
            launchPhysicalPass(
              sim,
              b.carrier,
              { team: ctx.atkTeam, slotIdx: ctx.actorSlot },
              40,
              1.1,
              outputs.sounds
            );
            ctx.stage = 'pass_to_actor';
            ctx.stageTimer = 0;
          }
        }
      } else if (ctx.stage === 'pass_to_actor') {
        if (b.mode === 'CARRIED' && b.carrier) {
          if (b.carrier.team === ctx.atkTeam && b.carrier.slotIdx === ctx.actorSlot) {
            ctx.stage = 'actor_dribble';
            ctx.stageTimer = 0;
            sim.phase = 'EVENT_CLIMAX';
          } else if (b.carrier.team === ctx.atkTeam) {
            // Arrived at assister -> brief beat then final pass/cross to protagonist!
            if (ctx.stageTimer >= 0.25) {
              ctx.passesChained++;
              launchPhysicalPass(
                sim,
                b.carrier,
                { team: ctx.atkTeam, slotIdx: ctx.actorSlot },
                40,
                1.35,
                outputs.sounds
              );
              ctx.stageTimer = 0;
            }
          }
        }
      } else if (ctx.stage === 'actor_dribble') {
        sim.phase = 'EVENT_CLIMAX';
        ctx.stageTimer = 0;
      }

      // Safety guard: never stall buildup forever if actor started deep
      if (
        ctx.totalElapsed > 3.6 &&
        b.mode === 'CARRIED' &&
        b.carrier?.team === ctx.atkTeam &&
        sim.phase === 'EVENT_BUILDUP'
      ) {
        ctx.actorSlot = b.carrier.slotIdx;
        ctx.stage = 'actor_dribble';
        ctx.stageTimer = 0;
        sim.phase = 'EVENT_CLIMAX';
      }
      void actor;
    }
  } else if (sim.phase === 'EVENT_CLIMAX' && sim.activeEvent) {
    const ctx = sim.activeEvent;
    ctx.stageTimer += dt;
    ctx.totalElapsed += dt;

    if (ctx.stage === 'actor_dribble') {
      const shooter = getTeamEntities(sim, ctx.atkTeam)[ctx.actorSlot];
      const inRange =
        shooter &&
        (ctx.atkTeam === 'home' ? shooter.x >= 72 : shooter.x <= 28);
      if (ctx.stageTimer >= (inRange ? 0.34 : 0.72) || ctx.totalElapsed >= 3.9) {
        const goalSide: 'left' | 'right' = ctx.atkTeam === 'home' ? 'right' : 'left';
        const endX = ctx.atkTeam === 'home' ? 100 : 0;
        let outcome: NonNullable<BallPhysicsState['shotOutcome']> = 'miss';
        let endY = ctx.shotTargetY;
        let peakZ = 5.2;

        if (ctx.queued.category === 'goal') {
          outcome = 'goal';
          endY = clamp(ctx.shotTargetY, 42, 58);
          peakZ = 4.6;
        } else if (ctx.queued.category === 'save') {
          outcome = ctx.isCatchSave ? 'save_catch' : 'save_dive';
          endY = ctx.isCatchSave ? 50 : ctx.shotTargetY < 50 ? 43 : 57;
          peakZ = 5.8;
        } else if (ctx.queued.category === 'woodwork') {
          outcome = 'woodwork';
          endY = ctx.shotTargetY < 50 ? 39.2 : 60.8;
          peakZ = 6.8;
        } else {
          outcome = 'miss';
          endY = ctx.shotTargetY < 50 ? 33.5 : 66.5;
          peakZ = 5.4;
        }

        launchPhysicalShot(
          sim,
          { team: ctx.atkTeam, slotIdx: ctx.actorSlot },
          ctx.queued.category === 'save' ? (ctx.atkTeam === 'home' ? 96.8 : 3.2) : endX,
          endY,
          peakZ,
          outcome,
          goalSide,
          outputs.sounds
        );
        ctx.stage = 'shot';
        ctx.stageTimer = 0;
      }
    }
  } else if (sim.phase === 'EVENT_RESOLUTION' && sim.activeEvent) {
    const ctx = sim.activeEvent;
    ctx.stageTimer += dt;
    ctx.totalElapsed += dt;

    if (
      ctx.queued.category === 'goal' ||
      ctx.queued.event.kind === 'penalty_goal'
    ) {
      // Let scorer celebrate on pitch for ~1.1s, then trigger Goal Celebration Overlay ONCE!
      if (!ctx.overlayFired && ctx.stageTimer >= 1.1) {
        ctx.overlayFired = true;
        outputs.goalOverlayEvent = ctx.queued.event;
      }
    } else if (ctx.queued.category === 'miss' || ctx.queued.event.kind === 'penalty_missed') {
      if (ctx.stageTimer >= 0.85) {
        // Clean 220ms TV cut to goal kick!
        sim.activeEvent = null;
        sim.phase = 'SET_PIECE_CUT';
        sim.setPieceCut = {
          kind: 'goal_kick',
          atkTeam: ctx.defTeam,
          elapsed: 0,
          duration: SET_PIECE_CUT_DURATION_SEC,
          snapped: false,
          queuedEvent: null,
        };
      }
    } else if (ctx.queued.category === 'corner') {
      if (ctx.stageTimer >= 0.95) {
        sim.activeEvent = null;
        sim.phase = 'LIVE_POSSESSION';
      }
    } else {
      // Save dive / woodwork / free kick bounce -> smoothly return to LIVE_POSSESSION
      if (b.mode !== 'HELD_BY_GK' && ctx.stageTimer >= 0.9) {
        sim.activeEvent = null;
        sim.phase = 'LIVE_POSSESSION';
      }
    }
  }

  // ---------------------------------------------------------------------------
  // PHASE D: STEER ALL 22 PLAYERS + REFEREE WITH STRICT KINEMATIC CLAMPS
  // ---------------------------------------------------------------------------
  const { homeSep, awaySep } = computeAntiOverlapVectors(sim.home, sim.away);

  // Identify nearest pressing defender of defending team
  const defPressTeam: 'home' | 'away' = sim.possessionTeam === 'home' ? 'away' : 'home';
  const defPressList = getTeamEntities(sim, defPressTeam);
  const pressIdx = findNearestActiveSlot(defPressList, b.x, b.y, true);
  sim.pressingSlot = pressIdx >= 0 ? { team: defPressTeam, slotIdx: pressIdx } : null;

  const ballNormX = clamp((b.x - 50) / 50, -1, 1);
  const ballNormY = clamp((b.y - 50) / 50, -1, 1);

  const steerTeam = (
    entities: SimPlayerEntity[],
    anchors: TacticalAnchor[],
    seps: { x: number; y: number }[],
    isHome: boolean
  ) => {
    const team: 'home' | 'away' = isHome ? 'home' : 'away';
    const dir: 1 | -1 = isHome ? 1 : -1;
    const inPoss = sim.possessionTeam === team;
    const mBias = isHome ? sim.homeMentalityBias : sim.awayMentalityBias;
    const ctx = sim.activeEvent;

    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      if (!ent.active) continue;
      const anchor = anchors[i];
      const baseX = isHome ? anchor.x : 100 - anchor.x;
      const baseY = isHome ? anchor.y : 100 - anchor.y;

      let tx = baseX;
      let ty = baseY;
      let maxSpd = MAX_SPEED_JOG;
      let maxAcc = MAX_ACCEL_DEFAULT;
      let forcedFacing: 1 | -1 | undefined;

      // 1. Goalkeeper lateral tracking under bar (<= 10.8 u/s)
      if (anchor.role === 'gk') {
        const goalX = isHome ? 3.8 : 96.2;
        const ballClose = isHome ? b.x < 34 : b.x > 66;
        tx = goalX + (ballClose ? 2.6 * dir : 0.6 * dir);
        if (b.mode === 'SHOT_FLIGHT' && b.shotGoalSide === (isHome ? 'left' : 'right')) {
          ty = clamp(b.shotEndY, 40.5, 59.5);
          maxSpd = MAX_SPEED_GK;
        } else {
          ty = clamp(50 + ballNormY * 8.2, 41, 59);
          maxSpd = MAX_SPEED_GK;
        }
        forcedFacing = dir;
      }
      // 2. Penalty run-up (only taker moves, everyone else stays behind arc)
      else if (
        sim.phase === 'SET_PIECE_EXECUTE' &&
        sim.setPieceCut?.kind === 'penalty'
      ) {
        if (ctx && ctx.atkTeam === team && ctx.actorSlot === i) {
          tx = ctx.atkTeam === 'home' ? 88.5 - 1.0 : 11.5 + 1.0;
          ty = 50;
          maxSpd = 10.5;
          forcedFacing = dir;
        } else {
          tx = ent.x;
          ty = ent.y;
          maxSpd = 2.0;
          forcedFacing = ctx?.atkTeam === 'home' ? 1 : -1;
        }
      }
      // 3. Goal celebration run (scorer + assister)
      else if (
        sim.phase === 'EVENT_RESOLUTION' &&
        ctx &&
        (ctx.queued.category === 'goal' || ctx.queued.event.kind === 'penalty_goal') &&
        ctx.atkTeam === team &&
        (i === ctx.actorSlot || i === ctx.assistSlot)
      ) {
        tx = i === ctx.actorSlot ? ctx.celebTargetX : ctx.celebTargetX - dir * 4.5;
        ty = i === ctx.actorSlot ? ctx.celebTargetY : ctx.celebTargetY + (ctx.celebTargetY < 50 ? 5 : -5);
        maxSpd = 13.0;
      }
      // 4. Foul approach tackler
      else if (
        sim.phase === 'EVENT_BUILDUP' &&
        ctx &&
        ctx.stage === 'foul_approach' &&
        ((ctx.queued.category === 'foul_card' && ctx.atkTeam === team && i === ctx.actorSlot) ||
          (ctx.queued.category === 'injury_sub' && ctx.defTeam === team && i === ctx.defSlot))
      ) {
        tx = b.x;
        ty = b.y;
        maxSpd = MAX_SPEED_SPRINT;
        maxAcc = MAX_ACCEL_SPRINT;
      }
      // 5. Stealer during buildup steal stage
      else if (
        sim.phase === 'EVENT_BUILDUP' &&
        ctx &&
        ctx.stage === 'steal' &&
        ctx.atkTeam === team &&
        i === findNearestActiveSlot(entities, b.x, b.y, true)
      ) {
        tx = b.x;
        ty = b.y;
        maxSpd = MAX_SPEED_SPRINT;
        maxAcc = MAX_ACCEL_SPRINT;
      }
      // 6. Active event protagonist sprinting into attacking pocket (<= 16.0 u/s!)
      else if (
        (sim.phase === 'EVENT_BUILDUP' || sim.phase === 'EVENT_CLIMAX') &&
        ctx &&
        ctx.atkTeam === team &&
        i === ctx.actorSlot &&
        ctx.queued.category !== 'foul_card' &&
        ctx.queued.category !== 'injury_sub'
      ) {
        const isCarrying = b.mode === 'CARRIED' && b.carrier?.team === team && b.carrier.slotIdx === i;
        tx = isCarrying ? (ctx.atkTeam === 'home' ? Math.min(90, ent.x + 12) : Math.max(10, ent.x - 12)) : ctx.pocketX;
        ty = isCarrying ? lerp(ent.y, 50, 0.35) : ctx.pocketY;
        maxSpd = isCarrying ? MAX_SPEED_DRIBBLE : MAX_SPEED_SPRINT;
        maxAcc = MAX_ACCEL_SPRINT;
      }
      // 7. Ball carrier dribbling naturally into open space (<= 12.0 u/s)
      else if (b.mode === 'CARRIED' && b.carrier?.team === team && b.carrier.slotIdx === i) {
        tx = clamp(ent.x + sim.dribbleDirX * 14, 12, 88);
        ty = clamp(ent.y + sim.dribbleDirY * 10, 12, 88);
        maxSpd = MAX_SPEED_DRIBBLE;
      }
      // 8. Pass receiver meeting the incoming ball cleanly
      else if (b.mode === 'PASS_FLIGHT' && b.passTarget?.team === team && b.passTarget.slotIdx === i) {
        tx = lerp(ent.x, b.x, 0.35) + dir * 3.2;
        ty = lerp(ent.y, b.y, 0.35);
        maxSpd = MAX_SPEED_SPRINT * 0.88;
      }
      // 9. Nearest defender pressing the ball (<= 15.2 u/s)
      else if (sim.pressingSlot?.team === team && sim.pressingSlot.slotIdx === i && sim.phase !== 'SET_PIECE_EXECUTE') {
        tx = b.x - dir * 1.5;
        ty = b.y + (ent.y < b.y ? -1.4 : 1.4);
        maxSpd = 15.2;
        maxAcc = MAX_ACCEL_SPRINT;
      }
      // 10. Loose ball chase by nearest player
      else if (b.mode === 'LOOSE' && b.looseGraceTimer < 0.5 && b.x >= 0 && b.x <= 100 && i === findNearestActiveSlot(entities, b.x, b.y, true)) {
        tx = b.x;
        ty = b.y;
        maxSpd = MAX_SPEED_SPRINT;
        maxAcc = MAX_ACCEL_SPRINT;
      }
      // 11. Organic tactical team movement + channel runs (<= 10.2 u/s, forwards up to 14 u/s)
      else {
        const roleShift = anchor.role === 'def' ? 15 : anchor.role === 'mid' ? 22 : 26;
        const possPush = inPoss ? 5.2 * dir : -4.0 * dir;
        tx = baseX + ballNormX * roleShift + possPush + mBias;
        ty = baseY + ballNormY * 14;

        // Attacking off-ball runs into channels
        if (inPoss && anchor.role === 'fwd') {
          const intoOppHalf = isHome ? b.x > 48 : b.x < 52;
          if (intoOppHalf) {
            tx += 7.5 * dir;
            ty += Math.sin(sim.simTimeSec * 1.4 + i * 2.1) * 5.0;
            maxSpd = 13.5;
          }
        }
        // Subtle organic sway
        tx += Math.cos(sim.simTimeSec * 1.15 + i * 1.9) * 1.1;
        ty += Math.sin(sim.simTimeSec * 1.3 + i * 2.3) * 1.2;
      }

      const spd = steerEntityKinematic(
        ent,
        tx,
        ty,
        maxSpd,
        maxAcc,
        seps[i].x,
        seps[i].y,
        dt,
        forcedFacing
      );
      if (spd > sim.peakLiveSpeed) sim.peakLiveSpeed = spd;
    }
  };

  steerTeam(sim.home, sim.homeAnchors, homeSep, true);
  steerTeam(sim.away, sim.awayAnchors, awaySep, false);

  // Steer Referee with strict speed/accel cap
  {
    const ref = sim.referee;
    if (ref.cardTimer > 0) {
      ref.cardTimer = Math.max(0, ref.cardTimer - dt);
      if (ref.cardTimer <= 0) ref.mode = 'run';
    }
    const ctx = sim.activeEvent;
    const isRefCardStage = ctx?.stage === 'ref_card';
    const refTx = isRefCardStage
      ? clamp(ctx.setPieceSpotX - 3.5, 10, 90)
      : clamp(b.x - (sim.possessionTeam === 'home' ? 11 : -11), 22, 78);
    const refTy = isRefCardStage
      ? clamp(ctx.setPieceSpotY - 2.0, 12, 88)
      : clamp(b.y < 50 ? b.y + 15 : b.y - 15, 16, 84);

    const dx = refTx - ref.x;
    const dy = refTy - ref.y;
    const dist = Math.hypot(dx, dy);
    const desSpd = dist < 4 ? MAX_SPEED_REF * (dist / 4) : MAX_SPEED_REF;
    const desVx = dist > 0.3 && ref.mode === 'run' ? (dx / dist) * desSpd : 0;
    const desVy = dist > 0.3 && ref.mode === 'run' ? (dy / dist) * desSpd : 0;
    const dvx = desVx - ref.vx;
    const dvy = desVy - ref.vy;
    const dvM = Math.hypot(dvx, dvy);
    const maxDv = 26 * dt;
    if (dvM > maxDv && dvM > 0.0001) {
      ref.vx += (dvx / dvM) * maxDv;
      ref.vy += (dvy / dvM) * maxDv;
    } else {
      ref.vx = desVx;
      ref.vy = desVy;
    }
    ref.x = clamp(ref.x + ref.vx * dt, 8, 92);
    ref.y = clamp(ref.y + ref.vy * dt, 10, 90);
    if (ref.mode !== 'run') {
      ref.facing = b.x >= ref.x ? 1 : -1;
    } else if (Math.abs(ref.vx) > 1.5) {
      ref.facing = ref.vx > 0 ? 1 : -1;
    }
    const rSpd = Math.hypot(ref.vx, ref.vy);
    if (rSpd >= 1.8 && ref.mode === 'run') {
      ref.animPhase += rSpd * dt * 0.58;
    }
  }

  // ---------------------------------------------------------------------------
  // PHASE E: SMOOTH EXPONENTIAL CAMERA DAMPING (NO WHIPSAW)
  // ---------------------------------------------------------------------------
  const inFinalQuarter = b.x < 24 || b.x > 76;
  if (inFinalQuarter) {
    sim.finalQuarterDwellSec += dt;
  } else {
    sim.finalQuarterDwellSec = Math.max(0, sim.finalQuarterDwellSec - dt * 2.0);
  }

  const isAreaSetPiece =
    sim.phase === 'SET_PIECE_EXECUTE' &&
    sim.setPieceCut !== null &&
    (sim.setPieceCut.kind === 'corner' ||
      sim.setPieceCut.kind === 'free_kick' ||
      sim.setPieceCut.kind === 'penalty');
  const isGoalRes =
    sim.phase === 'EVENT_RESOLUTION' &&
    sim.activeEvent !== null &&
    (sim.activeEvent.queued.category === 'goal' ||
      sim.activeEvent.queued.event.kind === 'penalty_goal');

  let targetZoom = 1.0;
  let targetFocusX = 50;
  let targetFocusY = 50;

  if (isGoalRes || isAreaSetPiece) {
    targetZoom = 1.22;
    targetFocusX = b.x > 50 ? 85 : 15;
    targetFocusY = clamp(b.y, 32, 68);
  } else if (sim.finalQuarterDwellSec >= 0.45) {
    targetZoom = 1.18;
    targetFocusX = b.x > 50 ? 83 : 17;
    targetFocusY = clamp(b.y, 34, 66);
  }

  const camAlpha = 1 - Math.exp(-2.4 * dt);
  sim.camZoom += (targetZoom - sim.camZoom) * camAlpha;
  sim.camFocusX += (targetFocusX - sim.camFocusX) * camAlpha;
  sim.camFocusY += (targetFocusY - sim.camFocusY) * camAlpha;

  return outputs;
}
