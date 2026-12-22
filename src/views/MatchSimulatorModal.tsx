import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FastForward, Radio, RotateCcw, Tv, Volume2, VolumeX, X } from 'lucide-react';
import type { Club, MatchEvent, MatchRecord, MatchVisualMode, Player } from '../types/game';
import {
  buildReplayTimelineForMatch,
  computePartialMatchStats,
  getMatchDurationMinutesLabel,
  getMatchDurationSec,
  getSynchronizedMatchMinute,
  TOTAL_MATCH_MINUTES,
} from '../engine/matchSimulator';
import { getTrustedNow } from '../utils/trustedClock';
import {
  buildEnrichedVisualTimeline,
  type VisualMatchEvent,
} from '../engine/matchVisualTimeline';
import {
  classifyVisualEvent,
  getVisualEventId,
} from '../engine/matchPlayDirector';
import { resolveMatchKitPalette } from '../utils/matchSpritePalette';
import {
  playMatchSfx,
  stopMatchAudio,
  warmupMatchAudio,
} from '../utils/matchAudio';
import { ClubCrest } from '../components/ClubCrest';
import { CountryFlag } from '../components/CountryFlag';
import { getTierFromOvr, PlayerAvatar } from '../components/PlayerAvatar';
import { isAudioMuted, setAudioMuted } from '../components/AudioFx';
import { MatchPitchCanvas2D } from '../components/MatchPitchCanvas2D';
import { MatchPitchCanvas, type PitchSlotVisual } from './MatchPitchCanvas';
import { MatchPreviewView, type ArcadeReadyControlProps } from './MatchPreviewView';
import { MatchSummaryView } from './MatchSummaryView';

interface MatchSimulatorModalProps {
  match: MatchRecord;
  mode?: 'default' | 'replay' | 'broadcast';
  homeClub: Club;
  awayClub: Club;
  homePlayers: Player[];
  awayPlayers: Player[];
  homeRank: number;
  awayRank: number;
  currentRound: number;
  myClubId: string;
  isDemo: boolean;
  isAdmin: boolean;
  isArcade?: boolean;
  matchVisualMode?: MatchVisualMode;
  isFeaturedMatch?: boolean;
  clubStaffEnabled?: boolean;
  extraRevenueEnabled?: boolean;
  arcadeReady?: ArcadeReadyControlProps;
  busyAction?: string | null;
  isLaunchingMatch?: boolean;
  nowMs: number;
  onStartMatch: (forceStart?: boolean) => void;
  onMatchSeen?: (matchId: string) => void;
  onAdjustLineup: () => void;
  onSettleRound: () => Promise<boolean> | void;
  onClose: () => void;
}

type VisualPause =
  | { type: 'goal'; event: VisualMatchEvent }
  | { type: 'halftime'; homeScore: number; awayScore: number };

const GOAL_PAUSE_MS = 4500;
const HALFTIME_PAUSE_MS = 4000;
const ARCADE_25D_GOAL_PAUSE_MS = 2000;
const ARCADE_25D_HALFTIME_PAUSE_MS = 1800;
const ARCADE_2D_GOAL_PAUSE_MS = 1600;
const ARCADE_2D_HALFTIME_PAUSE_MS = 1500;

function isFeedEvent(ev: VisualMatchEvent): boolean {
  return (
    ev.kind === 'kickoff' ||
    ev.kind === 'goal' ||
    ev.kind === 'penalty_goal' ||
    ev.kind === 'penalty_missed' ||
    ev.kind === 'yellow_card' ||
    ev.kind === 'red_card' ||
    ev.kind === 'injury' ||
    ev.kind === 'substitution' ||
    ev.kind === 'shot_saved' ||
    ev.kind === 'halftime' ||
    ev.kind === 'fulltime' ||
    ev.visualKind === 'chance_saved' ||
    ev.visualKind === 'woodwork' ||
    ev.visualKind === 'chance_missed' ||
    ev.visualKind === 'corner' ||
    ev.visualKind === 'free_kick'
  );
}

function getEventBadge(ev: VisualMatchEvent): { icon: string; accent: string; label: string } {
  if (ev.visualKind === 'woodwork') {
    return { icon: '🥅', accent: 'text-[#FDBA74] bg-[#EA580C]/20 border-[#FB923C]/45', label: '¡AL PALO!' };
  }
  if (ev.visualKind === 'chance_saved') {
    return { icon: '🧤', accent: 'text-[#7DD3FC] bg-[#0284C7]/20 border-[#38BDF8]/45', label: 'PARADÓN' };
  }
  if (ev.visualKind === 'chance_missed') {
    return { icon: '⚡', accent: 'text-[#CBD5E1] bg-[#334155]/35 border-[#94A3B8]/40', label: 'OCASIÓN' };
  }
  if (ev.visualKind === 'corner') {
    return { icon: '🚩', accent: 'text-[#5EEAD4] bg-[#0F766E]/25 border-[#2DD4BF]/40', label: 'CÓRNER' };
  }
  if (ev.visualKind === 'free_kick') {
    return { icon: '🎯', accent: 'text-[#FDE047] bg-[#CA8A04]/20 border-[#EAB308]/40', label: 'FALTA' };
  }
  switch (ev.kind) {
    case 'goal':
      if (ev.setPieceGoalKind === 'corner_goal') {
        return { icon: '🚩', accent: 'text-[#FDE047] bg-[#FDE047]/15 border-[#FDE047]/40', label: 'GOL · CÓRNER' };
      }
      if (ev.setPieceGoalKind === 'free_kick_goal') {
        return { icon: '🎯', accent: 'text-[#FDE047] bg-[#FDE047]/15 border-[#FDE047]/40', label: 'GOL · FALTA' };
      }
      return { icon: '⚽', accent: 'text-[#FDE047] bg-[#FDE047]/15 border-[#FDE047]/40', label: 'GOL' };
    case 'penalty_goal':
      return { icon: '🎯', accent: 'text-[#FDE047] bg-[#FDE047]/15 border-[#FDE047]/40', label: 'PENALTI · GOL' };
    case 'penalty_missed':
      return { icon: '🎯', accent: 'text-[#FCA5A5] bg-[#EF4444]/15 border-[#EF4444]/40', label: 'PENALTI FALLADO' };
    case 'yellow_card':
      return { icon: '🟨', accent: 'text-[#FDE047] bg-[#EAB308]/12 border-[#EAB308]/35', label: 'AMARILLA' };
    case 'red_card':
      return { icon: '🟥', accent: 'text-[#FCA5A5] bg-[#DC2626]/20 border-[#DC2626]/45', label: 'ROJA' };
    case 'injury':
      return { icon: '🚑', accent: 'text-[#FDBA74] bg-[#EA580C]/15 border-[#EA580C]/40', label: 'LESIÓN' };
    case 'substitution':
      return { icon: '🔄', accent: 'text-[#7DD3FC] bg-[#0284C7]/20 border-[#38BDF8]/45', label: 'CAMBIO' };
    case 'shot_saved':
      return { icon: '🧤', accent: 'text-[#7DD3FC] bg-[#0284C7]/15 border-[#38BDF8]/35', label: 'PARADA' };
    case 'halftime':
      return { icon: '⏱️', accent: 'text-[#86EFAC] bg-[#15803D]/20 border-[#15803D]/45', label: 'DESCANSO' };
    case 'fulltime':
      return { icon: '⏱️', accent: 'text-[#86EFAC] bg-[#15803D]/20 border-[#15803D]/45', label: 'FINAL' };
    default:
      return { icon: '⏱️', accent: 'text-[#9BB0A4] bg-[#1B2E24] border-[#2C4236]', label: 'INICIO' };
  }
}

export function computeMatchCanvasKey(
  matchId: string,
  mode: 'default' | 'replay' | 'broadcast',
  visualMode: MatchVisualMode,
  sessionSeq: number
): string {
  return `${matchId}_${mode}_${visualMode}_${sessionSeq}`;
}

export function isMatchCanvasReadyForKey(
  visualMode: MatchVisualMode,
  matchCanvasKey: string,
  readyMatchKey: string | null
): boolean {
  return visualMode === '2d' || readyMatchKey === matchCanvasKey;
}

export function computeBroadcastClockTick(params: {
  startRefMs: number;
  clockNowMs: number;
  pausedOffsetMs: number;
  matchDurationSec: number;
  matchDurationMs: number;
}): { elapsedSec: number; nextMinute: number } {
  const effectiveNow = params.clockNowMs - params.pausedOffsetMs;
  const elapsedSec = Math.max(
    0,
    Math.min(params.matchDurationSec, (effectiveNow - params.startRefMs) / 1000)
  );
  const nextMinute = getSynchronizedMatchMinute(
    params.startRefMs,
    effectiveNow,
    1,
    params.matchDurationMs
  );
  return { elapsedSec, nextMinute };
}

export const MatchSimulatorModal: React.FC<MatchSimulatorModalProps> = ({
  match,
  mode = 'default',
  homeClub,
  awayClub,
  homePlayers,
  awayPlayers,
  homeRank,
  awayRank,
  currentRound,
  myClubId,
  isDemo,
  isAdmin,
  isArcade = false,
  matchVisualMode = '2d',
  isFeaturedMatch = false,
  clubStaffEnabled = false,
  extraRevenueEnabled = false,
  arcadeReady,
  busyAction,
  isLaunchingMatch = false,
  nowMs,
  onStartMatch,
  onMatchSeen,
  onAdjustLineup,
  onSettleRound,
  onClose,
}) => {
  const isReplay = mode === 'replay';
  const isDeferredPlayback = mode === 'replay' || mode === 'broadcast';
  const visualMode: MatchVisualMode = matchVisualMode === '25d' ? '25d' : '2d';
  const is2D = visualMode === '2d';
  const durationConfig = { gameMode: isArcade ? ('arcade' as const) : ('classic' as const), matchVisualMode: visualMode };
  const matchDurationSec = getMatchDurationSec(durationConfig);
  const matchDurationMs = matchDurationSec * 1000;
  const matchDurationLabel = getMatchDurationMinutesLabel(durationConfig);
  const goalPauseMs = isArcade
    ? is2D
      ? ARCADE_2D_GOAL_PAUSE_MS
      : ARCADE_25D_GOAL_PAUSE_MS
    : GOAL_PAUSE_MS;
  const halftimePauseMs = isArcade
    ? is2D
      ? ARCADE_2D_HALFTIME_PAUSE_MS
      : ARCADE_25D_HALFTIME_PAUSE_MS
    : HALFTIME_PAUSE_MS;

  const baseTimeline = useMemo(
    () => (isDeferredPlayback ? buildReplayTimelineForMatch(match, homeClub, awayClub) : match.timeline),
    [awayClub, homeClub, isDeferredPlayback, match]
  );

  // 2.5D enriches on the fly with 5..9 suspense chances; 2D keeps the pure official match acta
  const activeTimeline: VisualMatchEvent[] = useMemo(
    () =>
      is2D
        ? baseTimeline.map((e) => ({ ...e }))
        : buildEnrichedVisualTimeline(
            match,
            baseTimeline,
            homeClub,
            awayClub,
            homePlayers,
            awayPlayers
          ),
    [awayClub, awayPlayers, baseTimeline, homeClub, homePlayers, is2D, match]
  );

  const kitPalette = useMemo(
    () => resolveMatchKitPalette(homeClub, awayClub),
    [awayClub, homeClub]
  );

  const computeInitialSec = (): number => {
    if (isDeferredPlayback) return 0;
    if (match.status === 'finished') return matchDurationSec;
    if (match.status === 'live') {
      return Math.max(0, Math.min(matchDurationSec, (getTrustedNow() - match.scheduledAt) / 1000));
    }
    return 0;
  };

  const computeInitialMinute = (): number => {
    if (isDeferredPlayback) return 0;
    if (match.status === 'finished') return TOTAL_MATCH_MINUTES;
    if (match.status === 'live') {
      return getSynchronizedMatchMinute(match.scheduledAt, getTrustedNow(), 1, matchDurationMs);
    }
    return 0;
  };

  const [sessionSeq, setSessionSeq] = useState(0);
  const matchCanvasKey = computeMatchCanvasKey(match.id, mode, visualMode, sessionSeq);
  const sessionIdentity = `${match.id}::${mode}`;
  const [syncedSessionIdentity, setSyncedSessionIdentity] = useState(sessionIdentity);
  const [openedFromScheduledMatchId, setOpenedFromScheduledMatchId] = useState<string | null>(
    () => (match.status === 'scheduled' ? match.id : null)
  );
  const [readyMatchKey, setReadyMatchKey] = useState<string | null>(null);
  const isCanvasReady = isMatchCanvasReadyForKey(visualMode, matchCanvasKey, readyMatchKey);
  const [initialMatchSec, setInitialMatchSec] = useState<number>(computeInitialSec);
  const [targetMatchSec, setTargetMatchSec] = useState<number>(computeInitialSec);
  const [currentMinute, setCurrentMinute] = useState<number>(computeInitialMinute);
  const [revealedEventIds, setRevealedEventIds] = useState<Set<string>>(() => {
    const initSec = computeInitialSec();
    const set = new Set<string>();
    for (let i = 0; i < activeTimeline.length; i++) {
      const ev = activeTimeline[i];
      const evSec = (ev.minute / TOTAL_MATCH_MINUTES) * matchDurationSec;
      if (initSec > 1.5 ? evSec <= initSec : ev.kind === 'kickoff' && ev.minute <= 1) {
        set.add(getVisualEventId(ev, i));
      }
    }
    return set;
  });
  const [visualPause, setVisualPause] = useState<VisualPause | null>(null);
  const [postOverlayKickoff, setPostOverlayKickoff] = useState<{
    seq: number;
    team: 'home' | 'away';
  } | null>(null);
  const [muted, setMuted] = useState(isAudioMuted());
  const [settledClicked, setSettledClicked] = useState(isDeferredPlayback || isArcade || match.status === 'finished');
  const [skippedToEnd, setSkippedToEnd] = useState(!isDeferredPlayback && match.status === 'finished');
  const [fulltimeReached, setFulltimeReached] = useState(
    () => !isDeferredPlayback && (match.status === 'finished' || computeInitialSec() >= matchDurationSec)
  );

  // Refs for pause accounting & clock holding (never re-trigger simulation restarts!)
  const replayStartedAtRef = useRef<number>(getTrustedNow());
  const clockAnchoredKeyRef = useRef<string | null>(null);
  const pausedOffsetMsRef = useRef(0);
  const pauseStartedAtRef = useRef<number | null>(null);
  const holdStartedAtRef = useRef<number | null>(null);
  const holdMatchClockRef = useRef(false);
  const fulltimeOverdueSinceRef = useRef<number | null>(null);
  const pauseTimeoutRef = useRef<number | null>(null);
  const feedScrollRef = useRef<HTMLDivElement | null>(null);
  const prevMatchStatusRef = useRef(match.status);
  const markedSeenRef = useRef<string | null>(null);
  const triggered2DKeysRef = useRef<Set<string>>(new Set());
  const visualPauseRef = useRef(visualPause);
  visualPauseRef.current = visualPause;

  // Preload hybrid match SFX on mount & stop cleanly on unmount
  useEffect(() => {
    warmupMatchAudio();
    return () => {
      stopMatchAudio();
    };
  }, []);

  // Lock background body scroll while Match Center modal is mounted (compensating scrollbar width)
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

  // Reset session cleanly ONLY when opening a different match or toggling replay/broadcast mode
  useEffect(() => {
    setSyncedSessionIdentity(sessionIdentity);
    if (match.status === 'scheduled') {
      setOpenedFromScheduledMatchId(match.id);
    } else if (isDeferredPlayback) {
      setOpenedFromScheduledMatchId(null);
    }
    markedSeenRef.current = null;
    pausedOffsetMsRef.current = 0;
    pauseStartedAtRef.current = null;
    holdStartedAtRef.current = null;
    holdMatchClockRef.current = false;
    fulltimeOverdueSinceRef.current = null;
    setVisualPause(null);
    setPostOverlayKickoff(null);

    if (isDeferredPlayback) {
      replayStartedAtRef.current = getTrustedNow();
      triggered2DKeysRef.current = new Set();
      setInitialMatchSec(0);
      setTargetMatchSec(0);
      setCurrentMinute(0);
      setSkippedToEnd(false);
      setFulltimeReached(false);
      setSettledClicked(true);
      const initSet = new Set<string>();
      activeTimeline.forEach((ev, i) => {
        if (ev.kind === 'kickoff' && ev.minute <= 1) initSet.add(getVisualEventId(ev, i));
      });
      setRevealedEventIds(initSet);
    } else if (match.status === 'live') {
      const initSec = Math.max(
        0,
        Math.min(matchDurationSec, (getTrustedNow() - match.scheduledAt) / 1000)
      );
      const mNow = getSynchronizedMatchMinute(
        match.scheduledAt,
        getTrustedNow(),
        1,
        matchDurationMs
      );
      const initSet = new Set<string>();
      const past2D = new Set<string>();
      activeTimeline.forEach((ev, i) => {
        const id = getVisualEventId(ev, i);
        const evSec = (ev.minute / TOTAL_MATCH_MINUTES) * matchDurationSec;
        if (initSec > 1.5 ? evSec <= initSec : ev.kind === 'kickoff' && ev.minute <= 1) {
          initSet.add(id);
        }
        if (ev.minute < mNow) {
          past2D.add(id);
        }
      });
      triggered2DKeysRef.current = past2D;
      setInitialMatchSec(initSec);
      setTargetMatchSec(initSec);
      setCurrentMinute(mNow);
      setRevealedEventIds(initSet);
      setSkippedToEnd(false);
      setFulltimeReached(initSec >= matchDurationSec);
      setSettledClicked(false);
    } else if (match.status === 'finished') {
      triggered2DKeysRef.current = new Set();
      setInitialMatchSec(matchDurationSec);
      setTargetMatchSec(matchDurationSec);
      setCurrentMinute(TOTAL_MATCH_MINUTES);
      setSkippedToEnd(true);
      setFulltimeReached(true);
      setSettledClicked(true);
    } else {
      triggered2DKeysRef.current = new Set();
      setInitialMatchSec(0);
      setTargetMatchSec(0);
      setCurrentMinute(0);
      setSkippedToEnd(false);
      setFulltimeReached(false);
      setSettledClicked(false);
    }

    return () => {
      if (pauseTimeoutRef.current !== null) {
        window.clearTimeout(pauseTimeoutRef.current);
        pauseTimeoutRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isArcade, isDeferredPlayback, match.id, matchDurationMs, visualMode]);

  // Smooth transition when Previa -> Live occurs inside the same open modal
  useEffect(() => {
    if (isDeferredPlayback) return;
    if (prevMatchStatusRef.current === 'scheduled' && match.status === 'live') {
      pausedOffsetMsRef.current = 0;
      pauseStartedAtRef.current = null;
      holdStartedAtRef.current = null;
      holdMatchClockRef.current = false;
      fulltimeOverdueSinceRef.current = null;
      triggered2DKeysRef.current = new Set();
      setVisualPause(null);
      setPostOverlayKickoff(null);
      setSkippedToEnd(false);
      setFulltimeReached(false);
      setInitialMatchSec(0);
      setTargetMatchSec(0);
      setCurrentMinute(0);
      const initSet = new Set<string>();
      activeTimeline.forEach((ev, i) => {
        if (ev.kind === 'kickoff' && ev.minute <= 1) initSet.add(getVisualEventId(ev, i));
      });
      setRevealedEventIds(initSet);
      setSessionSeq((s) => s + 1);
      if (is2D) {
        playMatchSfx('whistle-start');
      }
    }
    if (match.status === 'finished') {
      // Never leak final summary while waiting for Arcade broadcast handoff from Previa
      if (isArcade && openedFromScheduledMatchId === match.id) {
        prevMatchStatusRef.current = match.status;
        return;
      }
      setSettledClicked(true);
      setCurrentMinute(TOTAL_MATCH_MINUTES);
      setSkippedToEnd(true);
      setFulltimeReached(true);
    }
    prevMatchStatusRef.current = match.status;
  }, [activeTimeline, is2D, isArcade, isDeferredPlayback, match.id, match.status, openedFromScheduledMatchId]);

  const playerLookup = useMemo(() => {
    const map = new Map<string, Player>();
    for (const p of homePlayers) map.set(p.id, p);
    for (const p of awayPlayers) map.set(p.id, p);
    return map;
  }, [awayPlayers, homePlayers]);

  // Synchronous anti-spoiler guard:
  // 1) If the modal was opened in Previa (`scheduled`) and Arcade just settled `match.status === 'finished'`
  //    before App flips `mode -> 'broadcast'`, NEVER flash `summary` or final score for even 1 frame!
  // 2) If `mode` just switched to `broadcast`/`replay` before the reset effect runs (`isFreshSessionRender`),
  //    ignore stale `skippedToEnd`/`fulltimeReached` so Frame 0 ALWAYS renders `0 - 0` in `'live'`.
  const isFreshSessionRender = syncedSessionIdentity !== sessionIdentity;
  const isPendingArcadeBroadcast = Boolean(
    !isDeferredPlayback &&
      isArcade &&
      openedFromScheduledMatchId === match.id &&
      match.status === 'finished'
  );
  const isTransitioningNeutral = Boolean(
    isPendingArcadeBroadcast || (isLaunchingMatch && !isDeferredPlayback && match.status !== 'live')
  );
  const effectiveSkippedToEnd = isFreshSessionRender
    ? !isDeferredPlayback && match.status === 'finished' && !isPendingArcadeBroadcast
    : skippedToEnd;
  const effectiveFulltimeReached = isFreshSessionRender
    ? !isDeferredPlayback &&
      !isPendingArcadeBroadcast &&
      (match.status === 'finished' || computeInitialSec() >= matchDurationSec)
    : fulltimeReached;
  const effectiveCurrentMinute = isFreshSessionRender ? computeInitialMinute() : currentMinute;

  const viewPhase: 'preview' | 'launching' | 'live' | 'summary' = isTransitioningNeutral
    ? 'launching'
    : isDeferredPlayback
      ? match.forfeit || effectiveSkippedToEnd || (effectiveFulltimeReached && !visualPause)
        ? 'summary'
        : 'live'
      : match.status === 'scheduled'
        ? 'preview'
        : match.forfeit ||
            match.status === 'finished' ||
            effectiveSkippedToEnd ||
            (effectiveFulltimeReached && !visualPause)
          ? 'summary'
          : 'live';

  // Mark match seen in localStorage (0 Firestore writes) once the user reaches post-match summary
  useEffect(() => {
    if (viewPhase === 'summary' && markedSeenRef.current !== match.id) {
      markedSeenRef.current = match.id;
      onMatchSeen?.(match.id);
    }
  }, [match.id, onMatchSeen, viewPhase]);

  // Called once by MatchPitchCanvas as soon as stadium & sprite bank are ready to paint frame 0.
  // Keyed directly to `matchCanvasKey` so parent reset effects can NEVER race or overwrite readiness!
  const handlePitchReady = useCallback(() => {
    setReadyMatchKey(matchCanvasKey);
  }, [matchCanvasKey]);

  // Safety fallback: if any 2.5D network image stalls, never leave a match frozen at 0'
  useEffect(() => {
    if (viewPhase !== 'live' || is2D || isCanvasReady) return;
    const fallbackTimer = window.setTimeout(() => {
      setReadyMatchKey(matchCanvasKey);
    }, 1500);
    return () => window.clearTimeout(fallbackTimer);
  }, [is2D, isCanvasReady, matchCanvasKey, viewPhase]);

  // Lightweight broadcast clock driver
  // - In 2.5D mode: `MatchPitchCanvas` `simRef` owns all 60 FPS physics, event reveals & overlays.
  // - In 2D mode: classic clock drives official acta events, Goal/Halftime overlays & SFX directly.
  useEffect(() => {
    if (viewPhase !== 'live') return;
    if (isDeferredPlayback && !isCanvasReady) return;

    // Anchor kickoff clock strictly to 0'00" on the exact moment the canvas becomes ready
    if (isDeferredPlayback && clockAnchoredKeyRef.current !== matchCanvasKey) {
      clockAnchoredKeyRef.current = matchCanvasKey;
      replayStartedAtRef.current = getTrustedNow();
      pausedOffsetMsRef.current = 0;
      pauseStartedAtRef.current = null;
      holdStartedAtRef.current = null;
      holdMatchClockRef.current = false;
      fulltimeOverdueSinceRef.current = null;
      setTargetMatchSec(0);
      setCurrentMinute(0);
    }

    const timer = window.setInterval(() => {
      if (visualPauseRef.current !== null) return;

      const startRefMs = isDeferredPlayback ? replayStartedAtRef.current : match.scheduledAt;
      const clockNow = getTrustedNow();

      // Safety cap on holdMatchClockRef (<= 4.5s) so a goal buildup can NEVER freeze the match clock forever
      if (holdMatchClockRef.current) {
        const heldMs =
          holdStartedAtRef.current !== null ? Math.max(0, clockNow - holdStartedAtRef.current) : 0;
        if (heldMs >= 4500) {
          pausedOffsetMsRef.current += heldMs;
          holdStartedAtRef.current = null;
          holdMatchClockRef.current = false;
        }
      }

      const { elapsedSec, nextMinute } = computeBroadcastClockTick({
        startRefMs,
        clockNowMs: clockNow,
        pausedOffsetMs: pausedOffsetMsRef.current,
        matchDurationSec,
        matchDurationMs,
      });

      if (!holdMatchClockRef.current) {
        setTargetMatchSec(elapsedSec);
        setCurrentMinute((prev) => (nextMinute > prev ? nextMinute : prev));
      } else if (elapsedSec >= matchDurationSec) {
        setTargetMatchSec(matchDurationSec);
      }

      // Independent 2.5D fulltime safety watchdog:
      // Guarantees transition to post-match summary within <= 1.0s of 90+4'
      // (or <= 4.0s strict grace if an official goal is actively finishing at 90+3'/90+4').
      if (!is2D) {
        if (elapsedSec >= matchDurationSec) {
          if (fulltimeOverdueSinceRef.current === null) {
            fulltimeOverdueSinceRef.current = clockNow;
          }
          const overdueMs = clockNow - fulltimeOverdueSinceRef.current;
          const maxGraceMs = holdMatchClockRef.current ? 4000 : 1000;
          if (overdueMs >= maxGraceMs) {
            fulltimeOverdueSinceRef.current = null;
            holdMatchClockRef.current = false;
            holdStartedAtRef.current = null;
            setRevealedEventIds((prev) => {
              const next = new Set(prev);
              activeTimeline.forEach((ev, i) => {
                if (!ev.isVisualDerived) next.add(getVisualEventId(ev, i));
              });
              return next;
            });
            playMatchSfx('whistle-fulltime');
            setCurrentMinute(TOTAL_MATCH_MINUTES);
            setFulltimeReached(true);
          }
        } else {
          fulltimeOverdueSinceRef.current = null;
        }
        return;
      }

      if (holdMatchClockRef.current) return;

      if (is2D) {
        for (let i = 0; i < activeTimeline.length; i++) {
          const ev = activeTimeline[i];
          if (ev.minute > nextMinute) break;
          const id = getVisualEventId(ev, i);
          if (triggered2DKeysRef.current.has(id)) continue;
          triggered2DKeysRef.current.add(id);

          if (ev.kind === 'goal' || ev.kind === 'penalty_goal') {
            playMatchSfx('goal-roar');
            pauseStartedAtRef.current = clockNow;
            setCurrentMinute(ev.minute);
            setVisualPause({ type: 'goal', event: ev });
            if (pauseTimeoutRef.current !== null) window.clearTimeout(pauseTimeoutRef.current);
            pauseTimeoutRef.current = window.setTimeout(() => {
              if (pauseStartedAtRef.current !== null) {
                const resumeNow = getTrustedNow();
                pausedOffsetMsRef.current += Math.max(0, resumeNow - pauseStartedAtRef.current);
                pauseStartedAtRef.current = null;
              }
              setVisualPause(null);
            }, goalPauseMs);
            return;
          }

          if (ev.kind === 'halftime') {
            playMatchSfx('whistle-start');
            pauseStartedAtRef.current = clockNow;
            setCurrentMinute(45);
            setVisualPause({
              type: 'halftime',
              homeScore: ev.homeScore,
              awayScore: ev.awayScore,
            });
            if (pauseTimeoutRef.current !== null) window.clearTimeout(pauseTimeoutRef.current);
            pauseTimeoutRef.current = window.setTimeout(() => {
              if (pauseStartedAtRef.current !== null) {
                const resumeNow = getTrustedNow();
                pausedOffsetMsRef.current += Math.max(0, resumeNow - pauseStartedAtRef.current);
                pauseStartedAtRef.current = null;
              }
              setVisualPause(null);
              setCurrentMinute((m) => Math.max(m, 46));
              playMatchSfx('whistle-start');
            }, halftimePauseMs);
            return;
          }

          if (ev.kind === 'fulltime') {
            playMatchSfx('whistle-fulltime');
            setCurrentMinute(TOTAL_MATCH_MINUTES);
            setFulltimeReached(true);
            return;
          }

          if (ev.kind === 'yellow_card' || ev.kind === 'red_card' || ev.kind === 'injury') {
            playMatchSfx('whistle-foul');
          } else if (ev.kind === 'shot_saved') {
            playMatchSfx('save');
          } else if (ev.kind === 'kickoff' && ev.minute <= 1) {
            playMatchSfx('whistle-start');
          }
        }

        if (elapsedSec >= matchDurationSec) {
          playMatchSfx('whistle-fulltime');
          setCurrentMinute(TOTAL_MATCH_MINUTES);
          setFulltimeReached(true);
        }
      }
    }, 100);

    return () => window.clearInterval(timer);
  }, [
    activeTimeline,
    goalPauseMs,
    halftimePauseMs,
    is2D,
    isCanvasReady,
    isDeferredPlayback,
    match.scheduledAt,
    matchCanvasKey,
    matchDurationMs,
    matchDurationSec,
    viewPhase,
  ]);

  const eventMinuteById = useMemo(() => {
    const map = new Map<string, number>();
    activeTimeline.forEach((ev, idx) => {
      map.set(getVisualEventId(ev, idx), ev.minute);
    });
    return map;
  }, [activeTimeline]);

  // One-shot callbacks driven directly by `MatchPitchCanvas`'s persistent `simRef`
  const handleEventsRevealed = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      let maxRevealedMinute = 0;
      for (const id of ids) {
        const m = eventMinuteById.get(id);
        if (typeof m === 'number' && m > maxRevealedMinute) {
          maxRevealedMinute = m;
        }
      }
      if (maxRevealedMinute > 0) {
        setCurrentMinute((prev) => Math.max(prev, maxRevealedMinute));
      }
      setRevealedEventIds((prev) => {
        const next = new Set(prev);
        for (const id of ids) next.add(id);
        return next;
      });
    },
    [eventMinuteById]
  );

  const handleHoldClockChange = useCallback(
    (hold: boolean) => {
      const clockNow = getTrustedNow();
      if (hold && !holdMatchClockRef.current) {
        holdMatchClockRef.current = true;
        holdStartedAtRef.current = clockNow;
      } else if (!hold && holdMatchClockRef.current) {
        holdMatchClockRef.current = false;
        if (holdStartedAtRef.current !== null) {
          pausedOffsetMsRef.current += Math.max(0, clockNow - holdStartedAtRef.current);
          holdStartedAtRef.current = null;
        }
      }
    },
    []
  );

  const handleGoalOverlay = useCallback(
    (ev: VisualMatchEvent) => {
      if (pauseTimeoutRef.current !== null) {
        window.clearTimeout(pauseTimeoutRef.current);
      }
      const clockNow = getTrustedNow();
      // Fold any pre-overlay goal celebration hold cleanly into pausedOffsetMsRef
      if (holdMatchClockRef.current && holdStartedAtRef.current !== null) {
        pausedOffsetMsRef.current += Math.max(0, clockNow - holdStartedAtRef.current);
        holdStartedAtRef.current = null;
        holdMatchClockRef.current = false;
      }
      pauseStartedAtRef.current = clockNow;
      setCurrentMinute((prev) => Math.max(prev, ev.minute));
      setVisualPause({ type: 'goal', event: ev });

      pauseTimeoutRef.current = window.setTimeout(() => {
        if (pauseStartedAtRef.current !== null) {
          const resumeNow = getTrustedNow();
          pausedOffsetMsRef.current += Math.max(0, resumeNow - pauseStartedAtRef.current);
          pauseStartedAtRef.current = null;
        }
        setVisualPause(null);
        // Trigger clean 220ms TV-cut center-spot kickoff for the conceding team!
        setPostOverlayKickoff((prev) => ({
          seq: (prev?.seq ?? 0) + 1,
          team: ev.team === 'home' ? 'away' : 'home',
        }));
      }, goalPauseMs);
    },
    [goalPauseMs]
  );

  const handleHalftimeOverlay = useCallback(
    (ev: VisualMatchEvent) => {
      if (pauseTimeoutRef.current !== null) {
        window.clearTimeout(pauseTimeoutRef.current);
      }
      const clockNow = getTrustedNow();
      pauseStartedAtRef.current = clockNow;
      setCurrentMinute(45);
      setVisualPause({
        type: 'halftime',
        homeScore: ev.homeScore,
        awayScore: ev.awayScore,
      });

      pauseTimeoutRef.current = window.setTimeout(() => {
        if (pauseStartedAtRef.current !== null) {
          const resumeNow = getTrustedNow();
          pausedOffsetMsRef.current += Math.max(0, resumeNow - pauseStartedAtRef.current);
          pauseStartedAtRef.current = null;
        }
        setVisualPause(null);
        setCurrentMinute((m) => Math.max(m, 46));
        // Clean 220ms TV-cut 2nd-half kickoff!
        setPostOverlayKickoff((prev) => ({
          seq: (prev?.seq ?? 0) + 1,
          team: 'away',
        }));
      }, halftimePauseMs);
    },
    [halftimePauseMs]
  );

  const handleFulltimeReached = useCallback(() => {
    setCurrentMinute(TOTAL_MATCH_MINUTES);
    setFulltimeReached(true);
  }, []);

  const skipToFullTime = () => {
    if (pauseTimeoutRef.current !== null) {
      window.clearTimeout(pauseTimeoutRef.current);
      pauseTimeoutRef.current = null;
    }
    stopMatchAudio();
    holdMatchClockRef.current = false;
    holdStartedAtRef.current = null;
    fulltimeOverdueSinceRef.current = null;
    setVisualPause(null);
    setCurrentMinute(TOTAL_MATCH_MINUTES);
    setFulltimeReached(true);
    setSkippedToEnd(true);
    if (markedSeenRef.current !== match.id) {
      markedSeenRef.current = match.id;
      onMatchSeen?.(match.id);
    }
  };

  // Visible events:
  // - Frame 0 fresh deferred session: strictly kickoff only (0 goals revealed -> guaranteed 0 - 0!)
  // - 2D classic mode: official acta events up to effectiveCurrentMinute
  // - 2.5D mode: zero-spoiler events revealed on their exact physical impact frame
  const visibleEvents = useMemo(() => {
    if (isFreshSessionRender && isDeferredPlayback) {
      return activeTimeline.filter((ev) => ev.kind === 'kickoff' && ev.minute <= 1);
    }
    return is2D
      ? activeTimeline.filter((ev) => ev.minute <= effectiveCurrentMinute)
      : activeTimeline.filter((ev, idx) => {
          const cat = classifyVisualEvent(ev);
          if (cat !== null) {
            return revealedEventIds.has(getVisualEventId(ev, idx));
          }
          return ev.minute <= effectiveCurrentMinute;
        });
  }, [activeTimeline, effectiveCurrentMinute, is2D, isDeferredPlayback, isFreshSessionRender, revealedEventIds]);

  // Key broadcast feed events (chronological order for right-side live panel)
  const feedEvents = useMemo(
    () => visibleEvents.filter(isFeedEvent),
    [visibleEvents]
  );

  const latestEvent = is2D
    ? visibleEvents[visibleEvents.length - 1] ?? activeTimeline[0]
    : feedEvents[feedEvents.length - 1] ??
      visibleEvents[visibleEvents.length - 1] ??
      activeTimeline[0];

  // Smooth autoscroll of side event feed when new key events arrive
  useEffect(() => {
    const el = feedScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [feedEvents.length]);

  // Active red cards & live pitch slot states + live slot IDs (empty slots, expulsions, and injury substitutions)
  const { homeRedCards, awayRedCards, homeSlotStates, awaySlotStates, homeLiveSlotIds, awayLiveSlotIds } = useMemo(() => {
    let hRed = 0;
    let aRed = 0;
    const hStates: PitchSlotVisual[] = Array.from({ length: 11 }, (_, idx) => ({
      active: match.lineups ? match.lineups.home[idx] !== null : true,
      isSub: false,
    }));
    const aStates: PitchSlotVisual[] = Array.from({ length: 11 }, (_, idx) => ({
      active: match.lineups ? match.lineups.away[idx] !== null : true,
      isSub: false,
    }));
    const hIds: (string | null)[] = match.lineups
      ? Array.from({ length: 11 }, (_, idx) => match.lineups!.home[idx] ?? null)
      : Array.from({ length: 11 }, (_, idx) => homeClub.tactics.starterIds[idx] ?? null);
    const aIds: (string | null)[] = match.lineups
      ? Array.from({ length: 11 }, (_, idx) => match.lineups!.away[idx] ?? null)
      : Array.from({ length: 11 }, (_, idx) => awayClub.tactics.starterIds[idx] ?? null);

    const findSlotIdx = (
      ids: (string | null)[],
      states: PitchSlotVisual[],
      ev: MatchEvent
    ): number => {
      if (typeof ev.slotIndex === 'number' && ev.slotIndex >= 0 && ev.slotIndex < 11) {
        return ev.slotIndex;
      }
      if (ev.playerId) {
        const idx = ids.indexOf(ev.playerId);
        if (idx >= 0) return idx;
      }
      for (let i = 10; i >= 1; i--) {
        if (states[i].active) return i;
      }
      return -1;
    };

    for (const ev of visibleEvents) {
      const states = ev.team === 'home' ? hStates : ev.team === 'away' ? aStates : null;
      const ids = ev.team === 'home' ? hIds : ev.team === 'away' ? aIds : null;
      if (!states || !ids) continue;

      if (ev.kind === 'red_card') {
        if (ev.team === 'home') hRed++;
        else aRed++;
        const idx = findSlotIdx(ids, states, ev);
        if (idx >= 0) {
          states[idx] = { active: false, isSub: false };
          ids[idx] = null;
        }
      } else if (ev.kind === 'injury' && ev.forcedSub) {
        const idx = findSlotIdx(ids, states, ev);
        if (idx >= 0) {
          states[idx] = { active: false, isSub: false };
          ids[idx] = null;
        }
      } else if (ev.kind === 'substitution') {
        const idx = findSlotIdx(ids, states, ev);
        if (idx >= 0) {
          states[idx] = { active: true, isSub: true };
          ids[idx] = ev.subInPlayerId ?? ids[idx];
        }
      }
    }
    return {
      homeRedCards: hRed,
      awayRedCards: aRed,
      homeSlotStates: hStates,
      awaySlotStates: aStates,
      homeLiveSlotIds: hIds,
      awayLiveSlotIds: aIds,
    };
  }, [awayClub.tactics.starterIds, homeClub.tactics.starterIds, match.lineups, visibleEvents]);

  // First-half stats for Halftime overlay
  const halftimeStats = useMemo(
    () => (visualPause?.type === 'halftime' ? computePartialMatchStats(activeTimeline, 45) : null),
    [activeTimeline, visualPause?.type]
  );

  // Formatted broadcast clock label
  const clockLabel = useMemo(() => {
    if (viewPhase === 'preview') return `PREVIA · J${match.round}`;
    if (viewPhase === 'launching') return `PREPARANDO · J${match.round}`;
    if (viewPhase === 'summary') return `FINAL · J${match.round}`;
    if (visualPause?.type === 'halftime') return `DESCANSO · 45'`;
    if (effectiveCurrentMinute <= 45) return `1ª PARTE · ${effectiveCurrentMinute}'`;
    if (effectiveCurrentMinute <= 90) return `2ª PARTE · ${effectiveCurrentMinute}'`;
    return `2ª PARTE · 90+${effectiveCurrentMinute - 90}'`;
  }, [effectiveCurrentMinute, match.round, viewPhase, visualPause?.type]);

  // Strict zero-spoiler scoreboard derivation:
  // In 'live', derive score exclusively from already-revealed goal events (so Frame 0 is ALWAYS 0 - 0).
  // In 'launching', always show 0 - 0 (never leak match.homeScore / match.awayScore).
  const liveScoreFromVisible = useMemo(() => {
    let h = 0;
    let a = 0;
    for (const ev of visibleEvents) {
      if (ev.kind === 'goal' || ev.kind === 'penalty_goal') {
        if (ev.team === 'home') h += 1;
        else if (ev.team === 'away') a += 1;
      }
    }
    return { home: h, away: a };
  }, [visibleEvents]);

  const displayedHomeScore =
    viewPhase === 'summary'
      ? match.homeScore
      : viewPhase === 'live'
        ? liveScoreFromVisible.home
        : 0;
  const displayedAwayScore =
    viewPhase === 'summary'
      ? match.awayScore
      : viewPhase === 'live'
        ? liveScoreFromVisible.away
        : 0;

  // Resolve scorer info for Goal Celebration Overlay
  const goalOverlayData = useMemo(() => {
    if (visualPause?.type !== 'goal') return null;
    const ev = visualPause.event;
    const club = ev.team === 'home' ? homeClub : awayClub;
    const scorer = ev.playerId ? playerLookup.get(ev.playerId) : undefined;
    return { ev, club, scorer };
  }, [awayClub, homeClub, playerLookup, visualPause]);

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Match Center · Partido"
    >
      <div className="w-full max-w-5xl max-h-[94dvh] sm:max-h-[90dvh] bg-[#0F1B15] border border-[#283E33] dark:border-[#94C5A5]/30 rounded-2xl overflow-hidden text-white shadow-2xl flex flex-col">
        {/* Broadcast Scoreboard Header (Always pinned; stacked crest+name on mobile for full readability) */}
        <div className="shrink-0 px-3 sm:px-6 py-3 sm:py-4 bg-gradient-to-r from-[#0B1410] via-[#112119] to-[#0B1410] border-b border-[#24392E] grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-5">
          {/* Home Team */}
          <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3.5 min-w-0 text-center sm:text-left">
            <span className="sm:hidden shrink-0">
              <ClubCrest
                primaryColor={homeClub.primaryColor}
                secondaryColor={homeClub.secondaryColor}
                shortName={homeClub.shortName}
                crest={homeClub.crest}
                crestShape={homeClub.crestShape}
                crestPattern={homeClub.crestPattern}
                size={36}
              />
            </span>
            <span className="hidden sm:inline-flex shrink-0">
              <ClubCrest
                primaryColor={homeClub.primaryColor}
                secondaryColor={homeClub.secondaryColor}
                shortName={homeClub.shortName}
                crest={homeClub.crest}
                crestShape={homeClub.crestShape}
                crestPattern={homeClub.crestPattern}
                size={44}
              />
            </span>
            <div className="min-w-0 w-full">
              <div className="font-display text-sm sm:text-2xl font-bold leading-tight line-clamp-2 sm:truncate text-white">
                {homeClub.clubName}
              </div>
              <div className="hidden sm:block text-xs text-[#8DA497] truncate">
                Local · {homeClub.tactics.formation}
                {homeRedCards > 0 && viewPhase === 'live' && (
                  <span className="ml-1.5 text-[#FCA5A5] font-mono">🟥×{homeRedCards}</span>
                )}
              </div>
              {homeRedCards > 0 && viewPhase === 'live' && (
                <div className="sm:hidden text-[10px] text-[#FCA5A5] font-mono">🟥×{homeRedCards}</div>
              )}
            </div>
          </div>

          {/* Center Score & Broadcast Clock */}
          <div className="text-center shrink-0 px-1.5 sm:px-2">
            <div
              className="font-mono text-2xl sm:text-4xl font-bold tabular-nums tracking-wider text-white leading-none whitespace-nowrap"
              data-testid="match-score"
            >
              {viewPhase === 'preview' ? 'VS' : `${displayedHomeScore} - ${displayedAwayScore}`}
            </div>
            <div className="mt-1.5 inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-0.5 rounded-full bg-[#162920] border border-[#294336] text-[10px] sm:text-xs font-mono font-semibold text-[#86EFAC] tabular-nums whitespace-nowrap">
              {viewPhase === 'live' && !visualPause && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
              )}
              {clockLabel}
            </div>
          </div>

          {/* Away Team */}
          <div className="flex flex-col-reverse sm:flex-row items-center gap-1.5 sm:gap-3.5 min-w-0 sm:justify-end text-center sm:text-right">
            <div className="min-w-0 w-full">
              <div className="font-display text-sm sm:text-2xl font-bold leading-tight line-clamp-2 sm:truncate text-white">
                {awayClub.clubName}
              </div>
              <div className="hidden sm:block text-xs text-[#8DA497] truncate">
                {awayRedCards > 0 && viewPhase === 'live' && (
                  <span className="mr-1.5 text-[#FCA5A5] font-mono">🟥×{awayRedCards}</span>
                )}
                Visitante · {awayClub.tactics.formation}
              </div>
              {awayRedCards > 0 && viewPhase === 'live' && (
                <div className="sm:hidden text-[10px] text-[#FCA5A5] font-mono">🟥×{awayRedCards}</div>
              )}
            </div>
            <span className="sm:hidden shrink-0">
              <ClubCrest
                primaryColor={awayClub.primaryColor}
                secondaryColor={awayClub.secondaryColor}
                shortName={awayClub.shortName}
                crest={awayClub.crest}
                crestShape={awayClub.crestShape}
                crestPattern={awayClub.crestPattern}
                size={36}
              />
            </span>
            <span className="hidden sm:inline-flex shrink-0">
              <ClubCrest
                primaryColor={awayClub.primaryColor}
                secondaryColor={awayClub.secondaryColor}
                shortName={awayClub.shortName}
                crest={awayClub.crest}
                crestShape={awayClub.crestShape}
                crestPattern={awayClub.crestPattern}
                size={44}
              />
            </span>
          </div>
        </div>

        {/* Sub-Toolbar (Always pinned; Sound & Close strictly right-aligned) */}
        <div className="shrink-0 px-3 sm:px-5 py-2 bg-[#13221A] border-b border-[#24392E] flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {viewPhase === 'live' && (
              <>
                {isReplay ? (
                  <span
                    data-testid="match-replay-badge"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#1C2A35] border border-[#38BDF8]/45 text-[#7DD3FC] font-mono text-[11px] font-bold tracking-wide whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    DIFERIDO
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#1B3025] text-[#86EFAC] font-mono text-[11px] font-semibold whitespace-nowrap shrink-0">
                    <Radio className="w-3.5 h-3.5 animate-pulse shrink-0" />
                    En directo
                  </span>
                )}
                <button
                  type="button"
                  onClick={skipToFullTime}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#1F3429] hover:bg-[#2A4537] border border-[#325142] text-[#FDE047] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Saltar la animación y ver directamente el marcador y el resumen del partido"
                >
                  <FastForward className="w-3.5 h-3.5 shrink-0" />
                  Ir al Final
                </button>
              </>
            )}
            {viewPhase === 'preview' && (
              <span className="text-[#9BB0A4] font-medium truncate">
                Match Center · Previa de la Jornada {match.round}
              </span>
            )}
            {viewPhase === 'launching' && (
              <span className="text-[#86EFAC] font-medium truncate">
                Match Center · Preparando retransmisión en directo...
              </span>
            )}
            {viewPhase === 'summary' && (
              <span className="text-[#86EFAC] font-medium truncate">
                Match Center · Acta Final, Estadísticas y MVP
              </span>
            )}
            {isFeaturedMatch && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7]/15 border border-[#F5C84B]/55 text-[#FDE047] font-mono text-[10px] font-bold whitespace-nowrap shrink-0">
                <Tv className="w-3 h-3" />
                PARTIDAZO TV
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0 ml-auto">
            <button
              type="button"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                setAudioMuted(next);
                if (next) stopMatchAudio();
              }}
              aria-label={muted ? 'Activar audio' : 'Silenciar audio'}
              className="p-1.5 rounded-lg hover:bg-[#1F3128] text-[#9BB0A4] hover:text-white cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                stopMatchAudio();
                onClose();
              }}
              aria-label="Cerrar Match Center"
              className="p-1.5 rounded-lg hover:bg-[#1F3128] text-[#9BB0A4] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* PHASE 1: PRE-MATCH PREVIEW */}
        {viewPhase === 'preview' && (
          <MatchPreviewView
            match={match}
            homeClub={homeClub}
            awayClub={awayClub}
            homePlayers={homePlayers}
            awayPlayers={awayPlayers}
            homeRank={homeRank}
            awayRank={awayRank}
            currentRound={currentRound}
            myClubId={myClubId}
            isDemo={isDemo}
            isAdmin={isAdmin}
            isArcade={isArcade}
            matchDurationLabel={matchDurationLabel}
            isFeaturedMatch={isFeaturedMatch}
            clubStaffEnabled={clubStaffEnabled}
            arcadeReady={arcadeReady}
            busyAction={busyAction}
            isLaunchingMatch={isLaunchingMatch}
            nowMs={nowMs}
            onAdjustLineup={onAdjustLineup}
            onStartMatch={onStartMatch}
          />
        )}

        {/* NEUTRAL ANTI-SPOILER TRANSITION (0 frames of final score before 0 - 0 broadcast kickoff) */}
        {viewPhase === 'launching' && (
          <div
            data-testid="match-launching-transition"
            className="flex-1 min-h-[340px] bg-[#0D1812] flex flex-col items-center justify-center p-8 text-center gap-3"
          >
            <div className="w-10 h-10 rounded-full border-2 border-[#56D382]/30 border-t-[#56D382] animate-spin" />
            <div className="font-display text-2xl font-bold text-white tracking-wide">
              Preparando partido...
            </div>
            <p className="text-xs text-[#9BB0A4] max-w-xs">
              Saltando al terreno de juego para el saque inicial de la Jornada {match.round}.
            </p>
          </div>
        )}

        {/* PHASE 2: LIVE 2-COLUMN BROADCAST SIMULATION (Single internal modal scrollbar) */}
        {viewPhase === 'live' && (
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain match-scrollbar bg-[#0D1812]">
            <div className="p-2.5 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-4 grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-stretch">
              {/* Left (~66% / 8 cols): 2D Tactical Pitch + Dramatic Goal / Halftime Overlays + Fixed Commentary Bar */}
              <div className="lg:col-span-8 flex flex-col gap-3">
                <div className="relative rounded-xl overflow-hidden border border-[#274033] bg-[#16572E] shadow-lg">
                  {is2D ? (
                    <MatchPitchCanvas2D
                      matchKey={matchCanvasKey}
                      homeClub={homeClub}
                      awayClub={awayClub}
                      latestEvent={latestEvent}
                      homeRedCards={homeRedCards}
                      awayRedCards={awayRedCards}
                      homeSlotStates={homeSlotStates}
                      awaySlotStates={awaySlotStates}
                      isPaused={visualPause !== null}
                    />
                  ) : (
                    <MatchPitchCanvas
                      matchKey={matchCanvasKey}
                      homeClub={homeClub}
                      awayClub={awayClub}
                      homePlayers={homePlayers}
                      awayPlayers={awayPlayers}
                      homeLineupIds={match.lineups?.home}
                      awayLineupIds={match.lineups?.away}
                      timeline={activeTimeline}
                      matchDurationSec={matchDurationSec}
                      initialMatchSec={initialMatchSec}
                      targetMatchSec={targetMatchSec}
                      homeRedCards={homeRedCards}
                      awayRedCards={awayRedCards}
                      homeSlotStates={homeSlotStates}
                      awaySlotStates={awaySlotStates}
                      homeLiveSlotIds={homeLiveSlotIds}
                      awayLiveSlotIds={awayLiveSlotIds}
                      isArcade={isArcade}
                      isPaused={visualPause !== null || (isDeferredPlayback && !isCanvasReady)}
                      postOverlayKickoff={postOverlayKickoff}
                      onReady={handlePitchReady}
                      onImpactAudio={playMatchSfx}
                      onEventsRevealed={handleEventsRevealed}
                      onGoalOverlay={handleGoalOverlay}
                      onHalftimeOverlay={handleHalftimeOverlay}
                      onFulltimeReached={handleFulltimeReached}
                      onHoldClockChange={handleHoldClockChange}
                    />
                  )}

                  {/* DRAMATIC GOAL CELEBRATION OVERLAY (~5s) */}
                  {goalOverlayData && (
                    <div
                      className="absolute inset-0 z-20 flex flex-col items-center justify-center p-4 text-center backdrop-blur-[2px]"
                      style={{
                        background: `radial-gradient(circle at center, ${goalOverlayData.club.primaryColor}E6 0%, rgba(7, 15, 11, 0.94) 85%)`,
                      }}
                    >
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/45 border border-white/25 text-xs font-mono text-[#FDE047] tracking-widest uppercase">
                        {goalOverlayData.ev.isPenalty
                          ? '🎯 ¡GOL DE PENALTI!'
                          : goalOverlayData.ev.setPieceGoalKind === 'corner_goal'
                            ? '🚩 ¡GOL DE CÓRNER!'
                            : goalOverlayData.ev.setPieceGoalKind === 'free_kick_goal'
                              ? '🎯 ¡GOLAZO DE FALTA!'
                              : '⚽ ¡GOL EN EL ESTADIO!'}{' '}
                        · {goalOverlayData.ev.minute}&apos;
                      </div>

                      <div className="mt-2 font-display text-5xl sm:text-6xl font-extrabold tracking-wider text-[#FDE047] drop-shadow-md animate-bounce">
                        ¡GOOOL!
                      </div>

                      <div className="mt-3 flex items-center gap-3.5 px-4 py-2.5 rounded-xl bg-black/45 border border-white/20">
                        <ClubCrest
                          primaryColor={goalOverlayData.club.primaryColor}
                          secondaryColor={goalOverlayData.club.secondaryColor}
                          shortName={goalOverlayData.club.shortName}
                          crest={goalOverlayData.club.crest}
                          crestShape={goalOverlayData.club.crestShape}
                          crestPattern={goalOverlayData.club.crestPattern}
                          size={42}
                        />
                        {goalOverlayData.scorer && (
                          <PlayerAvatar
                            seed={goalOverlayData.scorer.avatarSeed}
                            tier={getTierFromOvr(goalOverlayData.scorer.ovr)}
                            primaryColor={goalOverlayData.club.primaryColor}
                            secondaryColor={goalOverlayData.club.secondaryColor}
                            size={44}
                            darkFrame
                          />
                        )}
                        <div className="text-left">
                          <div className="flex items-center gap-2 font-display text-xl sm:text-2xl font-bold text-white leading-tight">
                            {goalOverlayData.scorer && (
                              <CountryFlag code={goalOverlayData.scorer.nationality} size={18} />
                            )}
                            <span>{goalOverlayData.ev.playerName}</span>
                          </div>
                          <div className="text-xs text-[#E2ECE6]">
                            {goalOverlayData.club.clubName}
                            {goalOverlayData.ev.assistPlayerName
                              ? ` · Asist. ${goalOverlayData.ev.assistPlayerName}`
                              : ''}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums">
                        {homeClub.shortName} {goalOverlayData.ev.homeScore} - {goalOverlayData.ev.awayScore}{' '}
                        {awayClub.shortName}
                      </div>
                    </div>
                  )}

                  {/* DRAMATIC HALFTIME OVERLAY (~4.5s) */}
                  {visualPause?.type === 'halftime' && (
                    <div className="absolute inset-0 z-20 bg-[#08120D]/90 backdrop-blur-[2px] flex flex-col items-center justify-center p-5 text-center">
                      <span className="px-3 py-1 rounded-full bg-[#15803D]/30 border border-[#86EFAC]/40 text-xs font-mono text-[#86EFAC] tracking-widest">
                        FIN DE LA 1ª PARTE · 45&apos;
                      </span>
                      <h3 className="mt-2 font-display text-4xl sm:text-5xl font-extrabold tracking-wide text-white">
                        DESCANSO
                      </h3>
                      <div className="mt-3 flex items-center gap-4">
                        <ClubCrest
                          primaryColor={homeClub.primaryColor}
                          secondaryColor={homeClub.secondaryColor}
                          shortName={homeClub.shortName}
                          crest={homeClub.crest}
                          crestShape={homeClub.crestShape}
                          crestPattern={homeClub.crestPattern}
                          size={40}
                        />
                        <span className="font-mono text-3xl sm:text-4xl font-bold text-[#FDE047] tabular-nums">
                          {visualPause.homeScore} - {visualPause.awayScore}
                        </span>
                        <ClubCrest
                          primaryColor={awayClub.primaryColor}
                          secondaryColor={awayClub.secondaryColor}
                          shortName={awayClub.shortName}
                          crest={awayClub.crest}
                          crestShape={awayClub.crestShape}
                          crestPattern={awayClub.crestPattern}
                          size={40}
                        />
                      </div>

                      {halftimeStats && (
                        <div className="mt-4 w-full max-w-sm grid grid-cols-3 gap-2 text-xs font-mono bg-[#12221A] border border-[#24392E] rounded-lg p-3">
                          <div className="text-left font-bold text-white">
                            {halftimeStats.homeStats.possessionPct}%
                          </div>
                          <div className="text-[#8DA497] font-sans">Posesión</div>
                          <div className="text-right font-bold text-white">
                            {halftimeStats.awayStats.possessionPct}%
                          </div>
                          <div className="text-left font-bold text-white">
                            {halftimeStats.homeStats.shots} ({halftimeStats.homeStats.shotsOnTarget})
                          </div>
                          <div className="text-[#8DA497] font-sans">Tiros (Puerta)</div>
                          <div className="text-right font-bold text-white">
                            {halftimeStats.awayStats.shots} ({halftimeStats.awayStats.shotsOnTarget})
                          </div>
                        </div>
                      )}
                      <p className="mt-3 text-[11px] text-[#8DA497]">
                        Reanudando la segunda parte en unos segundos...
                      </p>
                    </div>
                  )}
                </div>

                {/* Fixed-Height Live Commentary Bar (prevents mobile layout shift) */}
                <div className="h-[64px] px-3.5 py-2 bg-[#14231B] rounded-xl border border-[#24392E] flex items-center gap-3 overflow-hidden shrink-0">
                  <span className="font-mono text-xs font-bold text-[#86EFAC] w-9 shrink-0 tabular-nums">
                    {latestEvent?.minute ?? 0}&apos;
                  </span>
                  <p className="text-xs sm:text-sm text-white flex-1 leading-snug line-clamp-2">
                    {latestEvent?.text ?? 'Preparando saque inicial...'}
                  </p>
                </div>
              </div>

              {/* Right (~34% / 4 cols): Live Key Events Feed */}
              <aside className="lg:col-span-4 bg-[#122019] border border-[#24392E] rounded-xl flex flex-col overflow-hidden h-[240px] lg:h-[468px]">
                <div className="px-3.5 py-2.5 bg-[#0E1A14] border-b border-[#24392E] flex items-center justify-between shrink-0">
                  <h3 className="font-display text-lg font-bold text-white tracking-wide">
                    Eventos del Partido
                  </h3>
                  <span className="font-mono text-[11px] text-[#8DA497]">
                    {feedEvents.length} eventos
                  </span>
                </div>

                <div
                  ref={feedScrollRef}
                  className="flex-1 overflow-y-auto match-scrollbar p-3 space-y-2"
                >
                  {feedEvents.length === 0 ? (
                    <div className="text-xs text-[#7D9688] text-center py-6">
                      Esperando acciones destacadas...
                    </div>
                  ) : (
                    feedEvents.map((ev, idx) => {
                      const badge = getEventBadge(ev);
                      const teamClub =
                        ev.team === 'home' ? homeClub : ev.team === 'away' ? awayClub : null;
                      const dotColor =
                        ev.team === 'home'
                          ? kitPalette.home.primary
                          : ev.team === 'away'
                            ? kitPalette.away.primary
                            : '#86EFAC';
                      return (
                        <div
                          key={`${ev.minute}_${ev.kind}_${ev.visualKind ?? 'base'}_${idx}`}
                          className="p-2.5 rounded-lg bg-[#17281F] border border-[#24392E] space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-mono text-[11px] font-bold text-[#86EFAC] tabular-nums">
                                {ev.minute}&apos;
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold ${badge.accent}`}
                              >
                                <span>{badge.icon}</span>
                                {badge.label}
                              </span>
                            </div>
                            {teamClub && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[#C4D4CA] shrink-0">
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-white/50"
                                  style={{ backgroundColor: dotColor }}
                                />
                                {teamClub.shortName}
                              </span>
                            )}
                          </div>

                          {ev.playerName && (
                            <div className="text-xs font-semibold text-white">
                              {ev.playerName}
                              {ev.assistPlayerName && (
                                <span className="text-[11px] font-normal text-[#9BB0A4]">
                                  {' '}
                                  (asist. {ev.assistPlayerName})
                                </span>
                              )}
                            </div>
                          )}
                          <p className="text-[11px] text-[#B5C7BD] leading-snug">{ev.text}</p>
                        </div>
                      );
                    })
                  )}
                </div>
              </aside>
            </div>
          </div>
        )}

        {/* PHASE 3: POST-MATCH SUMMARY, STATS, RATINGS & MVP (Single internal modal scrollbar) */}
        {viewPhase === 'summary' && (
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain match-scrollbar bg-[#0E1914]">
            <MatchSummaryView
              match={match}
              homeClub={homeClub}
              awayClub={awayClub}
              homePlayers={homePlayers}
              awayPlayers={awayPlayers}
              myClubId={myClubId}
              canSettle={!isDeferredPlayback && !isArcade && (isDemo || (isAdmin && match.status === 'live'))}
              isReadOnlyReplay={isReplay}
              isClassicOnline={!isDemo && !isArcade}
              isArcade={isArcade}
              isFeaturedMatch={isFeaturedMatch}
              extraRevenueEnabled={extraRevenueEnabled}
              arcadeReady={undefined}
              settledClicked={isDeferredPlayback || isArcade ? true : settledClicked}
              busyAction={busyAction}
              onSettleRound={() => {
                if (isDeferredPlayback || isArcade) return;
                void (async () => {
                  const ok = await onSettleRound();
                  if (ok !== false) {
                    setSettledClicked(true);
                  }
                })();
              }}
              onClose={onClose}
            />
          </div>
        )}
      </div>
    </div>
  );
};
