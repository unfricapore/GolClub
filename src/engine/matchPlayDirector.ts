import type { Club, FormationId, Player } from '../types/game';
import type { VisualMatchEvent } from './matchVisualTimeline';
import { getActivePlayersAtMinute } from './matchVisualTimeline';
import { TOTAL_MATCH_MINUTES } from './matchSimulator';
import {
  getPlayerSpriteAppearance,
  getPlayerVisualVariant,
  type GkSpriteKey,
  type OutfieldSpriteKey,
} from '../utils/matchSpritePalette';
import type { MatchSfxKey } from '../utils/matchAudio';

/**
 * ============================================================================
 * FOOTBITO — CONTINUOUS 60 FPS FOOTBALL PHYSICS & MATCH STATE MACHINE
 * ============================================================================
 * Pure stateful simulation engine owned by a single persistent `simRef` per
 * match (completely isolated from React re-renders):
 *
 * 1. Strict speed & acceleration kinematics (in logical pitch units [0..100]/s):
 *      - Jog / tactical shift:   <= 10.2 u/s
 *      - Dribble with ball:      <= 12.0 u/s (attacking final-third push <= 13.8 u/s)
 *      - Sprint / press / run:   <= 16.0 u/s
 *      - Goalkeeper tracking:    <= 10.8 u/s
 *      - Acceleration limit:     28..36 u/s² (real inertia, zero teleporting!)
 *      - Soft separation added to desiredVel BEFORE clamping maxSpeed.
 * 2. Authentic 2nd-half side switch (`isSecondHalf`):
 *      - 1st half: Home defends left (x=0) & attacks right (x=100); Away opposite.
 *      - 2nd half (46'+): Home defends right (x=100) & attacks left (x=0); Away opposite.
 *      - Mirrors anchors, GKs, shots, crosses, corners, free kicks, penalties & celebrations.
 * 3. Zero ball teleports invariant (`MAX_BALL_SPEED_U_PER_SEC = 62 u/s`):
 *      - Outside the dark midpoint of `SET_PIECE_CUT` and silent mid-game init,
 *        ball never jumps > `MAX_BALL_SPEED_U_PER_SEC * dt` and carrier never
 *        switches across > 3.8 u without a visible physical flight (`PASS_FLIGHT`
 *        / `SHOT_FLIGHT` / `LOOSE`).
 * 4. Coherent pre-set-piece buildup & realistic shooting zones:
 *      - Penalties require attacking buildup into rival penalty area + box tackle + whistle.
 *      - Corners require attacking shot/cross deflected over rival goal line by GK/defender.
 *      - Free kicks require attacking drive into final third + tackle + whistle.
 *      - Open-play shots/goals strictly require shooter in realistic range (<= 22 u normal,
 *        <= 27 u rare ~10% long shots, 0% > 28 u or own half).
 *      - Supports full set-piece goal choreography (`corner_goal` & `free_kick_goal`).
 * 5. Live substitutions & red cards synced on pitch entities (including GK swap).
 */

export const MAX_SPEED_JOG = 10.2;
export const MAX_SPEED_DRIBBLE = 12.0;
export const MAX_SPEED_SPRINT = 16.0;
export const MAX_SPEED_GK = 10.8;
export const MAX_SPEED_REF = 12.6;
export const MAX_ACCEL_DEFAULT = 32.0;
export const MAX_ACCEL_SPRINT = 36.0;
export const MAX_BALL_SPEED_U_PER_SEC = 62.0;
export const SET_PIECE_CUT_DURATION_SEC = 0.22;
export const FIXED_SIM_DT = 1 / 60;

// Goal mouth geometry shared with MatchPitchCanvas (posts at y=39 & y=61, net depth 4.6 u)
export const GOAL_MOUTH_TOP_Y = 39.0;
export const GOAL_MOUTH_BOTTOM_Y = 61.0;
export const GOAL_SAFE_MIN_Y = 41.2; // >= 2.2 u clear of top post
export const GOAL_SAFE_MAX_Y = 58.8; // >= 2.2 u clear of bottom post
export const GOAL_NET_TARGET_DEPTH_X = 2.5; // x=102.5 (right) / x=-2.5 (left) inside net

// Strict inviolable per-phase & ball watchdogs (ZERO deadlocks / ZERO stuck scrums)
export const WATCHDOG_SET_PIECE_CUT_SEC = 0.6;
export const WATCHDOG_SET_PIECE_EXECUTE_SEC = 2.0;
export const WATCHDOG_PASS_OR_LOOSE_SEC = 2.2;
export const WATCHDOG_CARRIER_MAX_SEC = 2.2;
export const WATCHDOG_CARRIER_CROWDED_SEC = 0.9;
export const WATCHDOG_BALL_STALL_SEC = 2.5;
export const WATCHDOG_BUILDUP_CLASSIC_SEC = 4.8;
export const WATCHDOG_BUILDUP_ARCADE_SEC = 3.5;
export const WATCHDOG_CLIMAX_SEC = 2.4;
export const WATCHDOG_RESOLUTION_SEC = 2.8;
export const WATCHDOG_OVERTIME_GOAL_GRACE_SEC = 4.0;

export interface TacticalAnchor {
  x: number; // 0..100 attacking left->right (mirrored dynamically by `getAttackDir`)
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
  | 'corner_goal'
  | 'free_kick_goal'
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
  playerId: string | null;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  animPhase: number;
  variant: 0 | 1 | 2 | 3;
  appearanceKey: string;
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
  passSpeed: number;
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
  shotOutcome: 'goal' | 'save_dive' | 'save_catch' | 'woodwork' | 'miss' | 'corner_deflect' | null;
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
    | 'corner_deflect_shot'
    | 'corner_ball_out'
    | 'set_piece_precut'
    | 'set_piece_runup'
    | 'corner_cross_flight'
    | 'shot'
    | 'foul_approach'
    | 'ref_card'
    | 'resolve';
  stageTimer: number;
  totalElapsed: number;
  passesChained: number;
  impactFired: boolean;
  overlayFired: boolean;
  /** True ONLY once a physical SHOT_FLIGHT has been launched for this event */
  shotLaunched: boolean;
  pocketX: number;
  pocketY: number;
  maxShotDist: number;
  shotTargetY: number;
  setPieceSpotX: number;
  setPieceSpotY: number;
  cornerTopFlag: boolean;
  isCatchSave: boolean;
  celebTargetX: number;
  celebTargetY: number;
  /** Target kind for SET_PIECE_CUT once pre-buildup completes */
  pendingSetPieceCutKind: 'corner' | 'free_kick' | 'penalty' | null;
}

export interface SetPieceCutContext {
  kind: 'kickoff' | 'corner' | 'free_kick' | 'penalty' | 'goal_kick';
  atkTeam: 'home' | 'away';
  elapsed: number;
  duration: number;
  snapped: boolean;
  queuedEvent: MatchSimQueuedEvent | null;
}

export interface RecordedShotTelemetry {
  category: MatchSimEventCategory;
  minute: number;
  atkTeam: 'home' | 'away';
  isSecondHalf: boolean;
  shooterX: number;
  shooterY: number;
  oppGoalX: number;
  distToGoal: number;
  fromOwnHalf: boolean;
}

export interface RecordedSetPieceCutTelemetry {
  kind: SetPieceCutContext['kind'];
  atkTeam: 'home' | 'away';
  minute: number;
  hadPreBuildupInOppHalf: boolean;
  ballDistToOppGoalBeforeCut: number;
}

export interface RecordedGoalImpactTelemetry {
  eventId: string;
  category: MatchSimEventCategory;
  eventMinute: number;
  simMinuteAtImpact: number;
  ballX: number;
  ballY: number;
  goalSide: 'left' | 'right';
  hadShotFlight: boolean;
  goalBulgeActive: boolean;
}

export interface MatchSimState {
  matchKey: string;
  isArcade: boolean;
  matchDurationSec: number;
  matchSec: number;
  simTimeSec: number;
  /** Fixed-timestep accumulator for deterministic 1/60s stepping across variable FPS */
  dtAccumulator: number;
  /** Previous targetMatchSec passed to stepMatchSimulationFixed for sub-step interpolation */
  lastStepTargetMatchSec: number;
  /** True from the 2nd-half kickoff (46'+) onward; flips attack/defend sides for both clubs */
  isSecondHalf: boolean;
  phase: MatchSimPhase;
  /** Elapsed seconds inside the current `phase` (resets on every phase transition for watchdogs) */
  phaseElapsedSec: number;
  /** Elapsed seconds in the current ball mode / carrier retention */
  ballModeElapsedSec: number;
  lastBallMode: BallPhysicalMode;
  lastCarrierKey: string;
  /** Anti-scrum stalled ball detector in LIVE_POSSESSION */
  stalledBallAnchorX: number;
  stalledBallAnchorY: number;
  stalledBallTimer: number;
  /** Overtime grace timer once `matchSec >= matchDurationSec` (strictly capped <= 4.0s for late official goals) */
  overtimeGraceSec: number;
  possessionTeam: 'home' | 'away';
  dribbleTimer: number;
  dribbleDirX: number;
  dribbleDirY: number;
  tackleCooldown: number;
  homeClub: Club;
  awayClub: Club;
  homePlayerMap: Map<string, Player>;
  awayPlayerMap: Map<string, Player>;
  home: SimPlayerEntity[];
  away: SimPlayerEntity[];
  homeAnchors: TacticalAnchor[];
  awayAnchors: TacticalAnchor[];
  /** Signed mentality push (+5 offensive / 0 balanced / -5 defensive), multiplied by dynamic `dir` */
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
  /** Peak instantaneous player speed recorded in live play (diagnostic/test telemetry) */
  peakLiveSpeed: number;
  /** Peak instantaneous ball speed (u/s) outside SET_PIECE_CUT midpoint */
  peakLiveBallSpeed: number;
  /** Number of times safeguard had to clamp an illegal ball jump (must stay 0!) */
  ballTeleportClamps: number;
  /** Telemetry of every real shot launched (for realistic shooting-zone validation) */
  recordedShots: RecordedShotTelemetry[];
  /** Telemetry of every corner/free_kick/penalty cut (for pre-buildup coherence validation) */
  recordedSetPieceCuts: RecordedSetPieceCutTelemetry[];
  /** Telemetry of every goal impact (verifies physical SHOT_FLIGHT + goal-line crossing + minute sync) */
  recordedGoalImpacts: RecordedGoalImpactTelemetry[];
  /** Peak time spent in each non-waiting phase (stress-test watchdog telemetry) */
  maxPhaseDurations: Record<MatchSimPhase, number>;
}

export interface MatchSimStepInputs {
  targetMatchSec: number;
  isPaused: boolean;
  homeActiveSlots?: boolean[];
  awayActiveSlots?: boolean[];
  homeLiveSlotIds?: (string | null)[];
  awayLiveSlotIds?: (string | null)[];
}

export interface MatchSimStepOutputs {
  sounds: MatchSfxKey[];
  revealedEventIds: string[];
  goalOverlayEvent: VisualMatchEvent | null;
  halftimeOverlayEvent: VisualMatchEvent | null;
  fulltimeReached: boolean;
  /** True while a goal or set-piece climax is actively running on pitch so UI holds the clock briefly */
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

// ============================================================================
// DYNAMIC HALF-AWARE SIDE & GOAL DIRECTION HELPERS
// ============================================================================

/**
 * Returns +1 if `team` attacks toward x=100 (right goal), or -1 if `team` attacks toward x=0 (left goal).
 * - 1st Half: Home = +1 (right), Away = -1 (left)
 * - 2nd Half: Home = -1 (left),  Away = +1 (right)
 */
export function getAttackDir(
  sim: Pick<MatchSimState, 'isSecondHalf'>,
  team: 'home' | 'away'
): 1 | -1 {
  const homeDir: 1 | -1 = sim.isSecondHalf ? -1 : 1;
  return team === 'home' ? homeDir : ((-homeDir) as 1 | -1);
}

export function getAttackGoalSide(
  sim: Pick<MatchSimState, 'isSecondHalf'>,
  team: 'home' | 'away'
): 'left' | 'right' {
  return getAttackDir(sim, team) === 1 ? 'right' : 'left';
}

export function getAttackGoalX(
  sim: Pick<MatchSimState, 'isSecondHalf'>,
  team: 'home' | 'away'
): number {
  return getAttackDir(sim, team) === 1 ? 100 : 0;
}

export function getDefendGoalX(
  sim: Pick<MatchSimState, 'isSecondHalf'>,
  team: 'home' | 'away'
): number {
  return getAttackDir(sim, team) === 1 ? 0 : 100;
}

function getDefendingTeamForGoalSide(
  sim: Pick<MatchSimState, 'isSecondHalf'>,
  goalSide: 'left' | 'right'
): 'home' | 'away' {
  return getAttackGoalSide(sim, 'home') === goalSide ? 'away' : 'home';
}

function toTeamPitchX(
  sim: Pick<MatchSimState, 'isSecondHalf'>,
  team: 'home' | 'away',
  anchorX: number
): number {
  return getAttackDir(sim, team) === 1 ? anchorX : 100 - anchorX;
}

function toTeamPitchY(
  sim: Pick<MatchSimState, 'isSecondHalf'>,
  team: 'home' | 'away',
  anchorY: number
): number {
  return getAttackDir(sim, team) === 1 ? anchorY : 100 - anchorY;
}

/**
 * Converts a distance from the opponent's goal line (`distFromOppGoal`, e.g. 11.5 for penalty spot)
 * into absolute pitch X coordinate respecting 1st/2nd half direction.
 */
function xFromOppGoal(
  sim: Pick<MatchSimState, 'isSecondHalf'>,
  atkTeam: 'home' | 'away',
  distFromOppGoal: number
): number {
  const dir = getAttackDir(sim, atkTeam);
  return dir === 1 ? 100 - distFromOppGoal : distFromOppGoal;
}

function xFromOwnGoal(
  sim: Pick<MatchSimState, 'isSecondHalf'>,
  team: 'home' | 'away',
  distFromOwnGoal: number
): number {
  const dir = getAttackDir(sim, team);
  return dir === 1 ? distFromOwnGoal : 100 - distFromOwnGoal;
}

function distToOppGoal(
  sim: Pick<MatchSimState, 'isSecondHalf'>,
  atkTeam: 'home' | 'away',
  x: number,
  y: number
): number {
  const goalX = getAttackGoalX(sim, atkTeam);
  return Math.hypot(goalX - x, 50 - y);
}

function isInOwnHalf(
  sim: Pick<MatchSimState, 'isSecondHalf'>,
  atkTeam: 'home' | 'away',
  x: number
): boolean {
  const dir = getAttackDir(sim, atkTeam);
  return dir === 1 ? x < 49.5 : x > 50.5;
}

function isGoalCategory(cat: MatchSimEventCategory, ev?: VisualMatchEvent): boolean {
  return (
    cat === 'goal' ||
    cat === 'corner_goal' ||
    cat === 'free_kick_goal' ||
    ev?.kind === 'penalty_goal'
  );
}

function isOfficialQueuedEvent(queued: MatchSimQueuedEvent): boolean {
  if (queued.event.isVisualDerived) return false;
  const k = queued.event.kind;
  return (
    k === 'goal' ||
    k === 'penalty_goal' ||
    k === 'penalty_missed' ||
    k === 'yellow_card' ||
    k === 'red_card' ||
    k === 'injury' ||
    k === 'substitution' ||
    k === 'halftime' ||
    k === 'fulltime'
  );
}

function setSimPhase(sim: MatchSimState, nextPhase: MatchSimPhase): void {
  if (sim.phase !== nextPhase) {
    sim.phase = nextPhase;
    sim.phaseElapsedSec = 0;
  }
}

function finalizeMatchFulltime(sim: MatchSimState, outputs: MatchSimStepOutputs): void {
  if (sim.fulltimeDone) return;
  // Flush any active in-flight official non-goal event (e.g. a 94' yellow card mid-buildup)
  if (
    sim.activeEvent &&
    isOfficialQueuedEvent(sim.activeEvent.queued) &&
    !sim.revealedIds.has(sim.activeEvent.queued.id)
  ) {
    sim.revealedIds.add(sim.activeEvent.queued.id);
    outputs.revealedEventIds.push(sim.activeEvent.queued.id);
    applyLiveLineupEventsToSim(sim, sim.activeEvent.queued.event);
  }
  // Flush any remaining official acta events so no official card/sub/goal/fulltime is ever lost
  while (sim.nextEventIndex < sim.eventQueue.length) {
    const rem = sim.eventQueue[sim.nextEventIndex];
    sim.nextEventIndex++;
    if (sim.consumedIds.has(rem.id)) continue;
    sim.consumedIds.add(rem.id);
    if (isOfficialQueuedEvent(rem)) {
      if (!sim.revealedIds.has(rem.id)) {
        sim.revealedIds.add(rem.id);
        outputs.revealedEventIds.push(rem.id);
      }
      applyLiveLineupEventsToSim(sim, rem.event);
    }
  }
  sim.fulltimeDone = true;
  sim.activeEvent = null;
  sim.setPieceCut = null;
  sim.cutFadeAlpha = 0;
  setSimPhase(sim, 'FULLTIME');
  sim.crowdFlashIntensity = 0.45;
  outputs.fulltimeReached = true;
  outputs.holdMatchClock = false;
  outputs.sounds.push('whistle-fulltime');
}

/**
 * Deterministic unique ID shared between `MatchSimulatorModal` and `matchPlayDirector`
 * so zero-spoiler event revelation matches 1-to-1 with zero duplicates.
 */
export function getVisualEventId(ev: VisualMatchEvent, index: number): string {
  return `ev_${index}_${ev.minute}_${ev.kind}_${ev.visualKind ?? ev.setPieceGoalKind ?? 'base'}_${ev.playerId ?? ev.team}`;
}

/**
 * Extracts clean uppercase surname for floating pitch labels (e.g. "S. ORTEGA" -> "ORTEGA").
 */
export function formatPitchSurname(player: Player | undefined, fallbackName?: string): string {
  const playerRaw = (player?.name || '').trim();
  if (playerRaw) {
    const parts = playerRaw.split(/\s+/);
    const surname = parts.length > 1 ? parts[parts.length - 1] : parts[0];
    return surname.toUpperCase().slice(0, 12);
  }
  const fb = (fallbackName || '').trim();
  if (!fb) return '';
  // Never emit bare numeric fallback tokens like "2" or "6" from strings such as "UDA 2"
  const parts = fb.split(/\s+/).filter((tok) => !/^\d+$/.test(tok));
  const label = parts.length > 0 ? parts[parts.length - 1] : fb;
  return label.toUpperCase().slice(0, 12);
}

export function classifyVisualEvent(ev: VisualMatchEvent): MatchSimEventCategory | null {
  if (ev.kind === 'kickoff') return 'kickoff';
  if (ev.kind === 'halftime') return 'halftime';
  if (ev.kind === 'fulltime') return 'fulltime';
  if (ev.kind === 'penalty_goal' || ev.kind === 'penalty_missed') return 'penalty';
  if (ev.kind === 'goal') {
    if (ev.setPieceGoalKind === 'corner_goal') return 'corner_goal';
    if (ev.setPieceGoalKind === 'free_kick_goal') return 'free_kick_goal';
    return 'goal';
  }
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

function isWithinEventShotWindow(
  sim: Pick<MatchSimState, 'matchSec' | 'matchDurationSec' | 'overtimeGraceSec'>,
  queued: MatchSimQueuedEvent
): boolean {
  if (sim.overtimeGraceSec > 0) return true;
  // Never allow shot launch more than 0.45 match-minutes (or 0.85s max) before triggerSec,
  // ensuring every official event impact occurs strictly >= M - 0.5' (never 7' at 2' or 5'!).
  const halfMinuteSec = (0.45 / TOTAL_MATCH_MINUTES) * Math.max(1, sim.matchDurationSec);
  const shotLeadSec = Math.min(0.85, halfMinuteSec);
  return sim.matchSec >= Math.max(0, queued.triggerSec - shotLeadSec);
}

function buildEventQueue(
  timeline: VisualMatchEvent[],
  matchDurationSec: number,
  isArcade: boolean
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
      category === 'corner_goal' ||
      category === 'free_kick' ||
      category === 'free_kick_goal' ||
      category === 'penalty' ||
      category === 'kickoff';
    const openPlayLead = isArcade ? 2.75 : 3.95;
    const setPieceLead = isArcade ? 2.95 : 4.15;
    const cardLead = isArcade ? 1.15 : 1.55;
    const buildupLeadSec =
      category === 'goal' ||
      category === 'save' ||
      category === 'woodwork' ||
      category === 'miss'
        ? openPlayLead
        : category === 'penalty' ||
            category === 'corner' ||
            category === 'corner_goal' ||
            category === 'free_kick' ||
            category === 'free_kick_goal'
          ? setPieceLead
          : category === 'foul_card' || category === 'injury_sub'
            ? cardLead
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

function applySlotOccupant(
  ent: SimPlayerEntity,
  playerId: string | null,
  playerMap: Map<string, Player>,
  fallbackSeed: string,
  fallbackLabel: string
): void {
  if (!playerId) {
    ent.playerId = null;
    ent.active = false;
    return;
  }
  const p = playerMap.get(playerId);
  const seed = p?.avatarSeed ?? fallbackSeed;
  const app = getPlayerSpriteAppearance(seed);
  ent.playerId = playerId;
  ent.active = true;
  ent.appearanceKey = app.appearanceKey;
  ent.variant = getPlayerVisualVariant(seed);
  ent.surname = formatPitchSurname(p, fallbackLabel);
}

function applyLiveLineupEventsToSim(
  sim: MatchSimState,
  ev: VisualMatchEvent
): void {
  if (ev.team !== 'home' && ev.team !== 'away') return;
  const entities = getTeamEntities(sim, ev.team);
  const club = ev.team === 'home' ? sim.homeClub : sim.awayClub;
  const playerMap = ev.team === 'home' ? sim.homePlayerMap : sim.awayPlayerMap;

  const findSlot = (): number => {
    if (typeof ev.slotIndex === 'number' && ev.slotIndex >= 0 && ev.slotIndex < 11) {
      return ev.slotIndex;
    }
    if (ev.playerId) {
      const idx = entities.findIndex((e) => e.playerId === ev.playerId);
      if (idx >= 0) return idx;
    }
    return -1;
  };

  if (ev.kind === 'red_card' || (ev.kind === 'injury' && ev.forcedSub)) {
    const idx = findSlot();
    if (idx >= 0) {
      entities[idx].active = false;
      entities[idx].playerId = null;
    }
  } else if (ev.kind === 'substitution') {
    const idx = findSlot();
    if (idx >= 0 && ev.subInPlayerId) {
      applySlotOccupant(
        entities[idx],
        ev.subInPlayerId,
        playerMap,
        `${ev.team}_${club.id}_sub_${idx}`,
        ev.subInPlayerName ?? `${club.shortName} ${idx + 1}`
      );
    }
  }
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
    // 1. Live on-pitch entity match (handles substitutes accurately!)
    const liveIdx = entities.findIndex((e) => e.active && e.playerId === playerId);
    if (liveIdx >= 0) return liveIdx;
    // 2. Fallback to initial starterIds if active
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
  // Flip pitch sides cleanly at the dark midpoint of the 2nd-half kickoff cut!
  if (kind === 'kickoff' && sim.halftimeDone && !sim.isSecondHalf) {
    sim.isSecondHalf = true;
  }

  const defTeam: 'home' | 'away' = atkTeam === 'home' ? 'away' : 'home';
  const dir = getAttackDir(sim, atkTeam);
  const homeDir = getAttackDir(sim, 'home');
  const awayDir = getAttackDir(sim, 'away');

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

  // Base formation coordinates in own half / neutral (strictly half-aware!)
  const placeBase = (ownHalfOnly: boolean) => {
    for (let i = 0; i < sim.home.length; i++) {
      const a = sim.homeAnchors[i];
      const ax = ownHalfOnly ? Math.min(46, a.x * 0.84) : a.x;
      sim.home[i].x = toTeamPitchX(sim, 'home', ax);
      sim.home[i].y = toTeamPitchY(sim, 'home', a.y);
      sim.home[i].facing = homeDir;
    }
    for (let i = 0; i < sim.away.length; i++) {
      const a = sim.awayAnchors[i];
      const ax = ownHalfOnly ? Math.min(46, a.x * 0.84) : a.x;
      sim.away[i].x = toTeamPitchX(sim, 'away', ax);
      sim.away[i].y = toTeamPitchY(sim, 'away', a.y);
      sim.away[i].facing = awayDir;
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
    gk.x = xFromOwnGoal(sim, atkTeam, 5.5);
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
  const atkClub = atkTeam === 'home' ? sim.homeClub : sim.awayClub;

  if (kind === 'penalty') {
    const spotX = xFromOppGoal(sim, atkTeam, 11.5);
    const arcX = xFromOppGoal(sim, atkTeam, 23);
    const actorSlot =
      sim.activeEvent?.actorSlot ??
      resolveSlotIndex(atkClub, atkAnchors, atkEntities, queuedEvent?.event.playerId, 'fwd', 0.3);

    // Clear penalty box — everyone stands cleanly behind the arc
    for (let i = 1; i < 11; i++) {
      if (i !== actorSlot) {
        atkEntities[i].x = arcX - dir * (2 + (i % 3) * 2.5);
        atkEntities[i].y = 24 + ((i * 17) % 52);
        atkEntities[i].facing = dir;
      }
      defEntities[i].x = arcX - dir * (0.5 + (i % 2) * 2);
      defEntities[i].y = 20 + ((i * 21) % 60);
      defEntities[i].facing = dir;
    }
    atkEntities[0].x = xFromOwnGoal(sim, atkTeam, 6);
    atkEntities[0].y = 50;
    atkEntities[0].facing = dir;

    defEntities[0].x = xFromOppGoal(sim, atkTeam, 2.5);
    defEntities[0].y = 50;
    defEntities[0].facing = (-dir) as 1 | -1;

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
    sim.referee.x = xFromOppGoal(sim, atkTeam, 19);
    sim.referee.y = 30;
    sim.referee.facing = dir;
    sim.camZoom = 1.22;
    sim.camFocusX = xFromOppGoal(sim, atkTeam, 14);
    sim.camFocusY = 50;
    return;
  }

  if (kind === 'corner') {
    const topFlag = sim.activeEvent?.cornerTopFlag ?? (queuedEvent?.event.ballY ?? 0.5) < 0.5;
    const cornerX = xFromOppGoal(sim, atkTeam, 1.5);
    const cornerY = topFlag ? 3.5 : 96.5;

    const isCornerGoal = sim.activeEvent?.queued.category === 'corner_goal';
    // For corner_goal: `assistSlot` takes the corner and `actorSlot` (official scorer) heads it in the box!
    // For non-goal corner: `actorSlot` (chosen corner taker) takes the corner and `assistSlot` attacks the box!
    const takerSlot = sim.activeEvent
      ? isCornerGoal
        ? sim.activeEvent.assistSlot
        : sim.activeEvent.actorSlot
      : resolveSlotIndex(atkClub, atkAnchors, atkEntities, queuedEvent?.event.playerId, 'mid', 0.4);
    const headerSlot = sim.activeEvent
      ? isCornerGoal
        ? sim.activeEvent.actorSlot
        : sim.activeEvent.assistSlot
      : resolveSlotIndex(atkClub, atkAnchors, atkEntities, undefined, 'fwd', 0.5);

    // GK + crowded box (5 attackers including headerSlot in prime spot, 7 defenders)
    atkEntities[0].x = xFromOwnGoal(sim, atkTeam, 14);
    atkEntities[0].y = 50;
    atkEntities[0].facing = dir;

    defEntities[0].x = xFromOppGoal(sim, atkTeam, 3.2);
    defEntities[0].y = topFlag ? 47 : 53;
    defEntities[0].facing = (-dir) as 1 | -1;

    let boxA = 0;
    for (let i = 1; i < 11; i++) {
      if (i === takerSlot) {
        atkEntities[i].x = cornerX - dir * 1.4;
        atkEntities[i].y = topFlag ? 5.5 : 94.5;
        atkEntities[i].facing = (-dir) as 1 | -1;
      } else if (i === headerSlot) {
        // Scorer / primary aerial threat positioned cleanly near the penalty spot (10..12 u from goal)
        atkEntities[i].x = xFromOppGoal(sim, atkTeam, 10.5);
        atkEntities[i].y = topFlag ? 48 : 52;
        atkEntities[i].facing = dir;
        boxA++;
      } else if (boxA < 5) {
        atkEntities[i].x = xFromOppGoal(sim, atkTeam, 13 - (boxA % 3) * 2.8);
        atkEntities[i].y = 34 + boxA * 7.8;
        atkEntities[i].facing = dir;
        boxA++;
      } else {
        atkEntities[i].x = xFromOppGoal(sim, atkTeam, 34 + (i % 2) * 8);
        atkEntities[i].y = 28 + ((i * 15) % 44);
        atkEntities[i].facing = dir;
      }
    }
    for (let i = 1; i < 11; i++) {
      if (i <= 7) {
        defEntities[i].x = xFromOppGoal(sim, atkTeam, 11 - (i % 3) * 2.4);
        defEntities[i].y = 31 + i * 5.2;
        defEntities[i].facing = (-dir) as 1 | -1;
      } else {
        defEntities[i].x = xFromOppGoal(sim, atkTeam, 26);
        defEntities[i].y = 34 + (i - 7) * 14;
        defEntities[i].facing = (-dir) as 1 | -1;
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
    sim.referee.x = xFromOppGoal(sim, atkTeam, 20);
    sim.referee.y = topFlag ? 24 : 76;
    sim.referee.facing = dir;
    sim.camZoom = 1.18;
    sim.camFocusX = xFromOppGoal(sim, atkTeam, 14);
    sim.camFocusY = topFlag ? 34 : 66;
    return;
  }

  // Free kick (direct free kick or free_kick_goal): spot strictly 21..26 u from rival goal + 4-man wall
  const spotDist = clamp(
    sim.activeEvent
      ? Math.abs(getAttackGoalX(sim, atkTeam) - sim.activeEvent.setPieceSpotX)
      : 24,
    20.5,
    25.5
  );
  const spotX = xFromOppGoal(sim, atkTeam, spotDist);
  const spotY = clamp(
    sim.activeEvent?.setPieceSpotY ?? (queuedEvent?.event.ballY ?? 0.5) * 100,
    34,
    66
  );
  const takerSlot =
    sim.activeEvent?.actorSlot ??
    resolveSlotIndex(atkClub, atkAnchors, atkEntities, queuedEvent?.event.playerId, 'mid', 0.5);
  const wallX = spotX + dir * 9.0;
  const wallCenterY = lerp(spotY, 50, 0.35);

  atkEntities[0].x = xFromOwnGoal(sim, atkTeam, 10);
  atkEntities[0].y = 50;
  atkEntities[0].facing = dir;

  defEntities[0].x = xFromOppGoal(sim, atkTeam, 3);
  defEntities[0].y = spotY < 50 ? 54 : 46;
  defEntities[0].facing = (-dir) as 1 | -1;

  // 4-man defensive wall (defenders 1..4)
  for (let w = 0; w < 4; w++) {
    const idx = w + 1;
    if (defEntities[idx]) {
      defEntities[idx].x = wallX;
      defEntities[idx].y = wallCenterY - 4.5 + w * 3.0;
      defEntities[idx].facing = (-dir) as 1 | -1;
    }
  }
  for (let i = 5; i < 11; i++) {
    defEntities[i].x = xFromOppGoal(sim, atkTeam, 16 - (i % 2) * 3.5);
    defEntities[i].y = 26 + (i - 5) * 9.5;
    defEntities[i].facing = (-dir) as 1 | -1;
  }
  for (let i = 1; i < 11; i++) {
    if (i === takerSlot) {
      atkEntities[i].x = spotX - dir * 4.0;
      atkEntities[i].y = spotY;
      atkEntities[i].facing = dir;
    } else {
      atkEntities[i].x =
        i > 6
          ? xFromOppGoal(sim, atkTeam, 18 - (i % 2) * 3)
          : xFromOppGoal(sim, atkTeam, 42 - (i % 3) * 4);
      atkEntities[i].y = 24 + ((i * 13) % 52);
      atkEntities[i].facing = dir;
    }
  }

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
  sim.camFocusX = xFromOppGoal(sim, atkTeam, 18);
  sim.camFocusY = spotY;
}

/**
 * Initializes the single persistent `MatchSimState` once per match (`matchKey`).
 * If entering a live Classic match mid-game (`initialMatchSec > 0`), silently
 * advances `nextEventIndex` / `consumedIds` / `revealedIds` past already-elapsed
 * events, applies all past substitutions/red cards, and flips `isSecondHalf` if >= 46'.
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

  const homePlayerMap = new Map(homePlayers.map((p) => [p.id, p]));
  const awayPlayerMap = new Map(awayPlayers.map((p) => [p.id, p]));

  const eventQueue = buildEventQueue(timeline, matchDurationSec, isArcade);
  const consumedIds = new Set<string>();
  const revealedIds = new Set<string>();

  // Silently advance past already-elapsed events if joining a live match mid-game
  let nextEventIndex = 0;
  let halftimeDone = false;
  let fulltimeDone = false;
  const clampedInitSec = clamp(initialMatchSec, 0, matchDurationSec);
  const initMinuteApprox = (clampedInitSec / Math.max(1, matchDurationSec)) * TOTAL_MATCH_MINUTES;

  if (clampedInitSec > 1.5) {
    for (let i = 0; i < timeline.length; i++) {
      const evSec = (timeline[i].minute / TOTAL_MATCH_MINUTES) * matchDurationSec;
      if (evSec <= clampedInitSec) {
        revealedIds.add(getVisualEventId(timeline[i], i));
        if (timeline[i].kind === 'halftime') halftimeDone = true;
        if (timeline[i].kind === 'fulltime') fulltimeDone = true;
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
    for (let i = 0; i < timeline.length; i++) {
      if (timeline[i].kind === 'kickoff' && timeline[i].minute <= 1) {
        revealedIds.add(getVisualEventId(timeline[i], i));
      }
    }
  }

  const isSecondHalf = clampedInitSec > 1.5 && (halftimeDone || initMinuteApprox >= 45.5);
  const halfState = { isSecondHalf };

  // Reconstruct exact on-pitch players if joining mid-game (so past subs/red cards are reflected immediately!)
  const resolvedHomeSlotIds =
    clampedInitSec > 1.5
      ? getActivePlayersAtMinute(
          timeline,
          homeClub,
          homePlayers,
          'home',
          Math.floor(initMinuteApprox),
          homeLineupIds
        ).slotIds
      : Array.from(
          { length: 11 },
          (_, idx) => (homeLineupIds ? homeLineupIds[idx] : homeClub.tactics.starterIds[idx]) ?? null
        );

  const resolvedAwaySlotIds =
    clampedInitSec > 1.5
      ? getActivePlayersAtMinute(
          timeline,
          awayClub,
          awayPlayers,
          'away',
          Math.floor(initMinuteApprox),
          awayLineupIds
        ).slotIds
      : Array.from(
          { length: 11 },
          (_, idx) => (awayLineupIds ? awayLineupIds[idx] : awayClub.tactics.starterIds[idx]) ?? null
        );

  const home: SimPlayerEntity[] = homeAnchors.map((a, idx) => {
    const id = resolvedHomeSlotIds[idx];
    const p = id ? homePlayerMap.get(id) : undefined;
    const seed = p?.avatarSeed ?? `h_${homeClub.id}_${idx}`;
    const app = getPlayerSpriteAppearance(seed);
    return {
      team: 'home',
      slotIdx: idx,
      playerId: id,
      x: toTeamPitchX(halfState, 'home', a.x),
      y: toTeamPitchY(halfState, 'home', a.y),
      vx: 0,
      vy: 0,
      facing: getAttackDir(halfState, 'home'),
      animPhase: idx * 0.7,
      variant: getPlayerVisualVariant(seed),
      appearanceKey: app.appearanceKey,
      surname: formatPitchSurname(p, `${homeClub.shortName} ${idx + 1}`),
      forcedPose: null,
      poseTimer: 0,
      active: id !== null,
    };
  });

  const away: SimPlayerEntity[] = awayAnchors.map((a, idx) => {
    const id = resolvedAwaySlotIds[idx];
    const p = id ? awayPlayerMap.get(id) : undefined;
    const seed = p?.avatarSeed ?? `a_${awayClub.id}_${idx}`;
    const app = getPlayerSpriteAppearance(seed);
    return {
      team: 'away',
      slotIdx: idx,
      playerId: id,
      x: toTeamPitchX(halfState, 'away', a.x),
      y: toTeamPitchY(halfState, 'away', a.y),
      vx: 0,
      vy: 0,
      facing: getAttackDir(halfState, 'away'),
      animPhase: idx * 0.9,
      variant: getPlayerVisualVariant(seed),
      appearanceKey: app.appearanceKey,
      surname: formatPitchSurname(p, `${awayClub.shortName} ${idx + 1}`),
      forcedPose: null,
      poseTimer: 0,
      active: id !== null,
    };
  });

  const mentalityMag = (club: Club) =>
    club.tactics.mentality === 'offensive'
      ? 5.0
      : club.tactics.mentality === 'defensive'
        ? -5.0
        : 0;

  const sim: MatchSimState = {
    matchKey,
    isArcade,
    matchDurationSec,
    matchSec: clampedInitSec,
    simTimeSec: 0,
    dtAccumulator: 0,
    lastStepTargetMatchSec: clampedInitSec,
    isSecondHalf,
    phase: fulltimeDone
      ? 'FULLTIME'
      : clampedInitSec > 1.5
        ? 'LIVE_POSSESSION'
        : 'SET_PIECE_EXECUTE',
    phaseElapsedSec: 0,
    ballModeElapsedSec: 0,
    lastBallMode: 'CARRIED',
    lastCarrierKey: '',
    stalledBallAnchorX: 50,
    stalledBallAnchorY: 50,
    stalledBallTimer: 0,
    overtimeGraceSec: 0,
    possessionTeam: 'home',
    dribbleTimer: 1.3,
    dribbleDirX: getAttackDir(halfState, 'home'),
    dribbleDirY: 0,
    tackleCooldown: 0.6,
    homeClub,
    awayClub,
    homePlayerMap,
    awayPlayerMap,
    home,
    away,
    homeAnchors,
    awayAnchors,
    homeMentalityBias: mentalityMag(homeClub),
    awayMentalityBias: mentalityMag(awayClub),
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
      passSpeed: 36,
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
    peakLiveBallSpeed: 0,
    ballTeleportClamps: 0,
    recordedShots: [],
    recordedSetPieceCuts: [],
    recordedGoalImpacts: [],
    maxPhaseDurations: {
      LIVE_POSSESSION: 0,
      EVENT_BUILDUP: 0,
      EVENT_CLIMAX: 0,
      EVENT_RESOLUTION: 0,
      SET_PIECE_CUT: 0,
      SET_PIECE_EXECUTE: 0,
      HALFTIME_WAIT: 0,
      FULLTIME: 0,
    },
  };

  if (clampedInitSec <= 1.5) {
    snapFormationForSetPiece(sim, 'kickoff', 'home', null);
    sim.setPieceCut = {
      kind: 'kickoff',
      atkTeam: 'home',
      elapsed: SET_PIECE_CUT_DURATION_SEC,
      duration: SET_PIECE_CUT_DURATION_SEC,
      snapped: true,
      queuedEvent: null,
    };
    setSimPhase(sim, 'SET_PIECE_EXECUTE');
    sim.dribbleTimer = 0.45;
  } else {
    // Joined mid-game: give ball to an active midfielder naturally in live play
    const midSlot = resolveSlotIndex(homeClub, homeAnchors, home, undefined, 'mid', 0.5);
    const dir = getAttackDir(sim, 'home');
    sim.ball.carrier = { team: 'home', slotIdx: midSlot };
    sim.ball.x = clamp(home[midSlot].x + dir * 1.4, 2, 98);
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
  setSimPhase(sim, 'SET_PIECE_CUT');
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

  const dist = Math.hypot(recv.x - sim.ball.x, recv.y - sim.ball.y);
  const spd = clamp(speedUnitsPerSec, 28, 42);
  const dur = clamp(dist / spd, 0.22, 1.35);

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
  sim.ball.passSpeed = spd;
  sim.ball.passPeakZ = isLongOrSwitch ? Math.min(13, dist * 0.22 * loftScale) : 0.75 * loftScale;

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
  sounds: MatchSfxKey[],
  recordTelemetry = true
): void {
  const shooter = getEntity(sim, shooterRef);
  if (shooter) {
    shooter.forcedPose = 'kick';
    shooter.poseTimer = 0.28;
    shooter.facing = endX >= shooter.x ? 1 : -1;
  }

  if (recordTelemetry && outcome !== 'corner_deflect' && sim.activeEvent) {
    const sx = shooter ? shooter.x : sim.ball.x;
    const sy = shooter ? shooter.y : sim.ball.y;
    const oppGoalX = getAttackGoalX(sim, shooterRef.team);
    sim.recordedShots.push({
      category: sim.activeEvent.queued.category,
      minute: sim.activeEvent.queued.event.minute,
      atkTeam: shooterRef.team,
      isSecondHalf: sim.isSecondHalf,
      shooterX: sx,
      shooterY: sy,
      oppGoalX,
      distToGoal: Math.hypot(oppGoalX - sx, 50 - sy),
      fromOwnHalf: isInOwnHalf(sim, shooterRef.team, sx),
    });
  }

  const dist = Math.hypot(endX - sim.ball.x, endY - sim.ball.y);
  const shotSpeed = outcome === 'goal' ? 52 : 46;
  // Never cap duration below `dist / 54` so `SHOT_FLIGHT` NEVER exceeds MAX_BALL_SPEED_U_PER_SEC (62)
  const dur = clamp(dist / shotSpeed, 0.24, Math.max(0.85, dist / 54));

  if (sim.activeEvent && outcome !== 'corner_deflect') {
    sim.activeEvent.shotLaunched = true;
  }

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
  carrierSlot: number,
  preferBoxForward = false
): number {
  const entities = getTeamEntities(sim, team);
  const dir = getAttackDir(sim, team);
  const carrier = entities[carrierSlot];
  const oppGoalX = getAttackGoalX(sim, team);
  let bestSlot = -1;
  let bestScore = -Infinity;

  for (let i = 1; i < entities.length; i++) {
    if (i === carrierSlot || !entities[i].active) continue;
    const cand = entities[i];
    const dist = Math.hypot(cand.x - carrier.x, cand.y - carrier.y);
    if (dist < 6 || dist > 46) continue;

    const forwardGain = (cand.x - carrier.x) * dir;
    const distScore = 1 - Math.abs(dist - 20) / 28;
    const boxBonus =
      preferBoxForward && Math.abs(oppGoalX - cand.x) < 24 ? 1.5 : 0;
    const noise = (nextRand(sim) - 0.5) * 0.9;
    const score =
      distScore * 1.9 +
      clamp(forwardGain / 22, preferBoxForward ? -1.4 : -0.5, 1.6) +
      boxBonus +
      noise;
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

/**
 * Picks the most open outfield teammate outside any crowded melee so a pressed
 * or stalled carrier always has a clean physical escape pass.
 */
function pickOpenEscapeReceiver(
  sim: MatchSimState,
  team: 'home' | 'away',
  carrierSlot: number
): number {
  const entities = getTeamEntities(sim, team);
  const oppTeam: 'home' | 'away' = team === 'home' ? 'away' : 'home';
  const oppEntities = getTeamEntities(sim, oppTeam);
  const carrier = entities[carrierSlot];
  if (!carrier) return pickBestPassReceiver(sim, team, carrierSlot, false);

  const dir = getAttackDir(sim, team);
  let bestSlot = -1;
  let bestScore = -Infinity;

  for (let i = 1; i < entities.length; i++) {
    if (i === carrierSlot || !entities[i].active) continue;
    const cand = entities[i];
    const dist = Math.hypot(cand.x - carrier.x, cand.y - carrier.y);
    if (dist < 8 || dist > 52) continue;

    let minOppDist = 99;
    for (let j = 1; j < oppEntities.length; j++) {
      if (!oppEntities[j].active) continue;
      const od = Math.hypot(oppEntities[j].x - cand.x, oppEntities[j].y - cand.y);
      if (od < minOppDist) minOppDist = od;
    }

    const opennessScore = Math.min(minOppDist, 18) * 0.35;
    const distScore = dist >= 14 && dist <= 38 ? 2.2 : 1.0;
    const forwardBonus = clamp(((cand.x - carrier.x) * dir) / 30, -0.4, 0.9);
    const edgePenalty = cand.x < 10 || cand.x > 90 || cand.y < 10 || cand.y > 90 ? -0.9 : 0;
    const score = opennessScore + distScore + forwardBonus + edgePenalty + (nextRand(sim) - 0.5) * 0.4;
    if (score > bestScore) {
      bestScore = score;
      bestSlot = i;
    }
  }

  if (bestSlot >= 0) return bestSlot;
  return pickBestPassReceiver(sim, team, carrierSlot, false);
}

function computeAntiOverlapVectors(
  home: SimPlayerEntity[],
  away: SimPlayerEntity[],
  protectedKeys?: Set<string>
): { homeSep: { x: number; y: number }[]; awaySep: { x: number; y: number }[] } {
  const homeSep = home.map(() => ({ x: 0, y: 0 }));
  const awaySep = away.map(() => ({ x: 0, y: 0 }));

  const refs: { ent: SimPlayerEntity; out: { x: number; y: number }; protected: boolean }[] = [];
  for (let i = 0; i < home.length; i++) {
    if (home[i].active) {
      refs.push({
        ent: home[i],
        out: homeSep[i],
        protected: protectedKeys?.has(`home:${i}`) ?? false,
      });
    }
  }
  for (let i = 0; i < away.length; i++) {
    if (away[i].active) {
      refs.push({
        ent: away[i],
        out: awaySep[i],
        protected: protectedKeys?.has(`away:${i}`) ?? false,
      });
    }
  }

  const minSep = 4.6;
  for (let i = 0; i < refs.length; i++) {
    for (let j = i + 1; j < refs.length; j++) {
      const a = refs[i].ent;
      const b = refs[j].ent;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.001 && dist < minSep) {
        const baseStrength = ((minSep - dist) / minSep) * 8.2;
        const nx = dx / dist;
        const ny = dy / dist;
        const aProt = refs[i].protected;
        const bProt = refs[j].protected;
        // During active buildup/climax, drastically reduce repulsion on the ball carrier/striker
        // and push surrounding players out of their corridor so 5-player box scrums never deadlock.
        const aScale = aProt && !bProt ? 0.16 : !aProt && bProt ? 1.6 : 1.0;
        const bScale = bProt && !aProt ? 0.16 : !bProt && aProt ? 1.6 : 1.0;
        refs[i].out.x -= nx * baseStrength * aScale;
        refs[i].out.y -= ny * baseStrength * aScale;
        refs[j].out.x += nx * baseStrength * bScale;
        refs[j].out.y += ny * baseStrength * bScale;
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
    const arrivalSpeed = dist < 4.2 ? maxSpeed * (dist / 4.2) : maxSpeed;
    desVx = (dx / dist) * arrivalSpeed;
    desVy = (dy / dist) * arrivalSpeed;
  }

  desVx += sepX;
  desVy += sepY;
  const desMag = Math.hypot(desVx, desVy);
  if (desMag > maxSpeed) {
    desVx = (desVx / desMag) * maxSpeed;
    desVy = (desVy / desMag) * maxSpeed;
  }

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

function enterSetPieceCutFromBuildup(
  sim: MatchSimState,
  ctx: ActiveEventContext,
  kind: 'corner' | 'free_kick' | 'penalty'
): void {
  const bDist = distToOppGoal(sim, ctx.atkTeam, sim.ball.x, sim.ball.y);
  const inOppHalf = !isInOwnHalf(sim, ctx.atkTeam, sim.ball.x);
  sim.recordedSetPieceCuts.push({
    kind,
    atkTeam: ctx.atkTeam,
    minute: ctx.queued.event.minute,
    hadPreBuildupInOppHalf: inOppHalf,
    ballDistToOppGoalBeforeCut: bDist,
  });

  ctx.pendingSetPieceCutKind = null;
  ctx.stage = 'set_piece_runup';
  ctx.stageTimer = 0;
  setSimPhase(sim, 'SET_PIECE_CUT');
  sim.setPieceCut = {
    kind,
    atkTeam: ctx.atkTeam,
    elapsed: 0,
    duration: SET_PIECE_CUT_DURATION_SEC,
    snapped: false,
    queuedEvent: ctx.queued,
  };
  sim.cutFadeAlpha = 0;
}

function beginQueuedEvent(
  sim: MatchSimState,
  queued: MatchSimQueuedEvent,
  outputs: MatchSimStepOutputs
): MatchSimPhase {
  const ev = queued.event;

  if (queued.category === 'halftime') {
    sim.halftimeDone = true;
    sim.activeEvent = null;
    sim.setPieceCut = null;
    sim.cutFadeAlpha = 0;
    sim.revealedIds.add(queued.id);
    outputs.revealedEventIds.push(queued.id);
    outputs.sounds.push('whistle-start');
    outputs.halftimeOverlayEvent = ev;
    setSimPhase(sim, 'HALFTIME_WAIT');
    return sim.phase;
  }

  if (queued.category === 'fulltime') {
    sim.revealedIds.add(queued.id);
    outputs.revealedEventIds.push(queued.id);
    finalizeMatchFulltime(sim, outputs);
    return sim.phase;
  }

  // Substitutions apply immediately on pitch (swapping playerId, surname & 1:1 appearance without fake tackle)
  if (ev.kind === 'substitution') {
    sim.revealedIds.add(queued.id);
    outputs.revealedEventIds.push(queued.id);
    applyLiveLineupEventsToSim(sim, ev);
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
    if (assistSlot === actorSlot) {
      assistSlot = findNearestActiveSlot(atkEntities, 50, 50, true, actorSlot);
    }
  }
  const defSlot = resolveSlotIndex(defClub, defAnchors, defEntities, undefined, 'def', nextRand(sim));

  // Only kickoffs cut immediately; corners, free kicks & penalties MUST run authentic pre-buildup!
  if (queued.category === 'kickoff') {
    setSimPhase(sim, 'SET_PIECE_CUT');
    sim.setPieceCut = {
      kind: 'kickoff',
      atkTeam,
      elapsed: 0,
      duration: SET_PIECE_CUT_DURATION_SEC,
      snapped: false,
      queuedEvent: queued,
    };
    sim.cutFadeAlpha = 0;
    return sim.phase;
  }

  const isFoulOrSub = queued.category === 'foul_card' || queued.category === 'injury_sub';
  const isCornerPlay = queued.category === 'corner' || queued.category === 'corner_goal';
  const isFreeKickPlay = queued.category === 'free_kick' || queued.category === 'free_kick_goal';
  const isPenaltyPlay = queued.category === 'penalty';

  // ~10% of open-play shots are long shots from the edge of the box (22..26.5 u); 90% inside/edge (<= 21 u)
  const isLongShot =
    !isPenaltyPlay && !isCornerPlay && !isFreeKickPlay && !isFoulOrSub && nextRand(sim) < 0.1;

  const pocketDistFromGoal = isPenaltyPlay
    ? 11.5 + nextRand(sim) * 3.0 // Strictly INSIDE the penalty box (11.5..14.5 u)
    : isFreeKickPlay
      ? 22.0 + nextRand(sim) * 3.2 // Dangerous frontal free kick (22..25.2 u)
      : isCornerPlay
        ? 15.0 + nextRand(sim) * 5.0 // Attacking wing/box zone for deflected shot
        : isLongShot
          ? 22.0 + nextRand(sim) * 3.5 // Rare long shot (22..25.5 u)
          : 11.5 + nextRand(sim) * 7.5; // Normal box/edge finish (11.5..19 u)

  const pocketX = xFromOppGoal(sim, atkTeam, pocketDistFromGoal);
  const pocketY = isPenaltyPlay
    ? 36 + nextRand(sim) * 28
    : isFreeKickPlay
      ? clamp((ev.ballY ?? 0.5) * 100, 34, 66)
      : 28 + nextRand(sim) * 44;

  const maxShotDist = isLongShot ? 26.5 : 21.5;
  const cornerTopFlag = (ev.ballY ?? 0.5) < 0.5;
  const hasBall = sim.ball.mode === 'CARRIED' && sim.ball.carrier?.team === atkTeam;

  const initialStage: ActiveEventContext['stage'] = isFoulOrSub
    ? 'foul_approach'
    : hasBall
      ? sim.ball.carrier?.slotIdx === actorSlot
        ? 'actor_dribble'
        : 'pass_to_assist'
      : 'steal';

  sim.activeEvent = {
    queued,
    atkTeam,
    defTeam,
    actorSlot,
    assistSlot,
    defSlot,
    stage: initialStage,
    stageTimer: 0,
    totalElapsed: 0,
    passesChained: 0,
    impactFired: false,
    overlayFired: false,
    shotLaunched: false,
    pocketX,
    pocketY,
    maxShotDist,
    shotTargetY: GOAL_SAFE_MIN_Y + nextRand(sim) * (GOAL_SAFE_MAX_Y - GOAL_SAFE_MIN_Y),
    setPieceSpotX: xFromOppGoal(sim, atkTeam, isFreeKickPlay ? 23.5 : 11.5),
    setPieceSpotY: clamp((ev.ballY ?? 0.5) * 100, 34, 66),
    cornerTopFlag,
    isCatchSave: nextRand(sim) < 0.38,
    celebTargetX: xFromOppGoal(sim, atkTeam, 8),
    celebTargetY: pocketY < 50 ? 15 : 85,
    pendingSetPieceCutKind: isPenaltyPlay
      ? 'penalty'
      : isCornerPlay
        ? 'corner'
        : isFreeKickPlay
          ? 'free_kick'
          : null,
  };
  setSimPhase(sim, 'EVENT_BUILDUP');
  return sim.phase;
}

function resolveShotImpact(sim: MatchSimState, outputs: MatchSimStepOutputs): void {
  const ctx = sim.activeEvent;
  const b = sim.ball;
  const outcome = b.shotOutcome;
  const goalSide = b.shotGoalSide ?? (ctx ? getAttackGoalSide(sim, ctx.atkTeam) : 'right');
  const dir: 1 | -1 = goalSide === 'right' ? 1 : -1;
  const defTeam: 'home' | 'away' = ctx?.defTeam ?? getDefendingTeamForGoalSide(sim, goalSide);
  const defGk = getTeamEntities(sim, defTeam)[0];

  // Pre-corner deflected shot: GK dives / defender blocks ball physically across the goal line!
  if (outcome === 'corner_deflect') {
    const topFlag = ctx?.cornerTopFlag ?? b.shotEndY < 50;
    b.mode = 'LOOSE';
    b.z = 2.0;
    b.vx = dir * 18;
    b.vy = (topFlag ? -1 : 1) * 14;
    b.vz = 6.5;
    b.looseGraceTimer = 2.5; // Nobody picks it up while crossing goal line
    outputs.sounds.push('save');
    if (defGk) {
      defGk.forcedPose = 'gk_dive';
      defGk.poseTimer = 0.65;
    }
    if (ctx) {
      ctx.stage = 'corner_ball_out';
      ctx.stageTimer = 0;
    }
    setSimPhase(sim, 'EVENT_BUILDUP');
    return;
  }

  if (outcome === 'goal') {
    // Invariant: a goal ONLY resolves when the SHOT_FLIGHT ball has physically crossed the goal line
    // strictly inside the safe interior of the posts (`GOAL_SAFE_MIN_Y..GOAL_SAFE_MAX_Y`).
    const crossedGoalLine = dir === 1 ? b.x >= 100 : b.x <= 0;
    const insideFrame = b.y >= GOAL_MOUTH_TOP_Y && b.y <= GOAL_MOUTH_BOTTOM_Y;
    if (!crossedGoalLine || !insideFrame) {
      return;
    }

    if (ctx && !ctx.impactFired) {
      ctx.impactFired = true;
      sim.revealedIds.add(ctx.queued.id);
      outputs.revealedEventIds.push(ctx.queued.id);
    }

    b.mode = 'LOOSE';
    b.z = 1.6;
    b.vx = 0;
    b.vy = 0;
    b.vz = 0;
    b.looseGraceTimer = 99; // Keep resting cleanly inside the back of the net until overlay!
    sim.goalBulge = { side: goalSide, intensity: 1.0, impactY: b.y };
    sim.crowdFlashIntensity = 1.0;
    sim.shakeTimer = 0.28;
    sim.shakeAmp = 3.4;
    outputs.sounds.push('goal-roar');

    if (ctx) {
      sim.recordedGoalImpacts.push({
        eventId: ctx.queued.id,
        category: ctx.queued.category,
        eventMinute: ctx.queued.event.minute,
        simMinuteAtImpact: (sim.matchSec / Math.max(1, sim.matchDurationSec)) * TOTAL_MATCH_MINUTES,
        ballX: b.x,
        ballY: b.y,
        goalSide,
        hadShotFlight: ctx.shotLaunched,
        goalBulgeActive: sim.goalBulge !== null,
      });
    }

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
    setSimPhase(sim, 'EVENT_RESOLUTION');
    return;
  }

  if (ctx && !ctx.impactFired) {
    ctx.impactFired = true;
    sim.revealedIds.add(ctx.queued.id);
    outputs.revealedEventIds.push(ctx.queued.id);
  }

  if (outcome === 'save_catch') {
    b.mode = 'HELD_BY_GK';
    // Keep ball at current physical arrival spot (no hard teleport to GK; HELD_BY_GK gently tracks GK)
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
    setSimPhase(sim, 'EVENT_RESOLUTION');
    return;
  }

  if (outcome === 'save_dive') {
    b.mode = 'LOOSE';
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
    setSimPhase(sim, 'EVENT_RESOLUTION');
    return;
  }

  if (outcome === 'woodwork') {
    b.mode = 'LOOSE';
    // Strictly keep woodwork impact in front of goal line (NEVER crosses into net or bulges net)
    b.x = dir === 1 ? Math.min(99.8, b.x) : Math.max(0.2, b.x);
    b.z = 5.0;
    b.vx = -dir * 20;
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
    setSimPhase(sim, 'EVENT_RESOLUTION');
    return;
  }

  // Miss (sails smoothly just past goal line without snapping)
  b.mode = 'LOOSE';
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
  setSimPhase(sim, 'EVENT_RESOLUTION');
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

  // Sync live slot identities (substitutions, GK swap, red cards) without ever resetting positions
  if (inputs.homeLiveSlotIds && inputs.homeLiveSlotIds.length === 11) {
    for (let i = 0; i < 11; i++) {
      const nextId = inputs.homeLiveSlotIds[i];
      if (sim.home[i].playerId !== nextId) {
        applySlotOccupant(
          sim.home[i],
          nextId,
          sim.homePlayerMap,
          `h_${sim.homeClub.id}_${i}`,
          `${sim.homeClub.shortName} ${i + 1}`
        );
      }
    }
  } else if (inputs.homeActiveSlots && inputs.homeActiveSlots.length === 11) {
    for (let i = 0; i < 11; i++) sim.home[i].active = inputs.homeActiveSlots[i];
  }

  if (inputs.awayLiveSlotIds && inputs.awayLiveSlotIds.length === 11) {
    for (let i = 0; i < 11; i++) {
      const nextId = inputs.awayLiveSlotIds[i];
      if (sim.away[i].playerId !== nextId) {
        applySlotOccupant(
          sim.away[i],
          nextId,
          sim.awayPlayerMap,
          `a_${sim.awayClub.id}_${i}`,
          `${sim.awayClub.shortName} ${i + 1}`
        );
      }
    }
  } else if (inputs.awayActiveSlots && inputs.awayActiveSlots.length === 11) {
    for (let i = 0; i < 11; i++) sim.away[i].active = inputs.awayActiveSlots[i];
  }

  const dt = Math.min(0.05, Math.max(0.001, rawDt));
  if (inputs.isPaused || sim.phase === 'FULLTIME' || sim.phase === 'HALFTIME_WAIT') {
    return outputs;
  }

  sim.simTimeSec += dt;
  sim.phaseElapsedSec += dt;
  if (sim.phaseElapsedSec > sim.maxPhaseDurations[sim.phase]) {
    sim.maxPhaseDurations[sim.phase] = sim.phaseElapsedSec;
  }
  if (sim.tackleCooldown > 0) sim.tackleCooldown = Math.max(0, sim.tackleCooldown - dt);
  if (sim.shakeTimer > 0) sim.shakeTimer = Math.max(0, sim.shakeTimer - dt);
  if (sim.crowdFlashIntensity > 0) {
    sim.crowdFlashIntensity = Math.max(0, sim.crowdFlashIntensity - dt * 0.75);
  }
  if (sim.goalBulge) {
    sim.goalBulge.intensity = Math.max(0, sim.goalBulge.intensity - dt * 0.45);
    if (sim.goalBulge.intensity <= 0.02) sim.goalBulge = null;
  }

  // Track carrier retention & ball-mode duration for watchdogs
  const curCarrierKey = sim.ball.carrier
    ? `${sim.ball.carrier.team}:${sim.ball.carrier.slotIdx}`
    : '';
  if (sim.ball.mode !== sim.lastBallMode || curCarrierKey !== sim.lastCarrierKey) {
    sim.lastBallMode = sim.ball.mode;
    sim.lastCarrierKey = curCarrierKey;
    sim.ballModeElapsedSec = 0;
  } else {
    sim.ballModeElapsedSec += dt;
  }

  // Track stalled ball anti-scrum detector during LIVE_POSSESSION
  if (sim.phase === 'LIVE_POSSESSION') {
    const movedFromAnchor = Math.hypot(
      sim.ball.x - sim.stalledBallAnchorX,
      sim.ball.y - sim.stalledBallAnchorY
    );
    if (movedFromAnchor >= 3.0) {
      sim.stalledBallAnchorX = sim.ball.x;
      sim.stalledBallAnchorY = sim.ball.y;
      sim.stalledBallTimer = 0;
    } else {
      sim.stalledBallTimer += dt;
    }
  } else {
    sim.stalledBallAnchorX = sim.ball.x;
    sim.stalledBallAnchorY = sim.ball.y;
    sim.stalledBallTimer = 0;
  }

  // Hold match clock ONLY once an official Goal has reached its actual minute window (or is celebrating in EVENT_RESOLUTION),
  // NEVER during early buildup (so a 7' goal NEVER freezes the header clock at 2' or 5'!).
  const isGoalSequenceActive =
    sim.activeEvent !== null &&
    isGoalCategory(sim.activeEvent.queued.category, sim.activeEvent.queued.event);
  const isGoalHoldingClock =
    isGoalSequenceActive &&
    sim.activeEvent !== null &&
    (sim.phase === 'EVENT_RESOLUTION' ||
      sim.matchSec >= sim.activeEvent.queued.triggerSec - 0.12);
  outputs.holdMatchClock = isGoalHoldingClock;

  if (!isGoalHoldingClock) {
    sim.matchSec = Math.max(sim.matchSec, Math.min(sim.matchDurationSec, inputs.targetMatchSec));
  }

  // ---------------------------------------------------------------------------
  // INVARIANT: 100% GUARANTEED FULLTIME AT `matchDurationSec` (90+4')
  // Grants strict <= 4.0s grace ONLY if an official goal is actively finishing
  // or still unconsumed at the very end; otherwise aborts fillers and whistles!
  // ---------------------------------------------------------------------------
  if (!sim.fulltimeDone && inputs.targetMatchSec >= sim.matchDurationSec) {
    sim.matchSec = sim.matchDurationSec;
    let hasPendingOfficialGoal = isGoalSequenceActive;
    if (!hasPendingOfficialGoal) {
      for (let i = sim.nextEventIndex; i < sim.eventQueue.length; i++) {
        const q = sim.eventQueue[i];
        if (
          !sim.consumedIds.has(q.id) &&
          isOfficialQueuedEvent(q) &&
          isGoalCategory(q.category, q.event)
        ) {
          hasPendingOfficialGoal = true;
          break;
        }
      }
    }

    if (hasPendingOfficialGoal && sim.overtimeGraceSec < WATCHDOG_OVERTIME_GOAL_GRACE_SEC) {
      sim.overtimeGraceSec += dt;
      // Abort any active filler immediately so the pending late official goal runs right away
      if (sim.activeEvent && !isOfficialQueuedEvent(sim.activeEvent.queued)) {
        sim.activeEvent = null;
        sim.setPieceCut = null;
        sim.cutFadeAlpha = 0;
        setSimPhase(sim, 'LIVE_POSSESSION');
      }
    } else {
      finalizeMatchFulltime(sim, outputs);
      return outputs;
    }
  }

  // ---------------------------------------------------------------------------
  // PHASE A: 220ms BROADCAST TV-CUT FADE FOR SET PIECES (ONLY LEGAL BALL SNAP!)
  // Strict watchdog <= 0.6s
  // ---------------------------------------------------------------------------
  if (sim.phase === 'SET_PIECE_CUT') {
    if (!sim.setPieceCut) {
      sim.cutFadeAlpha = 0;
      setSimPhase(sim, 'LIVE_POSSESSION');
    } else {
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
      if (cut.elapsed >= cut.duration || sim.phaseElapsedSec >= WATCHDOG_SET_PIECE_CUT_SEC - 0.04) {
        if (!cut.snapped) {
          cut.snapped = true;
          snapFormationForSetPiece(sim, cut.kind, cut.atkTeam, cut.queuedEvent);
        }
        sim.cutFadeAlpha = 0;
        setSimPhase(sim, 'SET_PIECE_EXECUTE');
        sim.dribbleTimer = 0.45;
        if (sim.activeEvent) {
          sim.activeEvent.stage = 'set_piece_runup';
          sim.activeEvent.stageTimer = 0;
        }
      }
      return outputs;
    }
  }

  // Record ball position at start of live frame to enforce 0-teleport invariant!
  const frameStartBallX = sim.ball.x;
  const frameStartBallY = sim.ball.y;

  // ---------------------------------------------------------------------------
  // QUEUE HYGIENE, STALE FILLER DISCARD, OFFICIAL PRE-EMPTION & GUARANTEED 45'
  // ---------------------------------------------------------------------------
  while (sim.nextEventIndex < sim.eventQueue.length) {
    const peek = sim.eventQueue[sim.nextEventIndex];
    if (sim.consumedIds.has(peek.id)) {
      sim.nextEventIndex++;
      continue;
    }
    // Discard stale visual-only filler events (> triggerSec + 5s) so they never clog the queue
    if (!isOfficialQueuedEvent(peek) && sim.matchSec > peek.triggerSec + 5.0) {
      sim.consumedIds.add(peek.id);
      sim.nextEventIndex++;
      continue;
    }
    // Apply due official substitutions immediately without waiting for phase idle
    if (peek.event.kind === 'substitution' && sim.matchSec >= peek.triggerSec) {
      sim.consumedIds.add(peek.id);
      sim.nextEventIndex++;
      if (!sim.revealedIds.has(peek.id)) {
        sim.revealedIds.add(peek.id);
        outputs.revealedEventIds.push(peek.id);
      }
      applyLiveLineupEventsToSim(sim, peek.event);
      continue;
    }
    break;
  }

  if (sim.nextEventIndex < sim.eventQueue.length) {
    const nextEv = sim.eventQueue[sim.nextEventIndex];

    // Guaranteed Halftime (45'): never blocked by filler or live play!
    if (
      nextEv.category === 'halftime' &&
      !sim.halftimeDone &&
      sim.matchSec >= nextEv.triggerSec &&
      !isGoalSequenceActive
    ) {
      sim.nextEventIndex++;
      sim.consumedIds.add(nextEv.id);
      beginQueuedEvent(sim, nextEv, outputs);
      return outputs;
    }

    // Pre-empt any active filler event immediately when an official acta event is due!
    const officialDueSec = nextEv.triggerSec - Math.min(2.2, nextEv.buildupLeadSec);
    if (
      isOfficialQueuedEvent(nextEv) &&
      sim.matchSec >= officialDueSec &&
      sim.activeEvent &&
      !isOfficialQueuedEvent(sim.activeEvent.queued)
    ) {
      sim.activeEvent = null;
      sim.setPieceCut = null;
      sim.cutFadeAlpha = 0;
      setSimPhase(sim, 'LIVE_POSSESSION');
    }

    // During overtime grace, skip any filler at the head of the queue to reach pending official goal
    if (sim.overtimeGraceSec > 0 && !isOfficialQueuedEvent(nextEv)) {
      sim.consumedIds.add(nextEv.id);
      sim.nextEventIndex++;
    }
  }

  // ---------------------------------------------------------------------------
  // DEQUEUE NEXT IMMUTABLE EVENT FROM MONOTONIC `eventQueue` (ZERO REPEATS!)
  // ---------------------------------------------------------------------------
  if (sim.phase === 'LIVE_POSSESSION') {
    if (sim.nextEventIndex < sim.eventQueue.length) {
      const nextEv = sim.eventQueue[sim.nextEventIndex];
      const startWindowSec = nextEv.triggerSec - nextEv.buildupLeadSec;
      if (sim.matchSec >= startWindowSec || (sim.overtimeGraceSec > 0 && isOfficialQueuedEvent(nextEv))) {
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
      finalizeMatchFulltime(sim, outputs);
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
    // During SET_PIECE_EXECUTE (kickoff/penalty/corner/free_kick/goal_kick), the dead ball stays
    // stationary on its spot while the taker performs their run-up!
    if (sim.phase === 'SET_PIECE_EXECUTE') {
      b.z = 0;
    } else {
      const cEnt = getEntity(sim, b.carrier);
      if (cEnt && cEnt.active) {
        const targetBx = clamp(cEnt.x + cEnt.facing * 1.35, 1.5, 98.5);
        const targetBy = clamp(cEnt.y + 0.35, 3, 97);
        const distToFeet = Math.hypot(targetBx - b.x, targetBy - b.y);
        const prevBx = b.x;
        const prevBy = b.y;
        if (distToFeet <= 4.5) {
          const maxPull = Math.min(distToFeet, 28 * dt);
          if (distToFeet > 0.001) {
            b.x += ((targetBx - b.x) / distToFeet) * maxPull;
            b.y += ((targetBy - b.y) / distToFeet) * maxPull;
          }
        } else {
          // Safety fallback: never pull a ball from across the field; release as loose ball
          b.mode = 'LOOSE';
          b.carrier = null;
          b.looseGraceTimer = 0;
        }
        b.z = 0;
        b.rot += Math.hypot(b.x - prevBx, b.y - prevBy) * 0.45;
      } else {
        b.mode = 'LOOSE';
        b.carrier = null;
      }
    }
  } else if (b.mode === 'PASS_FLIGHT' && b.passTarget) {
    b.passElapsed += dt;
    const recv = getEntity(sim, b.passTarget);
    const endX = recv ? recv.x : b.x;
    const endY = recv ? recv.y : b.y;
    const dx = endX - b.x;
    const dy = endY - b.y;
    const remDist = Math.hypot(dx, dy);
    const prevBx = b.x;
    const prevBy = b.y;
    const stepSpd = clamp(b.passSpeed || 36, 28, 46);
    const maxMove = stepSpd * dt;
    if (remDist > 0.001) {
      const move = Math.min(remDist, maxMove);
      b.x += (dx / remDist) * move;
      b.y += (dy / remDist) * move;
    }
    const p = clamp(b.passElapsed / Math.max(0.08, b.passDuration), 0, 1);
    const afterDist = Math.hypot(endX - b.x, endY - b.y);
    b.z = afterDist < 1.2 ? 0 : Math.sin(p * Math.PI) * b.passPeakZ;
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

    if (!ballJustArrived && b.passTarget && (afterDist <= 2.2 || !recv)) {
      const arrivedTarget = { team: b.passTarget.team, slotIdx: b.passTarget.slotIdx };
      b.mode = 'CARRIED';
      b.carrier = arrivedTarget;
      b.passTarget = null;
      b.z = 0;
      sim.possessionTeam = arrivedTarget.team;
      sim.dribbleTimer = 0.9 + nextRand(sim) * 1.1;
      const dir = getAttackDir(sim, arrivedTarget.team);
      sim.dribbleDirX = dir * (0.78 + nextRand(sim) * 0.22);
      sim.dribbleDirY = (nextRand(sim) - 0.5) * 0.85;
      ballJustArrived = true;
    } else if (!ballJustArrived && b.passElapsed >= WATCHDOG_PASS_OR_LOOSE_SEC - 0.05) {
      // PASS_FLIGHT watchdog (<= 2.2s): resolve physically without teleporting!
      let nearest: { team: 'home' | 'away'; slotIdx: number } | null = null;
      let bestD = 3.8;
      for (const team of ['home', 'away'] as const) {
        const list = getTeamEntities(sim, team);
        for (let i = 0; i < list.length; i++) {
          if (!list[i].active) continue;
          const d = Math.hypot(list[i].x - b.x, list[i].y - b.y);
          if (d < bestD) {
            bestD = d;
            nearest = { team, slotIdx: i };
          }
        }
      }
      b.passTarget = null;
      b.z = 0;
      if (nearest) {
        b.mode = 'CARRIED';
        b.carrier = nearest;
        sim.possessionTeam = nearest.team;
        sim.dribbleTimer = 0.75;
      } else {
        // Drop smoothly to loose ball rolling toward nearest active player
        b.mode = 'LOOSE';
        b.carrier = null;
        b.looseGraceTimer = 0;
        const nearHome = findNearestActiveSlot(sim.home, b.x, b.y, true);
        const nearAway = findNearestActiveSlot(sim.away, b.x, b.y, true);
        const hEnt = sim.home[nearHome];
        const aEnt = sim.away[nearAway];
        const dh = hEnt ? Math.hypot(hEnt.x - b.x, hEnt.y - b.y) : 99;
        const da = aEnt ? Math.hypot(aEnt.x - b.x, aEnt.y - b.y) : 99;
        const chase = dh <= da ? hEnt : aEnt;
        if (chase) {
          const cd = Math.max(0.1, Math.hypot(chase.x - b.x, chase.y - b.y));
          b.vx = ((chase.x - b.x) / cd) * 18;
          b.vy = ((chase.y - b.y) / cd) * 18;
        }
      }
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
    const allowOutOfBounds =
      sim.activeEvent?.stage === 'corner_ball_out' ||
      (sim.phase === 'EVENT_RESOLUTION' &&
        sim.activeEvent !== null &&
        (isGoalCategory(sim.activeEvent.queued.category, sim.activeEvent.queued.event) ||
          b.shotOutcome === 'miss' ||
          sim.activeEvent.queued.category === 'miss' ||
          sim.activeEvent.queued.event.kind === 'penalty_missed'));
    const minLx = allowOutOfBounds ? -3 : Math.min(1.5, b.x);
    const maxLx = allowOutOfBounds ? 103 : Math.max(98.5, b.x);
    b.x = clamp(b.x + b.vx * dt, minLx, maxLx);
    b.y = clamp(b.y + b.vy * dt, 3, 97);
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
      let bestD = 3.2;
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

    // LOOSE ball watchdog (<= 2.2s): prevent dead/trapped loose balls in active play
    const isIntentionalDeadLoose =
      allowOutOfBounds ||
      sim.activeEvent?.stage === 'ref_card' ||
      sim.activeEvent?.stage === 'set_piece_precut';
    if (
      b.mode === 'LOOSE' &&
      !isIntentionalDeadLoose &&
      sim.ballModeElapsedSec >= WATCHDOG_PASS_OR_LOOSE_SEC - 0.05
    ) {
      b.looseGraceTimer = 0;
      let nearest: { team: 'home' | 'away'; slotIdx: number; ent: SimPlayerEntity } | null = null;
      let bestD = Infinity;
      for (const team of ['home', 'away'] as const) {
        const list = getTeamEntities(sim, team);
        for (let i = 1; i < list.length; i++) {
          if (!list[i].active) continue;
          const d = Math.hypot(list[i].x - b.x, list[i].y - b.y);
          if (d < bestD) {
            bestD = d;
            nearest = { team, slotIdx: i, ent: list[i] };
          }
        }
      }
      if (nearest && bestD <= 3.8) {
        b.mode = 'CARRIED';
        b.carrier = { team: nearest.team, slotIdx: nearest.slotIdx };
        b.vx = 0;
        b.vy = 0;
        b.vz = 0;
        b.z = 0;
        sim.possessionTeam = nearest.team;
        sim.dribbleTimer = 0.35;
      } else if (nearest) {
        // Physically roll ball smoothly toward nearest active outfielder (0 teleport!)
        const dx = nearest.ent.x - b.x;
        const dy = nearest.ent.y - b.y;
        const d = Math.max(0.1, Math.hypot(dx, dy));
        b.vx = (dx / d) * 22;
        b.vy = (dy / d) * 22;
        b.z = 0;
        b.vz = 0;
        sim.ballModeElapsedSec = 0;
      }
    }
  } else if (b.mode === 'HELD_BY_GK' && b.gkHoldTeam) {
    const gk = getTeamEntities(sim, b.gkHoldTeam)[0];
    if (gk) {
      // Smoothly bring ball into GK's gloves without ever jumping across the frame!
      const dx = gk.x - b.x;
      const dy = gk.y - b.y;
      const d = Math.hypot(dx, dy);
      const maxMove = Math.min(d, 26 * dt);
      if (d > 0.01) {
        b.x += (dx / d) * maxMove;
        b.y += (dy / d) * maxMove;
      }
      b.z = 2;
    }
    b.gkHoldTimer -= dt;
    if (b.gkHoldTimer <= 0) {
      const defTeam = b.gkHoldTeam;
      const targetSlot = pickOpenEscapeReceiver(sim, defTeam, 0);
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
        setSimPhase(sim, 'LIVE_POSSESSION');
      }
    }
  }

  if (shotJustHit) {
    resolveShotImpact(sim, outputs);
  }

  // ---------------------------------------------------------------------------
  // PHASE C: STATE MACHINE DECISIONS (POSSESSION, BUILDUP, CLIMAX, SET PIECES)
  // ---------------------------------------------------------------------------
  if (sim.phase === 'SET_PIECE_EXECUTE') {
    if (!sim.setPieceCut) {
      setSimPhase(sim, 'LIVE_POSSESSION');
    } else {
      const cut = sim.setPieceCut;
      const atkTeam = cut.atkTeam;
      const defTeam: 'home' | 'away' = atkTeam === 'home' ? 'away' : 'home';
      const goalSide = getAttackGoalSide(sim, atkTeam);
      const oppGoalX = getAttackGoalX(sim, atkTeam);
      const dir = getAttackDir(sim, atkTeam);
      const executeTimedOut = sim.phaseElapsedSec >= WATCHDOG_SET_PIECE_EXECUTE_SEC - 0.08;

      if (cut.kind === 'kickoff') {
        sim.dribbleTimer -= dt;
        if ((sim.dribbleTimer <= 0 || executeTimedOut) && b.carrier) {
          const target = b.passTarget ?? {
            team: atkTeam,
            slotIdx: pickOpenEscapeReceiver(sim, atkTeam, b.carrier.slotIdx),
          };
          outputs.sounds.push('whistle-start');
          launchPhysicalPass(sim, b.carrier, target, 32, 0.4);
          sim.setPieceCut = null;
          setSimPhase(sim, 'LIVE_POSSESSION');
        } else if (executeTimedOut) {
          sim.setPieceCut = null;
          setSimPhase(sim, 'LIVE_POSSESSION');
        }
      } else if (cut.kind === 'goal_kick') {
        sim.dribbleTimer -= dt;
        if (sim.dribbleTimer <= 0 || executeTimedOut) {
          const targetSlot = pickOpenEscapeReceiver(sim, atkTeam, 0);
          launchPhysicalPass(
            sim,
            { team: atkTeam, slotIdx: 0 },
            { team: atkTeam, slotIdx: targetSlot },
            36,
            1.3,
            outputs.sounds
          );
          sim.setPieceCut = null;
          setSimPhase(sim, 'LIVE_POSSESSION');
        }
      } else if (sim.activeEvent) {
        const ctx = sim.activeEvent;
        ctx.stageTimer += dt;
        ctx.totalElapsed += dt;

        if (cut.kind === 'penalty') {
          const taker = getTeamEntities(sim, atkTeam)[ctx.actorSlot];
          const spotX = xFromOppGoal(sim, atkTeam, 11.5);
          const windowReady = isWithinEventShotWindow(sim, ctx.queued) || executeTimedOut;
          if (ctx.stage === 'set_piece_runup' && windowReady) {
            if (
              (taker && Math.abs(taker.x - spotX) < 1.8) ||
              ctx.stageTimer > 0.72 ||
              executeTimedOut
            ) {
              const isScored = ctx.queued.event.kind === 'penalty_goal';
              const endX = isScored
                ? oppGoalX + dir * GOAL_NET_TARGET_DEPTH_X
                : oppGoalX - dir * 2.0;
              const endY = isScored
                ? clamp(ctx.shotTargetY, GOAL_SAFE_MIN_Y, GOAL_SAFE_MAX_Y)
                : ctx.shotTargetY < 50
                  ? 42.5
                  : 57.5;
              launchPhysicalShot(
                sim,
                { team: atkTeam, slotIdx: ctx.actorSlot },
                endX,
                endY,
                4.2,
                isScored ? 'goal' : 'save_dive',
                goalSide,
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
              setSimPhase(sim, 'EVENT_CLIMAX');
            }
          }
        } else if (cut.kind === 'free_kick') {
          const taker = getTeamEntities(sim, atkTeam)[ctx.actorSlot];
          const windowReady = isWithinEventShotWindow(sim, ctx.queued) || executeTimedOut;
          if (
            ctx.stage === 'set_piece_runup' &&
            windowReady &&
            (ctx.stageTimer > 0.58 || executeTimedOut)
          ) {
            const isFkGoal = ctx.queued.category === 'free_kick_goal';
            if (isFkGoal) {
              launchPhysicalShot(
                sim,
                { team: atkTeam, slotIdx: taker?.slotIdx ?? ctx.actorSlot },
                oppGoalX + dir * GOAL_NET_TARGET_DEPTH_X,
                clamp(ctx.shotTargetY, GOAL_SAFE_MIN_Y, GOAL_SAFE_MAX_Y),
                8.5,
                'goal',
                goalSide,
                outputs.sounds
              );
            } else {
              const isSave = nextRand(sim) < 0.65;
              const endX = isSave ? oppGoalX - dir * 2.0 : oppGoalX + dir * 1.5;
              const endY = isSave
                ? clamp(ctx.shotTargetY, 42.5, 57.5)
                : ctx.shotTargetY < 50
                  ? 35
                  : 65;
              launchPhysicalShot(
                sim,
                { team: atkTeam, slotIdx: taker?.slotIdx ?? ctx.actorSlot },
                endX,
                endY,
                9.0,
                isSave ? 'save_dive' : 'miss',
                goalSide,
                outputs.sounds
              );
            }
            ctx.stage = 'shot';
            ctx.stageTimer = 0;
            sim.setPieceCut = null;
            setSimPhase(sim, 'EVENT_CLIMAX');
          }
        } else if (cut.kind === 'corner') {
          const windowReady = isWithinEventShotWindow(sim, ctx.queued) || executeTimedOut;
          if (
            ctx.stage === 'set_piece_runup' &&
            windowReady &&
            (ctx.stageTimer > 0.48 || executeTimedOut)
          ) {
            const cornerFrom = b.carrier ?? { team: atkTeam, slotIdx: ctx.assistSlot };
            const isCornerGoal = ctx.queued.category === 'corner_goal';
            const headerSlot = isCornerGoal
              ? ctx.actorSlot
              : ctx.assistSlot !== cornerFrom.slotIdx
                ? ctx.assistSlot
                : pickBestPassReceiver(sim, atkTeam, cornerFrom.slotIdx, true);
            launchPhysicalPass(
              sim,
              cornerFrom,
              { team: atkTeam, slotIdx: headerSlot },
              34,
              1.8,
              outputs.sounds
            );
            ctx.stage = 'corner_cross_flight';
            ctx.stageTimer = 0;
            sim.setPieceCut = null;
            setSimPhase(sim, 'EVENT_CLIMAX');
          }
        } else if (executeTimedOut) {
          sim.setPieceCut = null;
          sim.activeEvent = null;
          setSimPhase(sim, 'LIVE_POSSESSION');
        }
      } else if (executeTimedOut) {
        sim.setPieceCut = null;
        setSimPhase(sim, 'LIVE_POSSESSION');
      }
    }
  } else if (sim.phase === 'LIVE_POSSESSION') {
    if (b.mode === 'CARRIED' && b.carrier) {
      const carrierEnt = getEntity(sim, b.carrier);
      const dir = getAttackDir(sim, b.carrier.team);
      const oppGoalX = getAttackGoalX(sim, b.carrier.team);
      sim.dribbleTimer -= dt;

      // Count nearby pressing opponents (< 6.0 u) & check real physical steal (< 3.45 u)
      const oppTeam: 'home' | 'away' = b.carrier.team === 'home' ? 'away' : 'home';
      const oppEntities = getTeamEntities(sim, oppTeam);
      let nearbyOpps = 0;
      let stolen = false;
      if (carrierEnt) {
        for (let i = 1; i < oppEntities.length; i++) {
          if (!oppEntities[i].active) continue;
          const d = Math.hypot(oppEntities[i].x - carrierEnt.x, oppEntities[i].y - carrierEnt.y);
          if (d < 6.0) nearbyOpps++;
          if (!stolen && sim.tackleCooldown <= 0 && d < 3.45 && nextRand(sim) < dt * 2.1) {
            oppEntities[i].forcedPose = 'tackle_fall';
            oppEntities[i].poseTimer = 0.28;
            b.carrier = { team: oppTeam, slotIdx: i };
            sim.possessionTeam = oppTeam;
            sim.dribbleTimer = 0.9 + nextRand(sim) * 0.8;
            sim.tackleCooldown = 1.1;
            const oppDir = getAttackDir(sim, oppTeam);
            sim.dribbleDirX = oppDir * 0.85;
            sim.dribbleDirY = (nextRand(sim) - 0.5) * 0.8;
            stolen = true;
          }
        }
      }

      // Near box in final third: push forward into box / look for dangerous pass instead of backing off
      const inFinalThird = carrierEnt ? Math.abs(oppGoalX - carrierEnt.x) < 26 : false;
      if (inFinalThird && carrierEnt) {
        sim.dribbleDirX = dir * 0.92;
        sim.dribbleDirY = clamp((50 - carrierEnt.y) * 0.04, -0.5, 0.5);
      }

      // LIVE_POSSESSION anti-block & anti-scrum watchdogs:
      // 1) Carrier max retention <= 2.2s
      // 2) Crowded carrier (>= 2 opps within 6 u) must discharge pass in <= 0.9s
      // 3) Stalled ball (< 3 u movement in 2.5s) forces clean escape pass to open teammate
      const carrierOverdue = sim.ballModeElapsedSec >= WATCHDOG_CARRIER_MAX_SEC;
      const crowdedEscape =
        nearbyOpps >= 2 && sim.ballModeElapsedSec >= WATCHDOG_CARRIER_CROWDED_SEC;
      const ballStalled = sim.stalledBallTimer >= WATCHDOG_BALL_STALL_SEC;
      const nearEdge =
        carrierEnt &&
        (carrierEnt.x < 9 || carrierEnt.x > 91 || carrierEnt.y < 10 || carrierEnt.y > 90);

      if (!stolen && (sim.dribbleTimer <= 0 || nearEdge || carrierOverdue || crowdedEscape || ballStalled)) {
        const useEscape = crowdedEscape || ballStalled || carrierOverdue;
        const recvSlot = useEscape
          ? pickOpenEscapeReceiver(sim, b.carrier.team, b.carrier.slotIdx)
          : pickBestPassReceiver(sim, b.carrier.team, b.carrier.slotIdx, inFinalThird);
        launchPhysicalPass(
          sim,
          b.carrier,
          { team: b.carrier.team, slotIdx: recvSlot },
          useEscape ? 37 + nextRand(sim) * 4 : 33 + nextRand(sim) * 6,
          useEscape ? 1.15 : 1.0
        );
        sim.stalledBallTimer = 0;
        sim.stalledBallAnchorX = b.x;
        sim.stalledBallAnchorY = b.y;
      }
    } else if (b.mode === 'LOOSE' && sim.stalledBallTimer >= WATCHDOG_BALL_STALL_SEC) {
      // Stalled loose ball in LIVE_POSSESSION -> physically roll toward open outfielder
      const possList = getTeamEntities(sim, sim.possessionTeam);
      const escapeSlot = pickOpenEscapeReceiver(sim, sim.possessionTeam, 0);
      const target = possList[escapeSlot];
      if (target && target.active) {
        const dx = target.x - b.x;
        const dy = target.y - b.y;
        const d = Math.max(0.1, Math.hypot(dx, dy));
        b.vx = (dx / d) * 24;
        b.vy = (dy / d) * 24;
        b.looseGraceTimer = 0;
      }
      sim.stalledBallTimer = 0;
      sim.stalledBallAnchorX = b.x;
      sim.stalledBallAnchorY = b.y;
    }
  } else if (sim.phase === 'EVENT_BUILDUP' && sim.activeEvent) {
    const ctx = sim.activeEvent;
    ctx.stageTimer += dt;
    ctx.totalElapsed += dt;
    const cat = ctx.queued.category;
    const maxBuildupSec = sim.isArcade ? WATCHDOG_BUILDUP_ARCADE_SEC : WATCHDOG_BUILDUP_CLASSIC_SEC;
    const buildupTimedOut = sim.phaseElapsedSec >= maxBuildupSec - 0.08;

    if (cat === 'foul_card' || cat === 'injury_sub') {
      if (ctx.stage === 'foul_approach') {
        const isCardFoul = cat === 'foul_card';
        const tackler = isCardFoul
          ? getTeamEntities(sim, ctx.atkTeam)[ctx.actorSlot]
          : getTeamEntities(sim, ctx.defTeam)[ctx.defSlot];
        const fouled = isCardFoul
          ? b.carrier && b.carrier.team === ctx.defTeam
            ? getEntity(sim, b.carrier)
            : getTeamEntities(sim, ctx.defTeam)[ctx.defSlot]
          : getTeamEntities(sim, ctx.atkTeam)[ctx.actorSlot];
        const dist =
          fouled && tackler ? Math.hypot(tackler.x - fouled.x, tackler.y - fouled.y) : 99;
        if (dist < 3.8 || ctx.stageTimer >= 0.85 || buildupTimedOut) {
          if (tackler) {
            tackler.forcedPose = 'tackle_fall';
            tackler.poseTimer = 0.45;
          }
          if (fouled) {
            fouled.forcedPose = 'tackle_fall';
            fouled.poseTimer = 0.95;
          }
          b.mode = 'LOOSE';
          b.carrier = null;
          b.passTarget = null;
          b.vx = 0;
          b.vy = 0;
          b.vz = 0;
          b.looseGraceTimer = 1.6;
          ctx.setPieceSpotX = b.x;
          ctx.setPieceSpotY = b.y;
          outputs.sounds.push('whistle-foul');
          ctx.stage = 'ref_card';
          ctx.stageTimer = 0;
        }
      } else if (ctx.stage === 'ref_card') {
        const refDist = Math.hypot(
          sim.referee.x - ctx.setPieceSpotX,
          sim.referee.y - ctx.setPieceSpotY
        );
        const cardWindowReady = isWithinEventShotWindow(sim, ctx.queued) || buildupTimedOut;
        if (cardWindowReady && (refDist < 7.5 || ctx.stageTimer >= 0.75 || buildupTimedOut)) {
          if (!ctx.impactFired) {
            ctx.impactFired = true;
            sim.revealedIds.add(ctx.queued.id);
            outputs.revealedEventIds.push(ctx.queued.id);
            applyLiveLineupEventsToSim(sim, ctx.queued.event);
            if (ctx.queued.event.kind === 'red_card') {
              sim.referee.mode = 'red_card';
              sim.referee.cardTimer = 1.1;
            } else if (ctx.queued.event.kind === 'yellow_card') {
              sim.referee.mode = 'yellow_card';
              sim.referee.cardTimer = 1.0;
            }
          }
          if (ctx.stageTimer >= 1.55 || buildupTimedOut) {
            sim.referee.mode = 'run';
            const restartTeam: 'home' | 'away' = cat === 'foul_card' ? ctx.defTeam : ctx.atkTeam;
            const restartList = getTeamEntities(sim, restartTeam);
            const restartSlot = findNearestActiveSlot(restartList, b.x, b.y, true);
            const restartEnt = restartList[restartSlot];
            // Strictly enforce 0-teleport: only assign carrier if player is physically at the ball (< 3.8 u)!
            if (restartEnt && Math.hypot(restartEnt.x - b.x, restartEnt.y - b.y) <= 3.8) {
              b.mode = 'CARRIED';
              b.carrier = { team: restartTeam, slotIdx: restartSlot };
            } else {
              b.mode = 'LOOSE';
              b.carrier = null;
              b.looseGraceTimer = 0;
            }
            sim.possessionTeam = restartTeam;
            sim.dribbleTimer = 0.85;
            sim.activeEvent = null;
            setSimPhase(sim, 'LIVE_POSSESSION');
          }
        }
      }
    } else if (ctx.stage === 'corner_ball_out') {
      // Wait until the deflected shot physically exits across the opponent's goal line!
      const dir = getAttackDir(sim, ctx.atkTeam);
      const crossedGoalLine = dir === 1 ? b.x >= 100.3 : b.x <= -0.3;
      if (crossedGoalLine || ctx.stageTimer >= 0.55 || buildupTimedOut) {
        enterSetPieceCutFromBuildup(sim, ctx, 'corner');
        return outputs;
      }
    } else if (ctx.stage === 'set_piece_precut') {
      // Dramatic beat after foul/tackle inside box (penalty) or edge of box (free kick) before 220ms cut
      if ((ctx.stageTimer >= 0.42 || buildupTimedOut) && ctx.pendingSetPieceCutKind) {
        enterSetPieceCutFromBuildup(sim, ctx, ctx.pendingSetPieceCutKind);
        return outputs;
      }
    } else {
      // Attacking buildup for BOTH open-play (goal/save/woodwork/miss) AND pre-set-piece (penalty/corner/free_kick)!
      const atkEntities = getTeamEntities(sim, ctx.atkTeam);
      const defEntities = getTeamEntities(sim, ctx.defTeam);
      const assister = atkEntities[ctx.assistSlot];
      const oppGoalX = getAttackGoalX(sim, ctx.atkTeam);
      const dir = getAttackDir(sim, ctx.atkTeam);
      const isCornerPlay = cat === 'corner' || cat === 'corner_goal';
      const isPenaltyPlay = cat === 'penalty';
      const isFreeKickPlay = cat === 'free_kick' || cat === 'free_kick_goal';
      const isOfficial = isOfficialQueuedEvent(ctx.queued);

      // For corner_goal, the buildup carrier can be any active attacker (prefer assistSlot/actorSlot)
      const buildupTargetSlot =
        cat === 'corner_goal' || cat === 'corner'
          ? atkEntities[ctx.assistSlot]?.active
            ? ctx.assistSlot
            : ctx.actorSlot
          : ctx.actorSlot;

      if (buildupTimedOut) {
        // Hard EVENT_BUILDUP watchdog (<= 4.8s Classic / <= 3.5s Arcade): NEVER stay stuck!
        if (ctx.pendingSetPieceCutKind) {
          const inOppHalf = !isInOwnHalf(sim, ctx.atkTeam, b.x);
          if (!isOfficial && !inOppHalf) {
            // Filler set piece couldn't reach attacking half in time -> discard cleanly
            sim.activeEvent = null;
            setSimPhase(sim, 'LIVE_POSSESSION');
          } else {
            if (isPenaltyPlay || isFreeKickPlay) {
              outputs.sounds.push('whistle-foul');
            }
            enterSetPieceCutFromBuildup(sim, ctx, ctx.pendingSetPieceCutKind);
            return outputs;
          }
        } else if (isGoalCategory(cat, ctx.queued.event)) {
          // Official open-play goal -> force promote to EVENT_CLIMAX
          ctx.stage = 'actor_dribble';
          ctx.stageTimer = 0;
          setSimPhase(sim, 'EVENT_CLIMAX');
        } else {
          // Filler open-play chance -> promote if in range, otherwise discard cleanly
          const actor = atkEntities[ctx.actorSlot];
          if (
            actor &&
            !isInOwnHalf(sim, ctx.atkTeam, actor.x) &&
            distToOppGoal(sim, ctx.atkTeam, actor.x, actor.y) <= 27.0
          ) {
            ctx.stage = 'actor_dribble';
            ctx.stageTimer = 0;
            setSimPhase(sim, 'EVENT_CLIMAX');
          } else {
            sim.activeEvent = null;
            setSimPhase(sim, 'LIVE_POSSESSION');
          }
        }
      } else if (ctx.stage === 'steal') {
        const stealerSlot = findNearestActiveSlot(atkEntities, b.x, b.y, true);
        const stealer = atkEntities[stealerSlot];
        const dist = stealer ? Math.hypot(stealer.x - b.x, stealer.y - b.y) : 99;

        if (b.mode === 'CARRIED' && b.carrier?.team === ctx.atkTeam) {
          ctx.stage =
            b.carrier.slotIdx === buildupTargetSlot ? 'actor_dribble' : 'pass_to_assist';
          ctx.stageTimer = 0;
        } else if (b.mode === 'CARRIED' && b.carrier?.team === ctx.defTeam) {
          if (dist < 3.6) {
            // Physical close-range tackle steal (< 3.6 u, 0 teleport!)
            if (stealer) {
              stealer.forcedPose = 'tackle_fall';
              stealer.poseTimer = 0.25;
            }
            b.mode = 'CARRIED';
            b.carrier = { team: ctx.atkTeam, slotIdx: stealerSlot };
            b.passTarget = null;
            sim.possessionTeam = ctx.atkTeam;
            ctx.stage = stealerSlot === buildupTargetSlot ? 'actor_dribble' : 'pass_to_assist';
            ctx.stageTimer = 0;
          } else if (ctx.stageTimer >= 0.55) {
            // Turnover via misplaced physical pass from defending carrier to advanced attacker (0 teleport!)
            const turnoverSlot =
              atkEntities[buildupTargetSlot]?.active &&
              !isInOwnHalf(sim, ctx.atkTeam, atkEntities[buildupTargetSlot].x)
                ? buildupTargetSlot
                : stealerSlot;
            launchPhysicalPass(
              sim,
              b.carrier,
              { team: ctx.atkTeam, slotIdx: turnoverSlot },
              40,
              0.85,
              outputs.sounds
            );
            ctx.stageTimer = 0;
          }
        } else if (b.mode === 'HELD_BY_GK') {
          // Hurry GK release cleanly into physical pass
          b.gkHoldTimer = Math.min(b.gkHoldTimer, 0.12);
        }
      } else if (ctx.stage === 'pass_to_assist') {
        if (b.mode === 'CARRIED' && b.carrier?.team === ctx.atkTeam) {
          if (b.carrier.slotIdx === buildupTargetSlot) {
            ctx.stage = 'actor_dribble';
            ctx.stageTimer = 0;
          } else if (
            b.carrier.slotIdx !== ctx.assistSlot &&
            ctx.assistSlot !== buildupTargetSlot &&
            ctx.passesChained === 0 &&
            ctx.totalElapsed < 0.9 &&
            assister?.active
          ) {
            ctx.passesChained++;
            launchPhysicalPass(
              sim,
              b.carrier,
              { team: ctx.atkTeam, slotIdx: ctx.assistSlot },
              40,
              1.0,
              outputs.sounds
            );
            ctx.stage = 'pass_to_actor';
            ctx.stageTimer = 0;
          } else {
            ctx.passesChained++;
            launchPhysicalPass(
              sim,
              b.carrier,
              { team: ctx.atkTeam, slotIdx: buildupTargetSlot },
              41,
              1.15,
              outputs.sounds
            );
            ctx.stage = 'pass_to_actor';
            ctx.stageTimer = 0;
          }
        } else if (b.mode === 'CARRIED' && b.carrier?.team === ctx.defTeam) {
          ctx.stage = 'steal';
          ctx.stageTimer = 0;
        } else if (b.mode === 'LOOSE' && b.looseGraceTimer <= 0) {
          ctx.stage = 'steal';
          ctx.stageTimer = 0;
        }
      } else if (ctx.stage === 'pass_to_actor') {
        if (b.mode === 'CARRIED' && b.carrier) {
          if (b.carrier.team === ctx.atkTeam && b.carrier.slotIdx === buildupTargetSlot) {
            ctx.stage = 'actor_dribble';
            ctx.stageTimer = 0;
            // Only enter EVENT_CLIMAX once the striker is already inside attacking range AND inside the shot time window!
            const actorEnt = atkEntities[buildupTargetSlot];
            const actorInZone =
              actorEnt !== undefined &&
              !isInOwnHalf(sim, ctx.atkTeam, actorEnt.x) &&
              distToOppGoal(sim, ctx.atkTeam, actorEnt.x, actorEnt.y) <= ctx.maxShotDist;
            if (!ctx.pendingSetPieceCutKind && actorInZone && isWithinEventShotWindow(sim, ctx.queued)) {
              setSimPhase(sim, 'EVENT_CLIMAX');
            }
          } else if (b.carrier.team === ctx.atkTeam) {
            if (ctx.stageTimer >= 0.2) {
              ctx.passesChained++;
              launchPhysicalPass(
                sim,
                b.carrier,
                { team: ctx.atkTeam, slotIdx: buildupTargetSlot },
                41,
                1.2,
                outputs.sounds
              );
              ctx.stageTimer = 0;
            }
          } else {
            ctx.stage = 'steal';
            ctx.stageTimer = 0;
          }
        } else if (b.mode === 'LOOSE' && b.looseGraceTimer <= 0) {
          ctx.stage = 'steal';
          ctx.stageTimer = 0;
        }
      } else if (ctx.stage === 'actor_dribble') {
        if (b.mode === 'CARRIED' && b.carrier?.team === ctx.atkTeam) {
          const carrier = atkEntities[b.carrier.slotIdx];
          if (carrier) {
            const dGoal = distToOppGoal(sim, ctx.atkTeam, carrier.x, carrier.y);
            const distFromGoalLine = Math.abs(oppGoalX - carrier.x);

            if (isPenaltyPlay) {
              // Must physically reach INSIDE the rival penalty box before the penalty tackle occurs!
              const insideBox = distFromGoalLine <= 17.5 && carrier.y >= 22 && carrier.y <= 78;
              if (insideBox || (!isInOwnHalf(sim, ctx.atkTeam, carrier.x) && ctx.stageTimer >= 2.2)) {
                const nearestDefSlot = findNearestActiveSlot(defEntities, carrier.x, carrier.y, true);
                const tackler = defEntities[nearestDefSlot];
                if (tackler) {
                  tackler.forcedPose = 'tackle_fall';
                  tackler.poseTimer = 0.55;
                }
                carrier.forcedPose = 'tackle_fall';
                carrier.poseTimer = 0.65;
                b.mode = 'LOOSE';
                b.carrier = null;
                b.vx = 0;
                b.vy = 0;
                b.vz = 0;
                b.looseGraceTimer = 2.0;
                outputs.sounds.push('whistle-foul');
                ctx.stage = 'set_piece_precut';
                ctx.stageTimer = 0;
              }
            } else if (isCornerPlay) {
              // Must reach rival final third (<= 26 u), then shoot so GK/def deflects over goal line!
              if (dGoal <= 26 || (!isInOwnHalf(sim, ctx.atkTeam, carrier.x) && ctx.stageTimer >= 2.0)) {
                const deflectX = oppGoalX - dir * 2.2;
                const deflectY = ctx.cornerTopFlag ? 43 : 57;
                launchPhysicalShot(
                  sim,
                  b.carrier,
                  deflectX,
                  deflectY,
                  4.5,
                  'corner_deflect',
                  getAttackGoalSide(sim, ctx.atkTeam),
                  outputs.sounds,
                  false
                );
                ctx.stage = 'corner_deflect_shot';
                ctx.stageTimer = 0;
              }
            } else if (isFreeKickPlay) {
              // Must reach rival three-quarters (<= 29 u from goal line) before free-kick foul!
              if (
                !isInOwnHalf(sim, ctx.atkTeam, carrier.x) &&
                (distFromGoalLine <= 29.5 || ctx.stageTimer >= 2.0)
              ) {
                const nearestDefSlot = findNearestActiveSlot(defEntities, carrier.x, carrier.y, true);
                const tackler = defEntities[nearestDefSlot];
                if (tackler) {
                  tackler.forcedPose = 'tackle_fall';
                  tackler.poseTimer = 0.5;
                }
                carrier.forcedPose = 'tackle_fall';
                carrier.poseTimer = 0.6;
                b.mode = 'LOOSE';
                b.carrier = null;
                b.vx = 0;
                b.vy = 0;
                b.vz = 0;
                b.looseGraceTimer = 2.0;
                ctx.setPieceSpotX = clamp(
                  carrier.x,
                  dir === 1 ? 74 : 21,
                  dir === 1 ? 79 : 26
                );
                ctx.setPieceSpotY = clamp(carrier.y, 34, 66);
                outputs.sounds.push('whistle-foul');
                ctx.stage = 'set_piece_precut';
                ctx.stageTimer = 0;
              }
            } else {
              // Open-play shot: stay in EVENT_BUILDUP dribbling/combining near the box until
              // BOTH attacking range AND the event's shot window [triggerSec - lead, triggerSec] are reached!
              const inWindow = isWithinEventShotWindow(sim, ctx.queued);
              const inRange = !isInOwnHalf(sim, ctx.atkTeam, carrier.x) && dGoal <= 26.5;
              if (inWindow && inRange) {
                setSimPhase(sim, 'EVENT_CLIMAX');
                ctx.stageTimer = 0;
              } else if (
                !inWindow &&
                inRange &&
                ctx.passesChained < 2 &&
                ctx.stageTimer >= 0.55 &&
                assister?.active &&
                b.carrier.slotIdx !== ctx.assistSlot
              ) {
                // Reached the box ahead of the shot window -> link a crisp 1-2 combination with assister
                ctx.passesChained++;
                launchPhysicalPass(
                  sim,
                  b.carrier,
                  { team: ctx.atkTeam, slotIdx: ctx.assistSlot },
                  36,
                  0.8,
                  outputs.sounds
                );
                ctx.stage = 'pass_to_actor';
                ctx.stageTimer = 0;
              }
            }
          }
        } else if (b.mode === 'CARRIED' && b.carrier?.team === ctx.defTeam) {
          ctx.stage = 'steal';
          ctx.stageTimer = 0;
        } else if (b.mode === 'LOOSE' && b.looseGraceTimer <= 0) {
          ctx.stage = 'steal';
          ctx.stageTimer = 0;
        }
      }
    }
  } else if (sim.phase === 'EVENT_CLIMAX' && sim.activeEvent) {
    const ctx = sim.activeEvent;
    ctx.stageTimer += dt;
    ctx.totalElapsed += dt;
    const goalSide = getAttackGoalSide(sim, ctx.atkTeam);
    const oppGoalX = getAttackGoalX(sim, ctx.atkTeam);
    const dir = getAttackDir(sim, ctx.atkTeam);
    const defGk = getTeamEntities(sim, ctx.defTeam)[0];
    const climaxTimedOut = sim.phaseElapsedSec >= WATCHDOG_CLIMAX_SEC - 0.06;

    const fireOpenPlayShot = (shooterSlot: number) => {
      let outcome: NonNullable<BallPhysicsState['shotOutcome']> = 'miss';
      let endX = oppGoalX + dir * 1.6;
      let endY = ctx.shotTargetY;
      let peakZ = 5.0;

      if (ctx.queued.category === 'goal') {
        outcome = 'goal';
        endX = oppGoalX + dir * GOAL_NET_TARGET_DEPTH_X; // 102.5 right / -2.5 left deep inside net
        endY = clamp(ctx.shotTargetY, GOAL_SAFE_MIN_Y, GOAL_SAFE_MAX_Y); // >= 2.2 u clear of both posts
        peakZ = 4.2;
      } else if (ctx.queued.category === 'save') {
        outcome = ctx.isCatchSave ? 'save_catch' : 'save_dive';
        // Strictly in front of goal line (x ≈ 98.0 right / 2.0 left; NEVER crosses into net!)
        endX = oppGoalX - dir * 2.0;
        endY =
          outcome === 'save_catch'
            ? clamp(defGk?.y ?? 50, 42.5, 57.5)
            : clamp(ctx.shotTargetY, 42.5, 57.5);
        peakZ = 5.0;
      } else if (ctx.queued.category === 'woodwork') {
        outcome = 'woodwork';
        // Strictly hits post/bar in front of goal line (x = 99.8 right / 0.2 left) and bounces out
        endX = oppGoalX - dir * 0.2;
        endY = ctx.shotTargetY < 50 ? GOAL_MOUTH_TOP_Y + 0.1 : GOAL_MOUTH_BOTTOM_Y - 0.1;
        peakZ = 6.2;
      } else {
        outcome = 'miss';
        endX = oppGoalX + dir * 1.6;
        endY = ctx.shotTargetY < 50 ? 33.5 : 66.5;
        peakZ = 5.2;
      }

      launchPhysicalShot(
        sim,
        { team: ctx.atkTeam, slotIdx: shooterSlot },
        endX,
        endY,
        peakZ,
        outcome,
        goalSide,
        outputs.sounds
      );
      ctx.stage = 'shot';
      ctx.stageTimer = 0;
    };

    const inShotWindow = isWithinEventShotWindow(sim, ctx.queued);

    // Pre-watchdog safety for goals: if we haven't shot by 1.45s inside EVENT_CLIMAX,
    // IMMEDIATELY launch a real physical SHOT_FLIGHT (NEVER emit a phantom goal without a shot!).
    // Launching at <= 1.45s leaves >= 0.95s before WATCHDOG_CLIMAX_SEC (2.4s) for the ball to cross the line!
    if (
      !ctx.shotLaunched &&
      b.mode !== 'SHOT_FLIGHT' &&
      isGoalCategory(ctx.queued.category, ctx.queued.event) &&
      sim.phaseElapsedSec >= 1.45 &&
      inShotWindow
    ) {
      const fallbackSlot =
        b.carrier && b.carrier.team === ctx.atkTeam ? b.carrier.slotIdx : ctx.actorSlot;
      fireOpenPlayShot(fallbackSlot);
    } else if (climaxTimedOut) {
      // Strict EVENT_CLIMAX watchdog (<= 2.4s):
      // NEVER emit a phantom goal from CARRIED or before crossing the goal line!
      if (b.mode === 'SHOT_FLIGHT') {
        if (b.shotOutcome !== 'goal') {
          resolveShotImpact(sim, outputs);
        }
        // For a goal still in SHOT_FLIGHT, allow remaining flight frames to physically cross the goal line
      } else if (isGoalCategory(ctx.queued.category, ctx.queued.event)) {
        const fallbackSlot =
          b.carrier && b.carrier.team === ctx.atkTeam ? b.carrier.slotIdx : ctx.actorSlot;
        fireOpenPlayShot(fallbackSlot);
      } else {
        sim.activeEvent = null;
        setSimPhase(sim, 'LIVE_POSSESSION');
      }
    } else if (ctx.stage === 'corner_cross_flight') {
      // Corner cross just arrived in the box (or took > 1.25s) -> execute close-range header/volley!
      const headerReady =
        (b.mode === 'CARRIED' && b.carrier?.team === ctx.atkTeam) ||
        (sim.phaseElapsedSec >= 1.25 && !isInOwnHalf(sim, ctx.atkTeam, b.x));
      if (headerReady) {
        const headerRef =
          b.carrier && b.carrier.team === ctx.atkTeam
            ? b.carrier
            : { team: ctx.atkTeam, slotIdx: ctx.actorSlot };
        const isCornerGoal = ctx.queued.category === 'corner_goal';
        if (isCornerGoal) {
          launchPhysicalShot(
            sim,
            headerRef,
            oppGoalX + dir * GOAL_NET_TARGET_DEPTH_X,
            clamp(ctx.shotTargetY, GOAL_SAFE_MIN_Y, GOAL_SAFE_MAX_Y),
            3.6,
            'goal',
            goalSide,
            outputs.sounds
          );
        } else {
          const r = nextRand(sim);
          const outcome: NonNullable<BallPhysicsState['shotOutcome']> =
            r < 0.45 ? 'save_dive' : r < 0.65 ? 'save_catch' : r < 0.8 ? 'woodwork' : 'miss';
          const endX =
            outcome === 'save_catch' || outcome === 'save_dive'
              ? oppGoalX - dir * 2.0
              : outcome === 'woodwork'
                ? oppGoalX - dir * 0.2
                : oppGoalX + dir * 1.5;
          const endY =
            outcome === 'save_catch'
              ? clamp(defGk?.y ?? 50, 42.5, 57.5)
              : outcome === 'save_dive'
                ? clamp(ctx.shotTargetY, 42.5, 57.5)
                : outcome === 'woodwork'
                  ? ctx.shotTargetY < 50
                    ? GOAL_MOUTH_TOP_Y + 0.1
                    : GOAL_MOUTH_BOTTOM_Y - 0.1
                  : ctx.shotTargetY < 50
                    ? 34
                    : 66;
          launchPhysicalShot(
            sim,
            headerRef,
            endX,
            endY,
            4.4,
            outcome,
            goalSide,
            outputs.sounds
          );
        }
        ctx.stage = 'shot';
        ctx.stageTimer = 0;
      }
    } else if (ctx.stage === 'actor_dribble') {
      const atkEntities = getTeamEntities(sim, ctx.atkTeam);
      const shooter = atkEntities[ctx.actorSlot];
      const shooterDGoal = shooter
        ? distToOppGoal(sim, ctx.atkTeam, shooter.x, shooter.y)
        : 99;
      const ballDGoal = distToOppGoal(sim, ctx.atkTeam, b.x, b.y);
      const shooterInOwnHalf = shooter ? isInOwnHalf(sim, ctx.atkTeam, shooter.x) : true;

      // Normal gate (<= maxShotDist), relaxing up to 27.0 u after 1.0s in climax so edge-of-box never stalls
      const effectiveMaxDist = sim.phaseElapsedSec >= 1.0 ? 27.0 : ctx.maxShotDist;

      const inValidShotZone =
        shooter !== undefined &&
        !shooterInOwnHalf &&
        shooterDGoal <= effectiveMaxDist &&
        ballDGoal <= Math.min(27.5, effectiveMaxDist + 2.0) &&
        b.mode === 'CARRIED' &&
        b.carrier?.team === ctx.atkTeam &&
        b.carrier.slotIdx === ctx.actorSlot;

      // Fallback if another active attacker has the ball inside valid shot zone after 1.1s
      const carrierEnt =
        b.mode === 'CARRIED' && b.carrier?.team === ctx.atkTeam
          ? atkEntities[b.carrier.slotIdx]
          : undefined;
      const carrierValidFallback =
        sim.phaseElapsedSec >= 1.1 &&
        carrierEnt !== undefined &&
        !isInOwnHalf(sim, ctx.atkTeam, carrierEnt.x) &&
        distToOppGoal(sim, ctx.atkTeam, carrierEnt.x, carrierEnt.y) <= 27.0;

      if (inValidShotZone && inShotWindow && ctx.stageTimer >= 0.18) {
        fireOpenPlayShot(ctx.actorSlot);
      } else if (carrierValidFallback && inShotWindow && b.carrier) {
        fireOpenPlayShot(b.carrier.slotIdx);
      } else if (
        b.mode === 'CARRIED' &&
        b.carrier?.team === ctx.atkTeam &&
        b.carrier.slotIdx !== ctx.actorSlot
      ) {
        launchPhysicalPass(
          sim,
          b.carrier,
          { team: ctx.atkTeam, slotIdx: ctx.actorSlot },
          41,
          1.1,
          outputs.sounds
        );
      } else if (
        (b.mode === 'CARRIED' && b.carrier?.team === ctx.defTeam) ||
        (b.mode === 'LOOSE' && b.looseGraceTimer <= 0)
      ) {
        // Ball got stripped or loose: for filler abort cleanly; for official goal return to steal buildup
        if (isOfficialQueuedEvent(ctx.queued)) {
          setSimPhase(sim, 'EVENT_BUILDUP');
          ctx.stage = 'steal';
          ctx.stageTimer = 0;
        } else {
          sim.activeEvent = null;
          setSimPhase(sim, 'LIVE_POSSESSION');
        }
      }
    }
  } else if (sim.phase === 'EVENT_RESOLUTION' && sim.activeEvent) {
    const ctx = sim.activeEvent;
    ctx.stageTimer += dt;
    ctx.totalElapsed += dt;
    const resTimedOut = sim.phaseElapsedSec >= WATCHDOG_RESOLUTION_SEC - 0.08;

    if (isGoalCategory(ctx.queued.category, ctx.queued.event)) {
      if (!ctx.overlayFired && ctx.stageTimer >= 1.1) {
        ctx.overlayFired = true;
        outputs.goalOverlayEvent = ctx.queued.event;
      }
      // Headless / watchdog safety: if goal overlay wasn't handled externally within 2.8s, cut to kickoff!
      if (resTimedOut) {
        if (!ctx.impactFired) {
          ctx.impactFired = true;
          sim.revealedIds.add(ctx.queued.id);
          outputs.revealedEventIds.push(ctx.queued.id);
        }
        if (!ctx.overlayFired) {
          ctx.overlayFired = true;
          outputs.goalOverlayEvent = ctx.queued.event;
        }
        triggerPostOverlayKickoff(sim, ctx.defTeam);
      }
    } else if (
      ctx.queued.category === 'miss' ||
      ctx.queued.event.kind === 'penalty_missed' ||
      b.shotOutcome === 'miss'
    ) {
      if (ctx.stageTimer >= 0.85 || resTimedOut) {
        sim.activeEvent = null;
        setSimPhase(sim, 'SET_PIECE_CUT');
        sim.setPieceCut = {
          kind: 'goal_kick',
          atkTeam: ctx.defTeam,
          elapsed: 0,
          duration: SET_PIECE_CUT_DURATION_SEC,
          snapped: false,
          queuedEvent: null,
        };
      }
    } else {
      if ((b.mode !== 'HELD_BY_GK' && ctx.stageTimer >= 0.9) || resTimedOut) {
        if (b.mode === 'HELD_BY_GK' && b.gkHoldTeam) {
          const defTeam = b.gkHoldTeam;
          const targetSlot = pickOpenEscapeReceiver(sim, defTeam, 0);
          b.gkHoldTeam = null;
          launchPhysicalPass(
            sim,
            { team: defTeam, slotIdx: 0 },
            { team: defTeam, slotIdx: targetSlot },
            34,
            1.1,
            outputs.sounds
          );
        }
        sim.activeEvent = null;
        setSimPhase(sim, 'LIVE_POSSESSION');
      }
    }
  } else if (
    (sim.phase === 'EVENT_BUILDUP' ||
      sim.phase === 'EVENT_CLIMAX' ||
      sim.phase === 'EVENT_RESOLUTION') &&
    !sim.activeEvent
  ) {
    // Defensive guard: impossible to linger in an event phase with null activeEvent
    setSimPhase(sim, 'LIVE_POSSESSION');
  }

  // ---------------------------------------------------------------------------
  // STRICT 0-TELEPORT BALL PHYSICS SAFEGUARD (outside SET_PIECE_CUT)
  // ---------------------------------------------------------------------------
  if (sim.phase !== 'SET_PIECE_CUT') {
    const stepDx = sim.ball.x - frameStartBallX;
    const stepDy = sim.ball.y - frameStartBallY;
    const stepDist = Math.hypot(stepDx, stepDy);
    const maxStep = MAX_BALL_SPEED_U_PER_SEC * dt + 0.15;
    if (stepDist > maxStep && stepDist > 0.0001) {
      sim.ballTeleportClamps++;
      sim.ball.x = frameStartBallX + (stepDx / stepDist) * maxStep;
      sim.ball.y = frameStartBallY + (stepDy / stepDist) * maxStep;
    }
    const instBallSpeed = Math.hypot(sim.ball.x - frameStartBallX, sim.ball.y - frameStartBallY) / dt;
    if (instBallSpeed > sim.peakLiveBallSpeed) {
      sim.peakLiveBallSpeed = instBallSpeed;
    }
  }

  // ---------------------------------------------------------------------------
  // PHASE D: STEER ALL 22 PLAYERS + REFEREE WITH STRICT KINEMATIC CLAMPS
  // ---------------------------------------------------------------------------
  // Protect ball carrier and active buildup/climax striker from repulsion stalemates!
  const protectedKeys = new Set<string>();
  if (b.carrier) {
    protectedKeys.add(`${b.carrier.team}:${b.carrier.slotIdx}`);
  }
  if (
    sim.activeEvent &&
    (sim.phase === 'EVENT_BUILDUP' || sim.phase === 'EVENT_CLIMAX')
  ) {
    protectedKeys.add(`${sim.activeEvent.atkTeam}:${sim.activeEvent.actorSlot}`);
    protectedKeys.add(`${sim.activeEvent.atkTeam}:${sim.activeEvent.assistSlot}`);
  }
  const { homeSep, awaySep } = computeAntiOverlapVectors(sim.home, sim.away, protectedKeys);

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
    const dir = getAttackDir(sim, team);
    const oppGoalX = getAttackGoalX(sim, team);
    const ownGoalX = getDefendGoalX(sim, team);
    const ownGoalSide: 'left' | 'right' = dir === 1 ? 'left' : 'right';
    const inPoss = sim.possessionTeam === team;
    const mBias = (isHome ? sim.homeMentalityBias : sim.awayMentalityBias) * dir;
    const ctx = sim.activeEvent;

    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      if (!ent.active) continue;
      const anchor = anchors[i];
      const baseX = toTeamPitchX(sim, team, anchor.x);
      const baseY = toTeamPitchY(sim, team, anchor.y);

      let tx = baseX;
      let ty = baseY;
      let maxSpd = MAX_SPEED_JOG;
      let maxAcc = MAX_ACCEL_DEFAULT;
      let forcedFacing: 1 | -1 | undefined;

      // 1. Goalkeeper lateral tracking under bar (<= 10.8 u/s, half-aware!)
      if (anchor.role === 'gk') {
        const goalX = ownGoalX + dir * 3.8;
        const ballClose = Math.abs(b.x - ownGoalX) < 34;
        tx = goalX + (ballClose ? 2.6 * dir : 0.6 * dir);
        if (b.mode === 'SHOT_FLIGHT' && b.shotGoalSide === ownGoalSide) {
          if (b.shotOutcome === 'goal') {
            // Beaten goalkeeper: dives late / wrong-footed away from the shot line so ball cleanly enters net!
            const beatenY =
              b.shotEndY < 50 ? Math.min(58, b.shotEndY + 6.5) : Math.max(42, b.shotEndY - 6.5);
            ty = clamp(beatenY, 41.5, 58.5);
            maxSpd = MAX_SPEED_GK * 0.72;
            const shotProgress = b.shotElapsed / Math.max(0.08, b.shotDuration);
            if (shotProgress >= 0.48 && !ent.forcedPose) {
              ent.forcedPose = 'gk_dive';
              ent.poseTimer = 0.9;
            }
          } else {
            ty = clamp(b.shotEndY, 40.5, 59.5);
            maxSpd = MAX_SPEED_GK;
          }
        } else {
          ty = clamp(50 + ballNormY * 8.2, 41, 59);
          maxSpd = MAX_SPEED_GK;
        }
        forcedFacing = dir;
      }
      // 2. Penalty run-up (only taker moves, everyone else stays behind arc)
      else if (sim.phase === 'SET_PIECE_EXECUTE' && sim.setPieceCut?.kind === 'penalty') {
        if (ctx && ctx.atkTeam === team && ctx.actorSlot === i) {
          const spotX = xFromOppGoal(sim, team, 11.5);
          tx = spotX - dir * 1.0;
          ty = 50;
          maxSpd = 10.5;
          forcedFacing = dir;
        } else {
          tx = ent.x;
          ty = ent.y;
          maxSpd = 2.0;
          forcedFacing = ctx ? getAttackDir(sim, ctx.atkTeam) : dir;
        }
      }
      // 3. Goal celebration run (scorer + assister toward attacking corner!)
      else if (
        sim.phase === 'EVENT_RESOLUTION' &&
        ctx &&
        isGoalCategory(ctx.queued.category, ctx.queued.event) &&
        ctx.atkTeam === team &&
        (i === ctx.actorSlot || i === ctx.assistSlot)
      ) {
        tx = i === ctx.actorSlot ? ctx.celebTargetX : ctx.celebTargetX - dir * 4.5;
        ty =
          i === ctx.actorSlot
            ? ctx.celebTargetY
            : ctx.celebTargetY + (ctx.celebTargetY < 50 ? 5 : -5);
        maxSpd = 13.0;
      }
      // 4. Foul approach tackler OR restart taker walking to dead ball during ref_card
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
      } else if (
        sim.phase === 'EVENT_BUILDUP' &&
        ctx &&
        ctx.stage === 'ref_card' &&
        ((ctx.queued.category === 'foul_card' && ctx.defTeam === team) ||
          (ctx.queued.category === 'injury_sub' && ctx.atkTeam === team)) &&
        i === findNearestActiveSlot(entities, b.x, b.y, true)
      ) {
        tx = b.x;
        ty = b.y;
        maxSpd = MAX_SPEED_JOG;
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
      // 6. Active event protagonist (and assister) driving into attacking pocket / box (including late-arriving mids!)
      else if (
        (sim.phase === 'EVENT_BUILDUP' || sim.phase === 'EVENT_CLIMAX') &&
        ctx &&
        ctx.atkTeam === team &&
        ctx.queued.category !== 'foul_card' &&
        ctx.queued.category !== 'injury_sub' &&
        (i === ctx.actorSlot || i === ctx.assistSlot)
      ) {
        const isCarrying =
          b.mode === 'CARRIED' && b.carrier?.team === team && b.carrier.slotIdx === i;
        if (i === ctx.actorSlot) {
          tx = isCarrying ? xFromOppGoal(sim, team, 12.5) : ctx.pocketX;
          ty = isCarrying ? lerp(ent.y, clamp(ctx.pocketY, 35, 65), 0.5) : ctx.pocketY;
          maxSpd = isCarrying ? 13.8 : MAX_SPEED_SPRINT;
          maxAcc = MAX_ACCEL_SPRINT;
        } else {
          // Assister pushes into progressive channel near the box
          tx = isCarrying ? ctx.pocketX : xFromOppGoal(sim, team, 22);
          ty = isCarrying ? ctx.pocketY : clamp(ctx.pocketY + (ctx.pocketY < 50 ? 12 : -12), 20, 80);
          maxSpd = isCarrying ? MAX_SPEED_DRIBBLE : 14.5;
          maxAcc = MAX_ACCEL_SPRINT;
        }
      }
      // 7. Ball carrier dribbling naturally into open space (<= 12.0 u/s)
      else if (b.mode === 'CARRIED' && b.carrier?.team === team && b.carrier.slotIdx === i) {
        tx = clamp(ent.x + sim.dribbleDirX * 14, 10, 90);
        ty = clamp(ent.y + sim.dribbleDirY * 10, 12, 88);
        maxSpd = MAX_SPEED_DRIBBLE;
      }
      // 8. Pass receiver meeting the incoming ball cleanly
      else if (
        b.mode === 'PASS_FLIGHT' &&
        b.passTarget?.team === team &&
        b.passTarget.slotIdx === i
      ) {
        tx = lerp(ent.x, b.x, 0.35) + dir * 3.2;
        ty = lerp(ent.y, b.y, 0.35);
        maxSpd = MAX_SPEED_SPRINT * 0.88;
      }
      // 9. Nearest defender pressing the ball (<= 15.2 u/s)
      else if (
        sim.pressingSlot?.team === team &&
        sim.pressingSlot.slotIdx === i &&
        sim.phase !== 'SET_PIECE_EXECUTE'
      ) {
        tx = b.x - dir * 1.5;
        ty = b.y + (ent.y < b.y ? -1.4 : 1.4);
        maxSpd = 15.2;
        maxAcc = MAX_ACCEL_SPRINT;
      }
      // 10. Loose ball chase by nearest player
      else if (
        b.mode === 'LOOSE' &&
        b.looseGraceTimer < 0.5 &&
        b.x >= 0 &&
        b.x <= 100 &&
        i === findNearestActiveSlot(entities, b.x, b.y, true)
      ) {
        tx = b.x;
        ty = b.y;
        maxSpd = MAX_SPEED_SPRINT;
        maxAcc = MAX_ACCEL_SPRINT;
      }
      // 11. Organic tactical team movement + channel runs (half-aware!)
      else {
        const roleShift = anchor.role === 'def' ? 15 : anchor.role === 'mid' ? 22 : 26;
        const possPush = inPoss ? 5.5 * dir : -4.0 * dir;
        tx = baseX + ballNormX * roleShift + possPush + mBias;
        ty = baseY + ballNormY * 14;

        if (inPoss && anchor.role === 'fwd') {
          const intoOppHalf = !isInOwnHalf(sim, team, b.x);
          if (intoOppHalf) {
            tx = lerp(tx, oppGoalX - dir * 15, 0.35);
            ty += Math.sin(sim.simTimeSec * 1.4 + i * 2.1) * 5.0;
            maxSpd = 13.8;
          }
        }
        tx += Math.cos(sim.simTimeSec * 1.15 + i * 1.9) * 1.1;
        ty += Math.sin(sim.simTimeSec * 1.3 + i * 2.3) * 1.2;

        // Anti-scrum corridor clearance: idle non-pressing teammates/defenders step clear
        // of the ball carrier's immediate 8.5 u bubble so 4-5 players never clump together!
        const distToBall = Math.hypot(ent.x - b.x, ent.y - b.y);
        if (distToBall < 8.5 && sim.phase !== 'SET_PIECE_EXECUTE') {
          const awayX = ent.x - b.x;
          const awayY = ent.y - b.y;
          const awayD = Math.max(0.2, Math.hypot(awayX, awayY));
          tx = clamp(tx + (awayX / awayD) * 7.5, 8, 92);
          ty = clamp(ty + (awayY / awayD) * 7.5, 10, 90);
        }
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

  // Steer Referee with strict speed/accel cap (half-aware offset behind play)
  {
    const ref = sim.referee;
    if (ref.cardTimer > 0) {
      ref.cardTimer = Math.max(0, ref.cardTimer - dt);
      if (ref.cardTimer <= 0) ref.mode = 'run';
    }
    const ctx = sim.activeEvent;
    const isRefCardStage = ctx?.stage === 'ref_card';
    const possDir = getAttackDir(sim, sim.possessionTeam);
    const refTx = isRefCardStage
      ? clamp(ctx.setPieceSpotX - possDir * 3.5, 10, 90)
      : clamp(b.x - possDir * 11, 22, 78);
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
    isGoalCategory(sim.activeEvent.queued.category, sim.activeEvent.queued.event);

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

/**
 * Fixed-timestep deterministic wrapper (`FIXED_SIM_DT = 1 / 60`) around `stepMatchSimulation`.
 * Guarantees identical trajectories, shots & impact frames across variable frame rates (e.g. 30 vs 60 FPS)
 * so watching the same match twice in Diferido reproduces the exact same visual choreography.
 */
export function stepMatchSimulationFixed(
  sim: MatchSimState,
  rawDt: number,
  inputs: MatchSimStepInputs
): MatchSimStepOutputs {
  if (inputs.isPaused || sim.phase === 'FULLTIME' || sim.phase === 'HALFTIME_WAIT') {
    sim.lastStepTargetMatchSec = Math.max(sim.lastStepTargetMatchSec, inputs.targetMatchSec);
    return stepMatchSimulation(sim, FIXED_SIM_DT, inputs);
  }

  const clampedRaw = Math.min(0.08, Math.max(0, rawDt));
  sim.dtAccumulator += clampedRaw;
  const maxSubSteps = 5;
  const subSteps = Math.min(maxSubSteps, Math.floor((sim.dtAccumulator + 1e-9) / FIXED_SIM_DT));

  if (subSteps <= 0) {
    // No sub-step due yet (e.g. 120Hz monitor mid-step): preserve current clock-hold status cleanly
    const isGoalActive =
      sim.activeEvent !== null &&
      isGoalCategory(sim.activeEvent.queued.category, sim.activeEvent.queued.event);
    const holdMatchClock =
      isGoalActive &&
      sim.activeEvent !== null &&
      (sim.phase === 'EVENT_RESOLUTION' ||
        sim.matchSec >= sim.activeEvent.queued.triggerSec - 0.12);
    return {
      sounds: [],
      revealedEventIds: [],
      goalOverlayEvent: null,
      halftimeOverlayEvent: null,
      fulltimeReached: false,
      holdMatchClock,
    };
  }

  const prevTarget = sim.lastStepTargetMatchSec;
  const nextTarget = Math.max(prevTarget, inputs.targetMatchSec);

  const merged: MatchSimStepOutputs = {
    sounds: [],
    revealedEventIds: [],
    goalOverlayEvent: null,
    halftimeOverlayEvent: null,
    fulltimeReached: false,
    holdMatchClock: false,
  };

  for (let s = 0; s < subSteps; s++) {
    sim.dtAccumulator = Math.max(0, sim.dtAccumulator - FIXED_SIM_DT);
    const frac = (s + 1) / subSteps;
    const stepTarget = prevTarget + (nextTarget - prevTarget) * frac;
    sim.lastStepTargetMatchSec = stepTarget;
    const stepOut = stepMatchSimulation(sim, FIXED_SIM_DT, {
      ...inputs,
      targetMatchSec: stepTarget,
    });
    if (stepOut.sounds.length > 0) merged.sounds.push(...stepOut.sounds);
    if (stepOut.revealedEventIds.length > 0) {
      merged.revealedEventIds.push(...stepOut.revealedEventIds);
    }
    if (stepOut.goalOverlayEvent && !merged.goalOverlayEvent) {
      merged.goalOverlayEvent = stepOut.goalOverlayEvent;
    }
    if (stepOut.halftimeOverlayEvent && !merged.halftimeOverlayEvent) {
      merged.halftimeOverlayEvent = stepOut.halftimeOverlayEvent;
    }
    if (stepOut.fulltimeReached) {
      merged.fulltimeReached = true;
    }
    merged.holdMatchClock = stepOut.holdMatchClock;
    if (merged.fulltimeReached || merged.goalOverlayEvent || merged.halftimeOverlayEvent) {
      break;
    }
  }

  // Prevent spiral-of-death if tab was backgrounded without discarding legitimate single-step remainder
  if (sim.dtAccumulator > FIXED_SIM_DT * 3) {
    sim.dtAccumulator = 0;
  }

  return merged;
}
