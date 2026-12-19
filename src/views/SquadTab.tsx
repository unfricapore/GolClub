import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Check,
  GripVertical,
  Info,
  RotateCcw,
  Save,
  Sparkles,
  Tag,
  Users,
  X,
} from 'lucide-react';
import type {
  Club,
  ConsumableItem,
  FormationId,
  LeagueState,
  Mentality,
  Player,
  PlayerTier,
  Position,
  PositionLine,
} from '../types/game';
import {
  calculateProratedSalaryExpense,
  FORMATIONS,
  formatExactMoney,
  getEffectiveOvrBreakdown,
  getEffectiveTeamOvr,
  getPlayerActiveConsumableEffects,
  getPlayerAgeStage,
  getPlayerHealthStatus,
  getPlayerInjuryRounds,
  getPlayerSuspensionRounds,
  getPositionCompatibility,
  getPositionFullName,
  getPositionLine,
  getTierLabel,
  hasActiveMasterPlan,
  hasActiveRoleFit,
  isPlayerAvailableForMatch,
  isPlayerKnocked,
  isPlayerProtectedRookie,
  POSITION_TACTICAL_ORDER,
} from '../engine/calculations';
import { ENERGY_BALANCE, getEnergyBandInfo } from '../config/careerBalance';
import { getClubStaffLevel } from '../config/staffBalance';
import {
  CONSUMABLE_LOCKER_LIMIT,
  MAX_TEMP_CONSUMABLES_PER_MATCH,
} from '../config/consumableBalance';
import { getCountryInfo } from '../engine/nationalities';
import { buildAutoLineup } from '../engine/generators';
import { getEligibleConsumablesForPlayer } from '../engine/leagueActions';
import { CountryFlag } from '../components/CountryFlag';
import { CustomSelect } from '../components/CustomSelect';
import {
  EffectiveOvrBadge,
  EffectiveOvrBreakdownCard,
} from '../components/EffectiveOvrBadge';
import { EnergyBar } from '../components/EnergyBar';
import { PlayerProgressionBadge } from '../components/PlayerProgressionBadge';
import { PlayerStatusBadges } from '../components/PlayerStatusBadges';
import {
  DraftLockBadge,
  DraftPickBadge,
  RookieContractBadge,
} from '../components/draft/DraftBadges';
import { SquadDetailedView } from '../components/SquadDetailedView';
import { StarterSubstituteModal } from '../components/StarterSubstituteModal';
import {
  ConsumableCardsIcon,
  ConsumableEffectMicroBadge,
} from '../components/consumables/ConsumableVisual';
import { ApplyConsumableModal } from '../components/consumables/ApplyConsumableModal';
import { ConsumablesLockerTab } from '../components/consumables/ConsumablesLockerTab';
import { PlayerConsumableModal } from '../components/consumables/PlayerConsumableModal';
import {
  getOvrBadgeClass,
  getStatBadgeClass,
  getTierFromOvr,
  PlayerAvatar,
  TIER_STYLES,
} from '../components/PlayerAvatar';

interface SquadTabProps {
  league: LeagueState;
  myClub: Club;
  busyAction?: string | null;
  classicLiveLocked?: boolean;
  onUpdateTactics: (
    formation: FormationId,
    mentality: Mentality,
    starterIds: string[],
    benchIds: string[]
  ) => Promise<boolean> | boolean | void;
  onToggleForSale: (playerId: string) => void;
  onApplyConsumable?: (
    consumableId: string,
    target?: { playerId?: string; targetPosition?: Position }
  ) => Promise<boolean> | boolean | void;
  onDiscardConsumable?: (consumableId: string) => Promise<boolean> | boolean | void;
}

const MENTALITIES: { id: Mentality; label: string }[] = [
  { id: 'defensive', label: 'Defensiva' },
  { id: 'balanced', label: 'Equilibrada' },
  { id: 'offensive', label: 'Ofensiva' },
];

const TIER_GUIDE_ITEMS: {
  tier: PlayerTier;
  label: string;
  range: string;
  desc: string;
}[] = [
    {
      tier: 'bronze',
      label: 'Bronce',
      range: '0–59',
      desc: 'Jugadores base de plantilla, canteranos y piezas de rotación inicial.',
    },
    {
      tier: 'silver',
      label: 'Plata',
      range: '60–75',
      desc: 'Titulares sólidos y regulares que sostienen la competitividad en liga.',
    },
    {
      tier: 'gold',
      label: 'Oro',
      range: '76–90',
      desc: 'Estrellas determinantes capaces de inclinar partidos decisivos.',
    },
    {
      tier: 'diamond',
      label: 'Diamante',
      range: '91–99',
      desc: 'Élite absoluta del campeonato y cracks generacionales de máximo impacto.',
    },
  ];

type RosterSortKey =
  | 'name'
  | 'position'
  | 'stamina'
  | 'age'
  | 'ovr'
  | 'atk'
  | 'def'
  | 'gk'
  | 'pas'
  | 'dri'
  | 'marketValue';

type SortDirection = 'asc' | 'desc';

function getDefaultSortDirection(key: RosterSortKey): SortDirection {
  if (key === 'name' || key === 'position' || key === 'age') return 'asc';
  return 'desc';
}

export type BenchPositionFilter = 'ALL' | PositionLine;

export function filterAndSortBenchPlayers(
  bench: Player[],
  posFilter: BenchPositionFilter
): Player[] {
  const filtered =
    posFilter === 'ALL'
      ? bench
      : bench.filter((p) => getPositionLine(p.position) === posFilter);

  return [...filtered].sort((a, b) => {
    const aAvail = isPlayerAvailableForMatch(a);
    const bAvail = isPlayerAvailableForMatch(b);
    if (aAvail !== bAvail) return aAvail ? -1 : 1;
    return (
      b.ovr - a.ovr ||
      b.stamina - a.stamina ||
      a.name.localeCompare(b.name, 'es', { sensitivity: 'base' })
    );
  });
}

interface PendingDrag {
  playerId: string;
  pointerId: number;
  pointerType: string;
  startX: number;
  startY: number;
}

interface ActiveDrag {
  playerId: string;
  pointerId: number;
  pointerType: string;
  x: number;
  y: number;
}

const MOUSE_DRAG_DISTANCE_PX = 6;
const TOUCH_HOLD_DELAY_MS = 180;
const TOUCH_MOVE_TOLERANCE_PX = 8;

function findDropTargetPlayerId(clientX: number, clientY: number, excludeId: string): string | null {
  if (typeof document.elementsFromPoint !== 'function') return null;
  const elements = document.elementsFromPoint(clientX, clientY);
  for (const el of elements) {
    const dropEl = (el as HTMLElement).closest?.('[data-drop-player-id]') as HTMLElement | null;
    if (dropEl) {
      const targetId = dropEl.dataset.dropPlayerId;
      if (targetId && targetId !== excludeId) {
        return targetId;
      }
    }
  }
  return null;
}

export const SquadTab: React.FC<SquadTabProps> = ({
  league,
  myClub,
  busyAction,
  classicLiveLocked = false,
  onUpdateTactics,
  onToggleForSale,
  onApplyConsumable,
  onDiscardConsumable,
}) => {
  const [subTab, setSubTab] = useState<'lineup' | 'detailed' | 'consumables'>('lineup');
  const [applyingConsumable, setApplyingConsumable] = useState<ConsumableItem | null>(null);
  const [consumableTargetPlayerId, setConsumableTargetPlayerId] = useState<string | null>(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [substituteModalSlotIdx, setSubstituteModalSlotIdx] = useState<number | null>(null);
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null);
  const [overPlayerId, setOverPlayerId] = useState<string | null>(null);
  const [posFilter, setPosFilter] = useState<'ALL' | PositionLine>('ALL');
  const [benchPosFilter, setBenchPosFilter] = useState<BenchPositionFilter>('ALL');
  const [sortKey, setSortKey] = useState<RosterSortKey>('ovr');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [showTierGuide, setShowTierGuide] = useState(false);

  // Local draft for tactical changes so drag & drop, formation, mentality and Auto-11 cost 0 Firestore writes until "Guardar alineación"
  const [draftTactics, setDraftTactics] = useState<{
    formation: FormationId;
    mentality: Mentality;
    starterIds: string[];
  }>(() => ({
    formation: myClub.tactics.formation,
    mentality: myClub.tactics.mentality,
    starterIds: [...myClub.tactics.starterIds],
  }));
  const [justSaved, setJustSaved] = useState(false);

  const pendingDragRef = useRef<PendingDrag | null>(null);
  const activeDragRef = useRef<ActiveDrag | null>(null);
  const overPlayerIdRef = useRef<string | null>(null);
  const touchTimerRef = useRef<number | null>(null);
  const suppressClickUntilRef = useRef<number>(0);

  activeDragRef.current = activeDrag;
  overPlayerIdRef.current = overPlayerId;

  // Close "Rangos" popover/modal with Esc and lock background scroll while open
  useEffect(() => {
    if (!showTierGuide) return;
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowTierGuide(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
    };
  }, [showTierGuide]);

  const myPlayers = useMemo(
    () => league.players.filter((p) => p.ownerClubId === myClub.id),
    [league.players, myClub.id]
  );
  const playerMap = useMemo(() => new Map(myPlayers.map((p) => [p.id, p])), [myPlayers]);
  const rosterIdsKey = useMemo(
    () => myPlayers.map((p) => p.id).sort().join(','),
    [myPlayers]
  );
  const serverTacticsKey = `${myClub.id}|${myClub.tactics.formation}|${myClub.tactics.mentality}|${myClub.tactics.starterIds.join(',')}`;

  const hasUnsavedChanges = useMemo(() => {
    if (draftTactics.formation !== myClub.tactics.formation) return true;
    if (draftTactics.mentality !== myClub.tactics.mentality) return true;
    if (draftTactics.starterIds.length !== myClub.tactics.starterIds.length) return true;
    for (let i = 0; i < draftTactics.starterIds.length; i++) {
      if (draftTactics.starterIds[i] !== myClub.tactics.starterIds[i]) return true;
    }
    return false;
  }, [draftTactics, myClub.tactics]);

  const prevClubAndRosterRef = useRef(`${myClub.id}__${rosterIdsKey}`);
  const prevServerTacticsRef = useRef(serverTacticsKey);
  useEffect(() => {
    const clubAndRoster = `${myClub.id}__${rosterIdsKey}`;
    const rosterChanged = clubAndRoster !== prevClubAndRosterRef.current;
    const serverTacticsChanged = serverTacticsKey !== prevServerTacticsRef.current;
    prevClubAndRosterRef.current = clubAndRoster;
    prevServerTacticsRef.current = serverTacticsKey;

    if (rosterChanged || (serverTacticsChanged && !hasUnsavedChanges)) {
      setDraftTactics({
        formation: myClub.tactics.formation,
        mentality: myClub.tactics.mentality,
        starterIds: [...myClub.tactics.starterIds],
      });
      setSelectedPlayerId(null);
      setSubstituteModalSlotIdx(null);
    }
  }, [hasUnsavedChanges, myClub.id, myClub.tactics, rosterIdsKey, serverTacticsKey]);

  const starters = useMemo(
    () =>
      draftTactics.starterIds
        .map((id) => playerMap.get(id))
        .filter((p): p is Player => Boolean(p)),
    [draftTactics.starterIds, playerMap]
  );
  const bench = useMemo(
    () =>
      filterAndSortBenchPlayers(
        myPlayers.filter((p) => !draftTactics.starterIds.includes(p.id)),
        'ALL'
      ),
    [myPlayers, draftTactics.starterIds]
  );

  const benchLineCounts = useMemo(() => {
    const counts: Record<PositionLine, number> = { POR: 0, DEF: 0, MED: 0, DEL: 0 };
    for (const p of bench) {
      counts[getPositionLine(p.position)]++;
    }
    return counts;
  }, [bench]);

  const filteredBench = useMemo(
    () =>
      benchPosFilter === 'ALL'
        ? bench
        : bench.filter((p) => getPositionLine(p.position) === benchPosFilter),
    [bench, benchPosFilter]
  );

  const slots = FORMATIONS[draftTactics.formation].slots;
  const activeConsumableEffects = myClub.activeConsumableEffects ?? [];
  const lockerConsumables = myClub.consumables ?? [];
  const masterPlanEffect = useMemo(
    () => activeConsumableEffects.find((e) => e.kind === 'master_plan' && e.remainingMatches > 0) ?? null,
    [activeConsumableEffects]
  );

  const eligibleConsumableCountByPlayerId = useMemo(() => {
    const map = new Map<string, number>();
    if (lockerConsumables.length === 0) return map;
    for (const p of myPlayers) {
      map.set(p.id, getEligibleConsumablesForPlayer(myClub, p).length);
    }
    return map;
  }, [lockerConsumables.length, myClub, myPlayers]);

  const consumableTargetPlayer = useMemo(
    () => (consumableTargetPlayerId ? playerMap.get(consumableTargetPlayerId) ?? null : null),
    [consumableTargetPlayerId, playerMap]
  );

  const assistantCoachLevel = getClubStaffLevel(
    myClub.staff,
    'assistantCoach',
    Boolean(league.clubStaffEnabled)
  );

  const teamOvr = useMemo(
    () =>
      getEffectiveTeamOvr(
        starters,
        draftTactics.formation,
        activeConsumableEffects,
        assistantCoachLevel
      ),
    [starters, draftTactics.formation, activeConsumableEffects, assistantCoachLevel]
  );

  const outOfPosCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < Math.min(starters.length, slots.length); i++) {
      const roleFit = hasActiveRoleFit(starters[i].id, activeConsumableEffects);
      if (
        getPositionCompatibility(
          starters[i].position,
          slots[i].position,
          roleFit,
          assistantCoachLevel
        ).isOutOfPosition
      ) {
        count++;
      }
    }
    return count;
  }, [starters, slots, activeConsumableEffects, assistantCoachLevel]);

  const totalSeasonSalary = myPlayers.reduce((acc, p) => acc + p.seasonSalary, 0);
  const salaryPerRound = calculateProratedSalaryExpense(myPlayers, league.totalRounds || 18);
  const averageSquadAge = useMemo(() => {
    if (myPlayers.length === 0) return null;
    const sum = myPlayers.reduce((acc, p) => acc + (p.age || 24), 0);
    return (sum / myPlayers.length).toFixed(1).replace('.', ',');
  }, [myPlayers]);

  const swapPlayersById = useCallback(
    (idA: string, idB: string) => {
      if (idA === idB) return;
      let didSwap = false;
      setDraftTactics((prev) => {
        const sIds = [...prev.starterIds];
        const bIds = myPlayers.map((p) => p.id).filter((id) => !sIds.includes(id));

        const idxAStart = sIds.indexOf(idA);
        const idxBStart = sIds.indexOf(idB);
        const idxABench = bIds.indexOf(idA);
        const idxBBench = bIds.indexOf(idB);

        if (idxAStart >= 0 && idxBStart >= 0) {
          [sIds[idxAStart], sIds[idxBStart]] = [sIds[idxBStart], sIds[idxAStart]];
          didSwap = true;
        } else if (idxAStart >= 0 && idxBBench >= 0) {
          const incoming = playerMap.get(idB);
          if (!incoming || !isPlayerAvailableForMatch(incoming)) return prev;
          sIds[idxAStart] = idB;
          didSwap = true;
        } else if (idxABench >= 0 && idxBStart >= 0) {
          const incoming = playerMap.get(idA);
          if (!incoming || !isPlayerAvailableForMatch(incoming)) return prev;
          sIds[idxBStart] = idA;
          didSwap = true;
        } else {
          return prev;
        }

        return { ...prev, starterIds: sIds };
      });
      if (didSwap) {
        setJustSaved(false);
      }
    },
    [myPlayers, playerMap]
  );

  const swapRef = useRef(swapPlayersById);
  swapRef.current = swapPlayersById;

  const clearTouchTimer = useCallback(() => {
    if (touchTimerRef.current !== null) {
      window.clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
  }, []);

  const resetDrag = useCallback(() => {
    clearTouchTimer();
    pendingDragRef.current = null;
    activeDragRef.current = null;
    overPlayerIdRef.current = null;
    setActiveDrag(null);
    setOverPlayerId(null);
  }, [clearTouchTimer]);

  // Global Pointer + Touch Events listeners for reliable Desktop (mouse) + Mobile (touch) Drag & Drop
  useEffect(() => {
    const updateActivePosition = (clientX: number, clientY: number) => {
      const active = activeDragRef.current;
      if (!active) return;
      const next: ActiveDrag = {
        ...active,
        x: clientX,
        y: clientY,
      };
      activeDragRef.current = next;
      setActiveDrag(next);
      const targetId = findDropTargetPlayerId(clientX, clientY, active.playerId);
      if (targetId !== overPlayerIdRef.current) {
        overPlayerIdRef.current = targetId;
        setOverPlayerId(targetId);
      }
    };

    const finishActiveDrag = (clientX: number, clientY: number) => {
      const active = activeDragRef.current;
      if (!active) return;
      const finalTarget =
        findDropTargetPlayerId(clientX, clientY, active.playerId) ?? overPlayerIdRef.current;
      suppressClickUntilRef.current = Date.now() + 260;
      if (finalTarget && finalTarget !== active.playerId) {
        swapRef.current(active.playerId, finalTarget);
      }
      resetDrag();
    };

    const handlePointerMove = (e: PointerEvent) => {
      const active = activeDragRef.current;
      if (active) {
        if (e.pointerId !== active.pointerId) return;
        updateActivePosition(e.clientX, e.clientY);
        return;
      }

      const pending = pendingDragRef.current;
      if (!pending || e.pointerId !== pending.pointerId) return;

      const dist = Math.hypot(e.clientX - pending.startX, e.clientY - pending.startY);

      if (pending.pointerType === 'touch') {
        // User moved finger before hold delay finished -> let native scroll take over
        if (dist > TOUCH_MOVE_TOLERANCE_PX) {
          clearTouchTimer();
          pendingDragRef.current = null;
        }
      } else if (dist >= MOUSE_DRAG_DISTANCE_PX) {
        const started: ActiveDrag = {
          playerId: pending.playerId,
          pointerId: pending.pointerId,
          pointerType: pending.pointerType,
          x: e.clientX,
          y: e.clientY,
        };
        pendingDragRef.current = null;
        activeDragRef.current = started;
        setActiveDrag(started);
        setSelectedPlayerId(null);
        setSubstituteModalSlotIdx(null);
        const targetId = findDropTargetPlayerId(e.clientX, e.clientY, started.playerId);
        overPlayerIdRef.current = targetId;
        setOverPlayerId(targetId);
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      // Prevent page/bench scroll ONLY while a touch drag is actively in progress
      const active = activeDragRef.current;
      if (active) {
        e.preventDefault();
        const touch = e.touches[0];
        if (touch) {
          updateActivePosition(touch.clientX, touch.clientY);
        }
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      const active = activeDragRef.current;
      if (active && active.pointerType === 'touch') {
        const touch = e.changedTouches[0];
        finishActiveDrag(touch ? touch.clientX : active.x, touch ? touch.clientY : active.y);
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const active = activeDragRef.current;
      if (active && e.pointerId === active.pointerId) {
        finishActiveDrag(e.clientX, e.clientY);
        return;
      }

      if (pendingDragRef.current && e.pointerId === pendingDragRef.current.pointerId) {
        clearTouchTimer();
        pendingDragRef.current = null;
      }
    };

    const handlePointerCancel = (e: PointerEvent) => {
      // On mobile browsers, touch pointercancel can fire if scroll was briefly probed;
      // keep active touch drag alive for touchend, only reset mouse/pen or pending drags.
      if (pendingDragRef.current && e.pointerId === pendingDragRef.current.pointerId) {
        clearTouchTimer();
        pendingDragRef.current = null;
      }
      if (
        activeDragRef.current &&
        e.pointerId === activeDragRef.current.pointerId &&
        activeDragRef.current.pointerType !== 'touch'
      ) {
        resetDrag();
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', resetDrag, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    return () => {
      clearTouchTimer();
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', resetDrag);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [clearTouchTimer, resetDrag]);

  // Smooth viewport edge auto-scroll during active drag (critical on mobile where Bench sits below Pitch)
  useEffect(() => {
    if (!activeDrag) return;
    let rafId = 0;
    const EDGE_PX = 76;
    const MAX_STEP = 12;

    const tick = () => {
      const cur = activeDragRef.current;
      if (!cur) return;
      const vh = window.innerHeight;
      if (cur.y < EDGE_PX) {
        const ratio = (EDGE_PX - cur.y) / EDGE_PX;
        window.scrollBy(0, -Math.max(2, Math.round(MAX_STEP * ratio)));
      } else if (cur.y > vh - EDGE_PX) {
        const ratio = (cur.y - (vh - EDGE_PX)) / EDGE_PX;
        window.scrollBy(0, Math.max(2, Math.round(MAX_STEP * ratio)));
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [Boolean(activeDrag)]);

  const handlePlayerPointerDown = (playerId: string, e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    clearTouchTimer();
    const pending: PendingDrag = {
      playerId,
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startX: e.clientX,
      startY: e.clientY,
    };
    pendingDragRef.current = pending;

    if (e.pointerType === 'touch') {
      touchTimerRef.current = window.setTimeout(() => {
        const current = pendingDragRef.current;
        if (!current || current.pointerId !== pending.pointerId) return;
        const started: ActiveDrag = {
          playerId: current.playerId,
          pointerId: current.pointerId,
          pointerType: current.pointerType,
          x: current.startX,
          y: current.startY,
        };
        pendingDragRef.current = null;
        activeDragRef.current = started;
        setActiveDrag(started);
        setSelectedPlayerId(null);
        setSubstituteModalSlotIdx(null);
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(14);
          } catch {
            // ignore unsupported vibration errors
          }
        }
      }, TOUCH_HOLD_DELAY_MS);
    }
  };

  const handleFormationChange = (formation: FormationId) => {
    const auto = buildAutoLineup(myPlayers, formation, activeConsumableEffects);
    setDraftTactics((prev) => ({
      ...prev,
      formation,
      starterIds: auto.starterIds,
    }));
    setSelectedPlayerId(null);
    setSubstituteModalSlotIdx(null);
    setJustSaved(false);
  };

  const handleAutoPick = () => {
    const auto = buildAutoLineup(myPlayers, draftTactics.formation, activeConsumableEffects);
    setDraftTactics((prev) => ({
      ...prev,
      starterIds: auto.starterIds,
    }));
    setSelectedPlayerId(null);
    setSubstituteModalSlotIdx(null);
    setJustSaved(false);
  };

  const handleDiscardDraft = () => {
    setDraftTactics({
      formation: myClub.tactics.formation,
      mentality: myClub.tactics.mentality,
      starterIds: [...myClub.tactics.starterIds],
    });
    setSelectedPlayerId(null);
    setSubstituteModalSlotIdx(null);
    setJustSaved(false);
  };

  const isSavingLineup = busyAction === 'save_lineup';

  const handleSaveLineup = async () => {
    if (classicLiveLocked || !hasUnsavedChanges || isSavingLineup) return;
    const benchIds = myPlayers
      .map((p) => p.id)
      .filter((id) => !draftTactics.starterIds.includes(id));
    const ok = await onUpdateTactics(
      draftTactics.formation,
      draftTactics.mentality,
      draftTactics.starterIds,
      benchIds
    );
    if (ok !== false) {
      setJustSaved(true);
      window.setTimeout(() => setJustSaved(false), 3000);
    }
  };

  const handleStarterClick = (slotIdx: number, playerId: string) => {
    if (Date.now() < suppressClickUntilRef.current) return;
    if (selectedPlayerId && selectedPlayerId !== playerId) {
      swapPlayersById(selectedPlayerId, playerId);
      setSelectedPlayerId(null);
      setSubstituteModalSlotIdx(null);
      return;
    }
    setSelectedPlayerId(null);
    setSubstituteModalSlotIdx(slotIdx);
  };

  const handleSelectForSwap = (playerId: string) => {
    if (Date.now() < suppressClickUntilRef.current) return;
    setSubstituteModalSlotIdx(null);
    if (!selectedPlayerId) {
      setSelectedPlayerId(playerId);
      return;
    }
    if (selectedPlayerId === playerId) {
      setSelectedPlayerId(null);
      return;
    }
    swapPlayersById(selectedPlayerId, playerId);
    setSelectedPlayerId(null);
  };

  const activeDragPlayer = activeDrag ? playerMap.get(activeDrag.playerId) ?? null : null;

  const handleSortClick = (key: RosterSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(getDefaultSortDirection(key));
    }
  };

  const filteredRoster = useMemo(() => {
    const list =
      posFilter === 'ALL'
        ? myPlayers
        : myPlayers.filter((p) => getPositionLine(p.position) === posFilter);
    const dir = sortDir === 'asc' ? 1 : -1;

    return [...list].sort((a, b) => {
      switch (sortKey) {
        case 'name':
          return a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }) * dir;
        case 'position': {
          const diff = POSITION_TACTICAL_ORDER[a.position] - POSITION_TACTICAL_ORDER[b.position];
          return diff !== 0 ? diff * dir : b.ovr - a.ovr;
        }
        case 'stamina':
          return (a.stamina - b.stamina) * dir || b.ovr - a.ovr;
        case 'age':
          return ((a.age ?? 24) - (b.age ?? 24)) * dir || b.ovr - a.ovr;
        case 'ovr':
          return (a.ovr - b.ovr) * dir || a.name.localeCompare(b.name, 'es');
        case 'atk':
          return (a.stats.atk - b.stats.atk) * dir || b.ovr - a.ovr;
        case 'def':
          return (a.stats.def - b.stats.def) * dir || b.ovr - a.ovr;
        case 'gk':
          return (a.stats.gk - b.stats.gk) * dir || b.ovr - a.ovr;
        case 'pas':
          return (a.stats.pas - b.stats.pas) * dir || b.ovr - a.ovr;
        case 'dri':
          return (a.stats.dri - b.stats.dri) * dir || b.ovr - a.ovr;
        case 'marketValue':
          return (a.marketValue - b.marketValue) * dir || b.ovr - a.ovr;
        default:
          return b.ovr - a.ovr;
      }
    });
  }, [myPlayers, posFilter, sortKey, sortDir]);

  const renderSortHeader = (
    key: RosterSortKey,
    label: string,
    align: 'left' | 'right' = 'right',
    paddingClass = 'py-2.5 px-2'
  ) => {
    const isActive = sortKey === key;
    const ariaSort = isActive ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none';
    return (
      <th
        aria-sort={ariaSort}
        className={`${paddingClass} ${align === 'right' ? 'text-right' : 'text-left'} select-none`}
      >
        <button
          type="button"
          onClick={() => handleSortClick(key)}
          className={`inline-flex items-center gap-1 font-semibold transition-colors cursor-pointer whitespace-nowrap ${align === 'right' ? 'justify-end ml-auto' : 'justify-start'
            } ${isActive
              ? 'text-[var(--text-primary)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
        >
          <span>{label}</span>
          <span
            aria-hidden="true"
            className={`text-[9px] leading-none ${isActive ? 'text-[var(--accent-bright)] opacity-100' : 'opacity-35'
              }`}
          >
            {isActive ? (sortDir === 'asc' ? '▲' : '▼') : '▼'}
          </span>
        </button>
      </th>
    );
  };

  return (
    <div className="space-y-3.5 sm:space-y-6">
      {classicLiveLocked && (
        <div
          data-testid="classic-live-lock-banner"
          className="px-4 py-3 rounded-xl bg-[#FEE2E2]/85 dark:bg-[#7F1D1D]/35 border border-[#EF4444]/60 flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-[#991B1B] dark:text-[#FECACA]"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Partido en curso · Cambios bloqueados hasta el final (alineación, mentalidad y consumibles).
          </span>
        </div>
      )}

      {/* Unified 3-sibling sub-navigation bar: Alineación | Vista Detallada | Consumibles (zero truncation at 375px) */}
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div
          role="tablist"
          aria-label="Secciones de Plantilla"
          className="flex sm:inline-flex items-stretch gap-1 p-1 rounded-xl bg-[var(--bg-pill)] border border-[var(--border-inner)] w-full sm:w-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'lineup'}
            onClick={() => setSubTab('lineup')}
            data-testid="squad-subtab-lineup"
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer text-center leading-tight whitespace-nowrap ${subTab === 'lineup'
              ? 'bg-[var(--bg-card)] dark:bg-[#1E3529] text-[var(--text-primary)] shadow-xs'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
            <span>Alineación</span>
            {hasUnsavedChanges && subTab !== 'lineup' && (
              <span
                title="Tienes cambios sin guardar en el borrador de alineación"
                className="w-1.5 h-1.5 rounded-full bg-[#CA8A04] dark:bg-[#FACC15] shrink-0"
              />
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'detailed'}
            onClick={() => setSubTab('detailed')}
            data-testid="squad-subtab-detailed"
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer text-center leading-tight whitespace-nowrap ${subTab === 'detailed'
              ? 'bg-[var(--bg-card)] dark:bg-[#1E3529] text-[var(--text-primary)] shadow-xs'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
          >
            <BarChart3 className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
            <span>Vista Detallada</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'consumables'}
            onClick={() => setSubTab('consumables')}
            data-testid="squad-subtab-consumables"
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer text-center leading-tight whitespace-nowrap ${subTab === 'consumables'
              ? 'bg-[var(--bg-card)] dark:bg-[#1E3529] text-[var(--text-primary)] shadow-xs'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
          >
            <ConsumableCardsIcon className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
            <span>Consumibles</span>
            {(lockerConsumables.length > 0 || activeConsumableEffects.length > 0) && (
              <span className="inline-flex items-center gap-0.5 px-1 sm:px-1.5 py-0.5 rounded-full bg-[var(--bg-highlight)] border border-[var(--accent-bright)]/40 font-mono text-[9px] sm:text-[10px] font-bold text-[var(--accent-bright)] tabular-nums shrink-0">
                {lockerConsumables.length}/{CONSUMABLE_LOCKER_LIMIT}
                {activeConsumableEffects.length > 0 && (
                  <span className="hidden sm:inline"> · {activeConsumableEffects.length}⚡</span>
                )}
              </span>
            )}
          </button>
        </div>

        {activeConsumableEffects.length > 0 && subTab === 'lineup' && (
          <div className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-strong)] text-[11px] sm:text-xs">
            <span className="font-mono font-bold text-[var(--accent-bright)] tabular-nums">
              Activos {activeConsumableEffects.length}/{MAX_TEMP_CONSUMABLES_PER_MATCH}
            </span>
            <div className="flex items-center gap-1">
              {activeConsumableEffects.map((eff) => (
                <ConsumableEffectMicroBadge key={eff.id} effect={eff} size={20} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* =====================================================================
          SUBTAB 2: PLANTILLA -> VISTA DETALLADA (0 FIRESTORE WRITES)
          ===================================================================== */}
      {subTab === 'detailed' && (
        <SquadDetailedView
          league={league}
          myClub={myClub}
          myPlayers={myPlayers}
          draftStarterIds={draftTactics.starterIds}
          draftFormation={draftTactics.formation}
        />
      )}

      {/* =====================================================================
          SUBTAB 3: PLANTILLA -> CONSUMIBLES (TAQUILLA 10/10 & ACTIVOS 3/3)
          ===================================================================== */}
      {subTab === 'consumables' && (
        <ConsumablesLockerTab
          lockerConsumables={lockerConsumables}
          activeConsumableEffects={activeConsumableEffects}
          playerMap={playerMap}
          busyAction={busyAction}
          onSelectToApply={setApplyingConsumable}
          onDiscardConsumable={onDiscardConsumable}
        />
      )}

      {/* =====================================================================
          SUBTAB 1: ALINEACIÓN Y PLANTILLA
          ===================================================================== */}
      {subTab === 'lineup' && (
        <>
          {/* Top Row: Interactive Tactical Pitch + Bench & Mentality Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
            {/* Tactical Pitch (7 cols) */}
            <section className="lg:col-span-7 bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-3 sm:p-5">
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 sm:gap-3 mb-3 sm:mb-4">
                <div>
                  <div className="flex items-center justify-between sm:block gap-2">
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--text-primary)] leading-tight">
                      Pizarra Táctica · Once Titular
                    </h2>
                    <span className="sm:hidden font-mono text-xs font-bold text-[var(--text-primary)] shrink-0">
                      {teamOvr} OVR
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] flex flex-wrap items-center gap-x-1.5 gap-y-1 mt-0.5">
                    <span className="hidden sm:inline">
                      Media del once:{' '}
                      <strong
                        data-testid="team-effective-ovr"
                        className="font-mono text-[var(--text-primary)]"
                      >
                        {teamOvr} OVR
                      </strong>
                    </span>
                    {outOfPosCount > 0 && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[rgba(220,38,38,0.14)] border border-[#EF4444]/60 text-[10px] font-semibold text-[#DC2626] dark:text-[#FCA5A5]">
                        ⚠ {outOfPosCount} fuera de pos.
                      </span>
                    )}
                    <span className="sm:hidden text-[11px]">Toca un titular para cambiarlo</span>
                    <span className="hidden sm:inline">· Haz clic en un titular para elegir suplente o arrastra para intercambiar posiciones</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <CustomSelect
                    ariaLabel="Formación táctica"
                    compact
                    className="flex-1 sm:flex-none min-w-[125px]"
                    value={draftTactics.formation}
                    onChange={(val) => handleFormationChange(val as FormationId)}
                    options={(Object.keys(FORMATIONS) as FormationId[]).map((f) => ({
                      value: f,
                      label: FORMATIONS[f].label,
                    }))}
                  />
                  <button
                    type="button"
                    onClick={handleAutoPick}
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[36px] sm:min-h-0 text-xs font-semibold bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[var(--accent-bright)]" />
                    Auto-11
                  </button>
                  {hasUnsavedChanges && (
                    <button
                      type="button"
                      onClick={handleDiscardDraft}
                      disabled={isSavingLineup}
                      title="Descartar cambios sin guardar"
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 min-h-[36px] sm:min-h-0 text-xs font-semibold bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Descartar
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="save-lineup-btn"
                    disabled={classicLiveLocked || !hasUnsavedChanges || isSavingLineup}
                    onClick={() => void handleSaveLineup()}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-1.5 min-h-[36px] sm:min-h-0 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${!classicLiveLocked && hasUnsavedChanges && !isSavingLineup
                      ? 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white shadow-sm cursor-pointer'
                      : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)] opacity-65 cursor-not-allowed'
                      }`}
                  >
                    {justSaved && !hasUnsavedChanges ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[var(--accent-bright)]" />
                        Guardada
                      </>
                    ) : (
                      <>
                        <Save className="w-3.5 h-3.5" />
                        <span className="sm:hidden">{isSavingLineup ? 'Guardando...' : 'Guardar'}</span>
                        <span className="hidden sm:inline">{isSavingLineup ? 'Guardando...' : 'Guardar alineación'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {hasUnsavedChanges && (
                <div className="mb-3 px-3 py-2 rounded-lg bg-[rgba(234,179,8,0.12)] border border-[#EAB308]/45 flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E] dark:text-[#FDE68A]">
                  <span>
                    Tienes cambios tácticos sin guardar. Pulsa <strong>Guardar alineación</strong> para aplicarlos.
                  </span>
                </div>
              )}

              {(() => {
                const availableCount = myPlayers.filter((p) => isPlayerAvailableForMatch(p)).length;
                const unavailableStarters = starters.filter((p) => !isPlayerAvailableForMatch(p));
                if (availableCount < 7) {
                  return (
                    <div className="mb-3 px-3 py-2.5 rounded-lg bg-[#FEE2E2] dark:bg-[#991B1B]/35 border border-[#EF4444]/60 flex items-start gap-2 text-xs text-[#991B1B] dark:text-[#FECACA]">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        <strong>Riesgo de incomparecencia (0–3):</strong> solo tienes{' '}
                        <strong>{availableCount}</strong> jugadores disponibles (mínimo 7). Ficha o espera recuperaciones antes del partido.
                      </span>
                    </div>
                  );
                }
                if (unavailableStarters.length > 0 || availableCount < 11) {
                  return (
                    <div className="mb-3 px-3 py-2 rounded-lg bg-[#FEF3C7] dark:bg-[#B45309]/25 border border-[#F59E0B]/55 flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E] dark:text-[#FDE68A]">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          {unavailableStarters.length > 0
                            ? `Tu XI incluye ${unavailableStarters.length} ${unavailableStarters.length === 1 ? 'jugador no disponible' : 'jugadores no disponibles'} (${unavailableStarters.map((p) => p.name).join(', ')}). Si no los cambias, el segundo entrenador cubrirá su puesto automáticamente.`
                            : `Solo dispones de ${availableCount}/11 futbolistas sanos y sin sanción; los huecos vacíos contarán con media 0.`}
                        </span>
                      </div>
                    </div>
                  );
                }
                return null;
              })()}

              {/* Interactive 2D Mowed-Grass Pitch (balanced vertical height across desktop & mobile so all 5 formations never overlap) */}
              <div className="relative w-full min-h-[520px] sm:min-h-[500px] sm:aspect-[4/3] pitch-stripes rounded-lg border-2 border-[#14532D] overflow-visible select-none">
                {/* Clipped pitch markings */}
                <div className="absolute inset-0 rounded-[6px] overflow-hidden pointer-events-none">
                  <div className="absolute inset-3 border border-white/50 rounded-sm" />
                  <div className="absolute left-3 right-3 top-1/2 border-t border-white/50" />
                  <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full border border-white/50" />
                  <div className="absolute left-1/2 top-3 -translate-x-1/2 w-40 h-14 border-b border-x border-white/50" />
                  <div className="absolute left-1/2 bottom-3 -translate-x-1/2 w-40 h-14 border-t border-x border-white/50" />
                </div>

                {slots.map((slot, idx) => {
                  const player = starters[idx];
                  if (!player) return null;
                  const isSelected = selectedPlayerId === player.id || substituteModalSlotIdx === idx;
                  const isDragging = activeDrag?.playerId === player.id;
                  const isDropHighlight = overPlayerId === player.id && !isDragging;
                  const breakdown = getEffectiveOvrBreakdown(
                    player,
                    slot.position,
                    activeConsumableEffects,
                    assistantCoachLevel
                  );
                  const effOvr = breakdown.effectiveOvr;
                  const playerEffects = getPlayerActiveConsumableEffects(
                    player.id,
                    activeConsumableEffects
                  );
                  const roleFitEffect =
                    playerEffects.find((e) => e.kind === 'role_fit') ?? null;
                  const cornerEffects = breakdown.roleFitActive
                    ? playerEffects.filter((e) => e.kind !== 'role_fit')
                    : playerEffects;
                  const outOfPos = breakdown.isOutOfPosition;
                  const isMinor = breakdown.positionSeverity === 'minor';
                  const isSevere =
                    breakdown.positionSeverity === 'severe' ||
                    breakdown.positionSeverity === 'critical';
                  const fatiguePct = breakdown.fatiguePenaltyPct;
                  const isFatigued = fatiguePct > 0;
                  const isHeavyFatigue = player.stamina < 30;
                  const breakdownSummary = breakdown.lines
                    .map((l) => `${l.label}: ${l.value}`)
                    .join(' · ');
                  const slotFullName = getPositionFullName(slot.position);

                  const isUnavailable = !isPlayerAvailableForMatch(player);
                  const isKnocked = isPlayerKnocked(player);
                  const healthStatus = getPlayerHealthStatus(player);
                  const injRounds = getPlayerInjuryRounds(player);
                  const suspRounds = getPlayerSuspensionRounds(player);

                  const avatarFrameClass = isDropHighlight
                    ? 'ring-3 ring-[#4ADE80] bg-[#4ADE80]/30 shadow-[0_0_20px_rgba(74,222,128,0.8)]'
                    : isSelected
                      ? 'ring-3 ring-[#FDE047] bg-[#FDE047]'
                      : isUnavailable
                        ? 'ring-2 ring-[#EF4444] bg-[#DC2626]/40 shadow-[0_0_16px_rgba(239,68,68,0.85)] opacity-85'
                        : outOfPos
                          ? isSevere
                            ? 'ring-2 ring-[#EF4444] bg-[#EF4444]/30 shadow-[0_0_14px_rgba(239,68,68,0.75)]'
                            : isMinor
                              ? 'ring-2 ring-[#FBBF24]/80 bg-[#FBBF24]/20 shadow-[0_0_10px_rgba(251,191,36,0.45)]'
                              : 'ring-2 ring-[#F59E0B] bg-[#F59E0B]/25 shadow-[0_0_12px_rgba(245,158,11,0.6)]'
                          : isKnocked || isHeavyFatigue
                            ? 'ring-2 ring-[#F59E0B] bg-[#F59E0B]/25 shadow-[0_0_12px_rgba(245,158,11,0.65)]'
                            : 'bg-[#0B1410]/70';

                  const ovrBadgeClass = outOfPos
                    ? isSevere
                      ? 'bg-[#DC2626] border border-[#FCA5A5] text-white shadow-sm'
                      : isMinor
                        ? 'bg-[#B45309]/95 border border-[#FCD34D] text-[#FEF9C3] shadow-sm'
                        : 'bg-[#D97706] border border-[#FDE68A] text-[#FFFBEB] shadow-sm'
                    : isHeavyFatigue
                      ? 'bg-[#DC2626] border border-[#FCA5A5] text-white shadow-sm'
                      : isFatigued || isKnocked
                        ? 'bg-[#B45309] border border-[#FCD34D] text-[#FEF9C3] shadow-sm'
                        : 'bg-[#0B1410] text-white';

                  const penaltyPillClass = isSevere
                    ? 'bg-[rgba(220,38,38,0.45)] border border-[#EF4444] text-[#FEE2E2]'
                    : isMinor
                      ? 'bg-[rgba(245,158,11,0.28)] border border-[#FBBF24]/85 text-[#FEF3C7]'
                      : 'bg-[rgba(217,119,6,0.42)] border border-[#F59E0B] text-[#FEF3C7]';

                  const countryName = getCountryInfo(player.nationality).name;
                  const tooltipBelow = slot.y <= 24;

                  return (
                    <button
                      key={`${slot.position}_${idx}`}
                      type="button"
                      data-drop-player-id={player.id}
                      data-testid={`pitch-slot-${idx}`}
                      onPointerDown={(e) => handlePlayerPointerDown(player.id, e)}
                      onContextMenu={(e) => {
                        if (activeDragRef.current || pendingDragRef.current) e.preventDefault();
                      }}
                      onClick={() => handleStarterClick(idx, player.id)}
                      aria-label={`${player.name} (${countryName}, ${player.age} años, ${slot.position} - ${slotFullName}). ${breakdownSummary}`}
                      style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group cursor-grab active:cursor-grabbing touch-pan-y select-none transition-transform ${isDragging
                        ? 'opacity-35 scale-95 z-10'
                        : isDropHighlight
                          ? 'scale-110 z-30'
                          : isSelected
                            ? 'scale-110 z-20'
                            : 'hover:scale-105 hover:z-30 focus-visible:z-30 z-10'
                        }`}
                    >
                      {/* Structured line-by-line Effective OVR Breakdown tooltip on hover/focus */}
                      {!isDragging && (
                        <span
                          role="tooltip"
                          className={`pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity absolute left-1/2 -translate-x-1/2 w-[228px] z-50 ${tooltipBelow ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
                            }`}
                        >
                          <EffectiveOvrBreakdownCard
                            breakdown={breakdown}
                            playerName={`${player.name} · ${slot.position}`}
                            forceDark
                          />
                        </span>
                      )}

                      {/* Avatar + Corner Slots (Top-Right: Effective OVR · Top-Left: Status/Consumables) */}
                      <div className={`relative rounded-md p-0.5 transition-all ${avatarFrameClass}`}>
                        <span className="sm:hidden block">
                          <PlayerAvatar
                            seed={player.avatarSeed}
                            tier={getTierFromOvr(player.ovr)}
                            primaryColor={myClub.primaryColor}
                            secondaryColor={myClub.secondaryColor}
                            size={28}
                          />
                        </span>
                        <span className="hidden sm:block">
                          <PlayerAvatar
                            seed={player.avatarSeed}
                            tier={getTierFromOvr(player.ovr)}
                            primaryColor={myClub.primaryColor}
                            secondaryColor={myClub.secondaryColor}
                            size={32}
                          />
                        </span>

                        {/* Effective OVR Corner Badge (Top-Right) */}
                        <span
                          className={`absolute -top-1 -right-1 sm:-top-1.5 sm:-right-1.5 px-1 font-mono text-[9px] sm:text-[10px] font-bold leading-tight rounded tabular-nums ${ovrBadgeClass}`}
                        >
                          {effOvr}
                        </span>

                        {/* Slot 2: Status (Tocado / Baja) & Active Consumables (.webp 18px) on Free Opposite Corner (Top-Left) */}
                        {(cornerEffects.length > 0 || isUnavailable || isKnocked) && (
                          <span
                            data-testid={`pitch-status-slot-${idx}`}
                            className="inline-flex items-center gap-0.5 absolute -top-1.5 -left-1.5 z-20"
                          >
                            {isUnavailable && (
                              <span
                                title={
                                  healthStatus === 'injured'
                                    ? `Lesionado (${injRounds} jor.)`
                                    : `Sancionado (${suspRounds} jor.)`
                                }
                                className="inline-flex items-center justify-center px-1 h-[17px] rounded bg-[#DC2626] border border-[#FCA5A5] text-[8px] font-mono font-bold text-white leading-none shadow-sm"
                              >
                                {healthStatus === 'injured' ? `🚑${injRounds}j` : `🟥${suspRounds}j`}
                              </span>
                            )}
                            {!isUnavailable && isKnocked && (
                              <span
                                title="Tocado (-12% media efectiva)"
                                className="inline-flex items-center justify-center px-1 h-[17px] rounded bg-[#B45309] border border-[#FDE68A] text-[9px] font-bold text-[#FEF3C7] leading-none shadow-sm"
                              >
                                🩹
                              </span>
                            )}
                            {cornerEffects.slice(0, 2).map((eff) => (
                              <ConsumableEffectMicroBadge key={eff.id} effect={eff} size={18} interactive={false} />
                            ))}
                          </span>
                        )}

                        {player.progression && (
                          <span className="hidden sm:inline-flex absolute -bottom-1.5 -left-1.5">
                            <PlayerProgressionBadge player={player} compact />
                          </span>
                        )}
                      </div>

                      {/* Unified compact HUD plate: Name + Tactical Slot + Fixed Physical EnergyBar (zero overlap) */}
                      <div className="mt-[2px] flex flex-col items-center gap-[2px] px-1.5 py-[2px] rounded-md bg-[#09120D]/90 border border-white/12 shadow-[0_2px_6px_rgba(0,0,0,0.45)]">
                        {/* Name Row */}
                        <div className="inline-flex items-center gap-0.5 sm:gap-1 text-[9px] sm:text-[10px] font-semibold text-white whitespace-nowrap max-w-[60px] sm:max-w-[92px] leading-none">
                          <span className="hidden sm:inline-flex shrink-0">
                            <CountryFlag code={player.nationality} size={11} showTooltip={false} />
                          </span>
                          <span className="truncate">
                            {player.name.split(' ').slice(1).join(' ') || player.name}
                          </span>
                        </div>

                        {/* Slot 1 (Tactical Position / Out-of-Position Penalty / Role Fit) — NEVER hidden by Fatigue or Tocado */}
                        <div
                          data-testid={`pitch-tactical-slot-${idx}`}
                          className={`inline-flex items-center gap-0.5 text-[8px] sm:text-[9px] font-mono font-bold px-1 py-[0.5px] rounded whitespace-nowrap leading-none ${outOfPos
                            ? penaltyPillClass
                            : breakdown.roleFitActive
                              ? 'bg-[#111E17] border border-[#56D382]/60 text-[#56D382]'
                              : 'text-[#A7F3D0]'
                            }`}
                        >
                          {outOfPos && !isMinor && <span className="hidden sm:inline">⚠</span>}
                          <span>{slot.position}</span>
                          {outOfPos && <span>-{breakdown.positionPenaltyPct}%</span>}
                          {!outOfPos && breakdown.roleFitActive && roleFitEffect && (
                            <ConsumableEffectMicroBadge effect={roleFitEffect} size={13} interactive={false} />
                          )}
                        </div>

                        {/* Slot 3 (Fixed Physical Base Bar) — ALWAYS visible, embedded snugly at card base */}
                        <div className="w-full flex items-center justify-center pt-[0.5px]">
                          <EnergyBar
                            stamina={player.stamina}
                            variant="pitch"
                            testId={`pitch-energy-bar-${idx}`}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Mentality + Bench + Wage Bill (5 cols) */}
            <section className="lg:col-span-5 space-y-5">
              {/* Mentality Selector (clean titles only + Plan Maestro active indicator) */}
              <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                    Mentalidad del Equipo
                  </h3>
                  {masterPlanEffect && (
                    <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#17281F] border border-[#CBD5E1]/60 text-[10px] font-mono font-bold text-[#E2E8F0]">
                      <ConsumableEffectMicroBadge effect={masterPlanEffect} size={18} />
                      <span>Plan Maestro</span>
                    </div>
                  )}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {MENTALITIES.map((m) => {
                    const active = draftTactics.mentality === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={classicLiveLocked}
                        onClick={() => {
                          if (classicLiveLocked) return;
                          setDraftTactics((prev) => ({ ...prev, mentality: m.id }));
                          setJustSaved(false);
                        }}
                        className={`py-2.5 px-2 rounded-lg border text-center transition-colors ${classicLiveLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'} ${active
                          ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)] text-[var(--accent-bright)] shadow-2xs'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-inner)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)]/60 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                          }`}
                      >
                        <div className="text-xs sm:text-sm font-bold leading-none">{m.label}</div>
                      </button>
                    );
                  })}
                </div>
                {hasActiveMasterPlan(activeConsumableEffects) && draftTactics.mentality === 'balanced' && (
                  <div className="mt-3 px-3 py-2 rounded-lg bg-[#FEF3C7] dark:bg-[#B45309]/25 border border-[#F59E0B]/60 flex items-start gap-2 text-xs text-[#92400E] dark:text-[#FDE68A]">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>Plan Maestro activo:</strong> con mentalidad Equilibrada no tiene efecto. Cambia a Ofensiva o Defensiva para aprovecharlo.
                    </span>
                  </div>
                )}
              </div>

              {/* Substitutes Bench */}
              <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                    Banquillo (
                    {benchPosFilter === 'ALL'
                      ? bench.length
                      : `${filteredBench.length}/${bench.length}`}
                    )
                  </h3>
                  {activeDrag ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#22C55E]">
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      Suelta sobre un jugador
                    </span>
                  ) : (
                    selectedPlayerId && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-bright)]">
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                        Elige con quién cambiar
                      </span>
                    )
                  )}
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Los suplentes recuperan +{ENERGY_BALANCE.benchRecovery}% energía en cada partido para rotar.
                </p>

                {/* Bench Position Filter (POR, DEF, MED, DEL) — ordered by OVR desc */}
                <div
                  role="group"
                  aria-label="Filtrar suplentes por posición"
                  className="mt-3 flex flex-wrap items-center gap-1 p-1 bg-[var(--bg-pill)] border border-[var(--border-inner)] rounded-lg w-full"
                >
                  {(['ALL', 'POR', 'DEF', 'MED', 'DEL'] as const).map((pos) => {
                    const count = pos === 'ALL' ? bench.length : benchLineCounts[pos];
                    const isActive = benchPosFilter === pos;
                    return (
                      <button
                        key={pos}
                        type="button"
                        data-testid={`bench-filter-${pos}`}
                        onClick={() => setBenchPosFilter(pos)}
                        className={`flex-1 min-w-[50px] inline-flex items-center justify-center gap-1 px-2 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${isActive
                          ? 'bg-[var(--bg-card)] dark:bg-[#1E3529] text-[var(--text-primary)] shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                      >
                        <span>{pos === 'ALL' ? 'Todos' : pos}</span>
                        <span
                          className={`font-mono text-[10px] tabular-nums ${isActive ? 'text-[var(--accent-bright)]' : 'opacity-65'
                            }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 space-y-2 max-h-[250px] overflow-y-auto match-scrollbar pr-1">
                  {filteredBench.length === 0 ? (
                    <div className="py-6 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-inner)] text-center text-xs text-[var(--text-secondary)]">
                      {bench.length === 0
                        ? 'No tienes suplentes en el banquillo.'
                        : `No hay suplentes en la línea ${benchPosFilter}.`}
                    </div>
                  ) : (
                    filteredBench.map((p) => {
                      const isAvailable = isPlayerAvailableForMatch(p);
                      const isSelected = selectedPlayerId === p.id;
                      const isDragging = activeDrag?.playerId === p.id;
                      const isDropHighlight = overPlayerId === p.id && !isDragging;
                      const tier = getTierFromOvr(p.ovr);
                      const tierTheme = TIER_STYLES[tier];
                      const benchEffects = getPlayerActiveConsumableEffects(p.id, activeConsumableEffects);
                      const eligibleConsCount = eligibleConsumableCountByPlayerId.get(p.id) ?? 0;
                      return (
                        <div
                          key={p.id}
                          className={`w-full rounded-lg border flex items-center gap-1 transition-all select-none ${!isAvailable
                            ? 'bg-[#FEF2F2]/75 dark:bg-[#450A0A]/30 border-[#EF4444]/45'
                            : isDragging
                              ? 'opacity-40 scale-[0.98] border-[var(--border-subtle)]'
                              : isDropHighlight
                                ? 'bg-[var(--bg-highlight)] border-[#22C55E] ring-2 ring-[#22C55E]/70 shadow-[0_0_14px_rgba(34,197,94,0.28)]'
                                : isSelected
                                  ? 'bg-[#FEF9C3] dark:bg-[#EAB308]/25 border-[#CA8A04] dark:border-[#F5C542] ring-2 ring-[#CA8A04]/40'
                                  : `${tierTheme.cardBg} hover:border-[var(--accent-primary)]`
                            }`}
                        >
                          <button
                            type="button"
                            disabled={!isAvailable}
                            aria-disabled={!isAvailable}
                            data-drop-player-id={isAvailable ? p.id : undefined}
                            data-testid={`bench-player-${p.id}`}
                            title={
                              !isAvailable
                                ? 'No disponible para alinear (lesionado o sancionado)'
                                : undefined
                            }
                            onPointerDown={(e) => {
                              if (!isAvailable) return;
                              handlePlayerPointerDown(p.id, e);
                            }}
                            onContextMenu={(e) => {
                              if (activeDragRef.current || pendingDragRef.current) e.preventDefault();
                            }}
                            onClick={() => {
                              if (!isAvailable) return;
                              handleSelectForSwap(p.id);
                            }}
                            className={`flex-1 min-w-0 py-2.5 pl-2.5 ${onApplyConsumable && eligibleConsCount > 0 ? 'pr-1' : 'pr-2.5'
                              } flex items-center justify-between gap-2 text-left ${!isAvailable
                                ? 'opacity-65 cursor-not-allowed'
                                : 'cursor-grab active:cursor-grabbing touch-pan-y'
                              }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <GripVertical
                                className={`w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 ${isAvailable ? 'opacity-65' : 'opacity-25'
                                  }`}
                              />
                              <span className={!isAvailable ? 'grayscale opacity-75 shrink-0' : 'shrink-0'}>
                                <PlayerAvatar
                                  seed={p.avatarSeed}
                                  tier={tier}
                                  primaryColor={myClub.primaryColor}
                                  secondaryColor={myClub.secondaryColor}
                                  size={36}
                                />
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)] min-w-0 flex-wrap">
                                  <CountryFlag code={p.nationality} size={15} />
                                  <span className="truncate">{p.name}</span>
                                  <PlayerStatusBadges player={p} compact />
                                  {benchEffects.map((eff) => (
                                    <ConsumableEffectMicroBadge key={eff.id} effect={eff} size={16} interactive={false} />
                                  ))}
                                </div>
                                <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--text-secondary)] font-mono tabular-nums whitespace-nowrap">
                                  <span
                                    title={getPositionFullName(p.position)}
                                    className="font-bold text-[var(--text-primary)]"
                                  >
                                    {p.position}
                                  </span>
                                  <span>· {p.age}a ·</span>
                                  <span className={`font-semibold font-sans ${tierTheme.badgeText}`}>
                                    {getTierLabel(tier)}
                                  </span>
                                </div>
                                <div className="mt-1 flex items-center">
                                  <EnergyBar
                                    stamina={p.stamina}
                                    variant="table"
                                    interactive={false}
                                  />
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <PlayerProgressionBadge player={p} compact />
                              <div
                                className={`font-mono text-sm font-bold tabular-nums px-2 py-0.5 rounded-md ${!isAvailable
                                  ? 'bg-[#DC2626] text-white'
                                  : getOvrBadgeClass(p.ovr)
                                  }`}
                              >
                                {p.ovr}
                              </div>
                            </div>
                          </button>
                          {onApplyConsumable && eligibleConsCount > 0 && (
                            <button
                              type="button"
                              data-testid={`bench-consumable-btn-${p.id}`}
                              title={`Aplicar consumible a ${p.name} (${eligibleConsCount} disponibles)`}
                              aria-label={`Aplicar consumible a ${p.name}`}
                              onClick={() => setConsumableTargetPlayerId(p.id)}
                              className="mr-2.5 px-2 py-0.5 rounded-md border font-mono text-sm font-bold leading-5 tabular-nums bg-[#EEF7F0] hover:bg-[#DCFCE7] dark:bg-[#17281F] dark:hover:bg-[#1A3526] border-[#15803D]/45 dark:border-[#56D382]/45 text-[#15803D] dark:text-[#56D382] inline-flex items-center justify-center gap-1 cursor-pointer shrink-0 transition-colors"
                            >
                              <ConsumableCardsIcon className="w-3.5 h-3.5 shrink-0" />
                              <span>{eligibleConsCount}</span>
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Wage Bill Summary */}
              <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-4 flex items-center justify-between text-xs font-mono tabular-nums">
                <div>
                  <div className="text-[var(--text-secondary)] font-sans">Masa salarial temporada</div>
                  <div className="text-base font-bold text-[var(--text-primary)]">
                    {formatExactMoney(totalSeasonSalary)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[var(--text-secondary)] font-sans">Descuento por jornada</div>
                  <div className="text-base font-bold text-[var(--danger-text)]">
                    -{formatExactMoney(salaryPerRound)}
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Clean Floating DragOverlay following cursor / finger */}
          {activeDrag && activeDragPlayer && (
            <div
              aria-hidden="true"
              style={{
                left: activeDrag.x,
                top: activeDrag.y,
              }}
              className="fixed z-50 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#0F1E16]/95 border-2 border-[#4ADE80] shadow-2xl text-white backdrop-blur-sm"
            >
              <PlayerAvatar
                seed={activeDragPlayer.avatarSeed}
                tier={getTierFromOvr(activeDragPlayer.ovr)}
                primaryColor={myClub.primaryColor}
                secondaryColor={myClub.secondaryColor}
                size={36}
                darkFrame
              />
              <div className="min-w-0">
                <div className="text-xs font-bold leading-tight whitespace-nowrap">
                  {activeDragPlayer.name}
                </div>
                <div className="text-[10px] font-mono text-[#86EFAC]">
                  {activeDragPlayer.position} · {activeDragPlayer.ovr} OVR
                </div>
              </div>
            </div>
          )}

          {/* Full Squad Roster (Desktop 14-col Table + Mobile 2-Level Compact Cards, zero horizontal scroll) */}
          <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl overflow-hidden">
            <div className="px-3.5 sm:px-5 py-3 sm:py-4 border-b border-[var(--border-inner)] flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
              <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                <div className="flex items-baseline gap-2">
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--text-primary)] leading-none">
                    Plantilla
                  </h2>
                  <span className="text-xs sm:text-sm font-normal text-[var(--text-secondary)] tabular-nums">
                    {myPlayers.length} jug.
                    {averageSquadAge ? ` · Edad ${averageSquadAge}` : ''}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowTierGuide(true)}
                  aria-expanded={showTierGuide}
                  aria-haspopup="dialog"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5 text-[var(--accent-bright)]" />
                  Rangos
                </button>
              </div>

              <div className="flex items-center gap-1 p-1 bg-[var(--bg-pill)] border border-[var(--border-inner)] rounded-lg w-full sm:w-auto">
                {(['ALL', 'POR', 'DEF', 'MED', 'DEL'] as const).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => setPosFilter(pos)}
                    className={`flex-1 sm:flex-initial px-2 sm:px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${posFilter === pos
                      ? 'bg-[var(--bg-card)] dark:bg-[#1E3529] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                  >
                    {pos === 'ALL' ? 'Todos' : pos}
                  </button>
                ))}
              </div>
            </div>

            {/* Mobile 2-Level Compact Roster Cards (< md, zero horizontal scroll) */}
            <div className="md:hidden divide-y divide-[var(--border-inner)]">
              {filteredRoster.map((p) => {
                const starterSlotIdx = draftTactics.starterIds.indexOf(p.id);
                const isStarter = starterSlotIdx >= 0;
                const slotPos =
                  isStarter && slots[starterSlotIdx] ? slots[starterSlotIdx].position : p.position;
                const breakdown = getEffectiveOvrBreakdown(
                  p,
                  slotPos,
                  activeConsumableEffects,
                  assistantCoachLevel
                );
                const tier = getTierFromOvr(p.ovr);
                const tierTheme = TIER_STYLES[tier];
                const rowEffects = getPlayerActiveConsumableEffects(p.id, activeConsumableEffects);
                const outOfPos = isStarter && breakdown.isOutOfPosition;
                const isSevereOop =
                  breakdown.positionSeverity === 'severe' ||
                  breakdown.positionSeverity === 'critical';
                const eligibleConsCount = eligibleConsumableCountByPlayerId.get(p.id) ?? 0;

                return (
                  <div key={p.id} className={`p-3 space-y-2 ${tierTheme.rowBg}`}>
                    {/* Level 1: Identity + Position/OVR + EnergyBar */}
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <PlayerAvatar
                          seed={p.avatarSeed}
                          tier={tier}
                          primaryColor={myClub.primaryColor}
                          secondaryColor={myClub.secondaryColor}
                          size={36}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1 flex-wrap">
                            <CountryFlag code={p.nationality} size={13} showTooltip={false} />
                            <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                              {p.name}
                            </span>
                            <PlayerStatusBadges player={p} compact />
                            {rowEffects.map((eff) => (
                              <ConsumableEffectMicroBadge key={eff.id} effect={eff} size={16} />
                            ))}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 flex-wrap text-[10px] font-mono text-[var(--text-secondary)]">
                            <span className="px-1.5 py-[1px] rounded bg-[var(--bg-elevated)] border border-[var(--border-strong)] font-bold text-[var(--text-primary)]">
                              {p.position}
                            </span>
                            {outOfPos && (
                              <span
                                className={`px-1 py-[1px] rounded font-bold ${
                                  isSevereOop
                                    ? 'bg-[#FEE2E2] text-[#B91C1C] border border-[#EF4444]/60 dark:bg-[#991B1B]/40 dark:text-[#FCA5A5]'
                                    : 'bg-[#FEF3C7] text-[#B45309] border border-[#F59E0B]/60 dark:bg-[#B45309]/30 dark:text-[#FDE68A]'
                                }`}
                              >
                                {slotPos} -{breakdown.positionPenaltyPct}%
                              </span>
                            )}
                            <span>{p.age}a</span>
                            <span className={`font-sans font-semibold ${tierTheme.badgeText}`}>
                              {getTierLabel(tier)}
                            </span>
                            <span className={`font-sans font-semibold ${isStarter ? 'text-[var(--accent-bright)]' : ''}`}>
                              · {isStarter ? 'Titular' : 'Sup.'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <div className="inline-flex items-center gap-1">
                          <PlayerProgressionBadge player={p} compact />
                          <EffectiveOvrBadge
                            breakdown={breakdown}
                            playerName={p.name}
                            badgeClassName={`font-mono text-xs font-bold px-2 py-0.5 rounded-md tabular-nums ${getOvrBadgeClass(
                              breakdown.effectiveOvr
                            )}`}
                          >
                            {breakdown.effectiveOvr}
                          </EffectiveOvrBadge>
                        </div>
                        <EnergyBar stamina={p.stamina} variant="table" className="w-16" />
                      </div>
                    </div>

                    {/* Level 2: 5 Stats strip + Value/Salary + Tactile Actions */}
                    <div className="grid grid-cols-5 gap-1 text-center font-mono text-[10px] tabular-nums">
                      {(
                        [
                          ['ATQ', p.stats.atk],
                          ['DEF', p.stats.def],
                          ['POR', p.stats.gk],
                          ['PAS', p.stats.pas],
                          ['REG', p.stats.dri],
                        ] as const
                      ).map(([lbl, val]) => (
                        <div
                          key={lbl}
                          className="py-1 px-0.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-inner)] flex flex-col items-center"
                        >
                          <span className="text-[9px] text-[var(--text-muted)] leading-none">{lbl}</span>
                          <span className="font-bold text-[var(--text-primary)] leading-tight mt-0.5">{val}</span>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--border-inner)]">
                      <div className="text-[11px] font-mono tabular-nums min-w-0 flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-[var(--text-primary)]">
                          {formatExactMoney(p.marketValue)}
                        </span>
                        <span
                          title={
                            isPlayerProtectedRookie(p)
                              ? 'Contrato Rookie: salario al 50% durante 1 temporada'
                              : undefined
                          }
                          className={`inline-flex items-center gap-1 ${
                            isPlayerProtectedRookie(p)
                              ? 'text-[#15803D] dark:text-[#56D382] font-semibold'
                              : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {isPlayerProtectedRookie(p) && <RookieContractBadge size={15} />}
                          {formatExactMoney(p.seasonSalary)}/t
                        </span>
                        {p.draftPickNumber && (
                          <DraftPickBadge pickNumber={p.draftPickNumber} size={22} />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {onApplyConsumable && (
                          <button
                            type="button"
                            onClick={() => setConsumableTargetPlayerId(p.id)}
                            aria-label={`Aplicar consumible a ${p.name}`}
                            className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                              eligibleConsCount > 0
                                ? 'bg-[#EEF7F0] dark:bg-[#17281F] border border-[#15803D]/50 dark:border-[#56D382]/50 text-[#15803D] dark:text-[#56D382]'
                                : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
                            }`}
                          >
                            <ConsumableCardsIcon className="w-3.5 h-3.5 shrink-0" />
                            {eligibleConsCount > 0 && (
                              <span className="font-mono text-[11px] font-bold">{eligibleConsCount}</span>
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onToggleForSale(p.id)}
                          title={
                            isPlayerProtectedRookie(p)
                              ? 'Protegido Draft: intransferible durante 1 temporada'
                              : undefined
                          }
                          className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1 ${
                            p.isForSale
                              ? 'tier-ovr-bronze'
                              : isPlayerProtectedRookie(p)
                                ? 'bg-[var(--bg-elevated)] border border-[#D97706]/50 text-[var(--text-secondary)]'
                                : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)]'
                          }`}
                        >
                          {isPlayerProtectedRookie(p) && <DraftLockBadge size={14} />}
                          <span>{p.isForSale ? 'En Venta' : 'Vender'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Full 13-Column Table (md+ intact) */}
            <div className="hidden md:block overflow-x-auto app-scrollbar">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-inner)] bg-[var(--bg-elevated)] text-[11px] font-semibold text-[var(--text-muted)]">
                    <th className="py-2.5 pl-3 sm:pl-4 pr-1 w-1" aria-label="Avatar" />
                    {renderSortHeader('ovr', 'OVR', 'left', 'py-2.5 px-1.5 sm:px-2')}
                    {renderSortHeader('name', 'Jugador', 'left', 'py-2.5 pl-1.5 sm:pl-2 pr-2 sm:pr-3')}
                    {renderSortHeader('position', 'Posición', 'left', 'py-2.5 px-2')}
                    {renderSortHeader('stamina', 'Energía', 'right', 'py-2.5 px-2')}
                    {renderSortHeader('age', 'Edad', 'right', 'py-2.5 px-2')}
                    {renderSortHeader('atk', 'ATQ', 'right', 'py-2.5 px-1.5')}
                    {renderSortHeader('def', 'DEF', 'right', 'py-2.5 px-1.5')}
                    {renderSortHeader('gk', 'POR', 'right', 'py-2.5 px-1.5')}
                    {renderSortHeader('pas', 'PAS', 'right', 'py-2.5 px-1.5')}
                    {renderSortHeader('dri', 'REG', 'right', 'py-2.5 px-1.5')}
                    {renderSortHeader('marketValue', 'Valor / Salario', 'right', 'py-2.5 px-2')}
                    <th className="py-2.5 pl-2 pr-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-inner)]">
                  {filteredRoster.map((p) => {
                    const starterSlotIdx = draftTactics.starterIds.indexOf(p.id);
                    const isStarter = starterSlotIdx >= 0;
                    const slotPos =
                      isStarter && slots[starterSlotIdx] ? slots[starterSlotIdx].position : p.position;
                    const breakdown = getEffectiveOvrBreakdown(
                      p,
                      slotPos,
                      activeConsumableEffects,
                      assistantCoachLevel
                    );
                    const tier = getTierFromOvr(p.ovr);
                    const tierTheme = TIER_STYLES[tier];
                    const ageStage = getPlayerAgeStage(p.age);
                    const country = getCountryInfo(p.nationality);
                    const rowEffects = getPlayerActiveConsumableEffects(p.id, activeConsumableEffects);
                    const outOfPos = isStarter && breakdown.isOutOfPosition;
                    const isSevereOop =
                      breakdown.positionSeverity === 'severe' ||
                      breakdown.positionSeverity === 'critical';
                    return (
                      <tr key={p.id} className={`${tierTheme.rowBg} transition-colors`}>
                        <td className="py-2 pl-3 sm:py-2.5 sm:pl-4 pr-1 w-1 whitespace-nowrap">
                          <span className="sm:hidden inline-flex shrink-0">
                            <PlayerAvatar
                              seed={p.avatarSeed}
                              tier={tier}
                              primaryColor={myClub.primaryColor}
                              secondaryColor={myClub.secondaryColor}
                              size={34}
                            />
                          </span>
                          <span className="hidden sm:inline-flex shrink-0">
                            <PlayerAvatar
                              seed={p.avatarSeed}
                              tier={tier}
                              primaryColor={myClub.primaryColor}
                              secondaryColor={myClub.secondaryColor}
                              size={38}
                            />
                          </span>
                        </td>
                        <td className="py-2 px-1.5 sm:py-2.5 sm:px-2 font-mono text-xs sm:text-sm tabular-nums whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <EffectiveOvrBadge
                              breakdown={breakdown}
                              playerName={p.name}
                              testId={`roster-player-ovr-${p.id}`}
                              badgeClassName={`inline-block font-bold px-1.5 sm:px-2 py-0.5 rounded-md ${getOvrBadgeClass(
                                breakdown.effectiveOvr
                              )}`}
                            >
                              {breakdown.effectiveOvr}
                            </EffectiveOvrBadge>
                            <PlayerProgressionBadge player={p} compact />
                          </div>
                        </td>
                        <td className="py-2 pl-1.5 sm:py-2.5 sm:pl-2 pr-2 sm:pr-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-semibold text-xs sm:text-sm text-[var(--text-primary)] whitespace-nowrap">
                              <span className="hidden sm:inline-flex shrink-0">
                                <CountryFlag code={p.nationality} size={15} />
                              </span>
                              <span className="truncate max-w-[155px] sm:max-w-none">{p.name}</span>
                              <PlayerStatusBadges player={p} compact />
                              {rowEffects.map((eff) => (
                                <ConsumableEffectMicroBadge key={eff.id} effect={eff} size={18} />
                              ))}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--text-secondary)] whitespace-nowrap">
                              <span className="sm:hidden inline-flex shrink-0">
                                <CountryFlag code={p.nationality} size={13} showTooltip={false} />
                              </span>
                              <span>{country.name}</span>
                              <span>·</span>
                              <span className={isStarter ? 'font-semibold text-[var(--accent-bright)]' : undefined}>
                                {isStarter ? 'Titular' : 'Suplente'}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <span
                              title={getPositionFullName(p.position)}
                              className="inline-block px-2 py-0.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-inner)] font-mono text-xs font-bold text-[var(--text-primary)] cursor-help"
                            >
                              {p.position}
                            </span>
                            {outOfPos && (
                              <span
                                className={`inline-flex items-center px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${isSevereOop
                                  ? 'bg-[#FEE2E2] text-[#B91C1C] border border-[#EF4444]/60 dark:bg-[#991B1B]/40 dark:text-[#FCA5A5]'
                                  : 'bg-[#FEF3C7] text-[#B45309] border border-[#F59E0B]/60 dark:bg-[#B45309]/30 dark:text-[#FDE68A]'
                                  }`}
                              >
                                {slotPos} -{breakdown.positionPenaltyPct}%
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          {(() => {
                            const energyInfo = getEnergyBandInfo(p.stamina);
                            const pctClass =
                              energyInfo.band === 'fresh'
                                ? 'text-[#15803D] dark:text-[#56D382]'
                                : energyInfo.band === 'mild'
                                  ? 'text-[#CA8A04] dark:text-[#FACC15]'
                                  : energyInfo.band === 'moderate'
                                    ? 'text-[#EA580C] dark:text-[#FB923C]'
                                    : 'text-[#DC2626] dark:text-[#F87171]';
                            return (
                              <span
                                data-testid={`roster-energy-${p.id}`}
                                data-energy-band={energyInfo.band}
                                title={energyInfo.tooltipText}
                                aria-label={energyInfo.tooltipText}
                                className={`font-bold cursor-help ${pctClass}`}
                              >
                                {energyInfo.clampedPct}%
                              </span>
                            );
                          })()}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          <span
                            title={`${p.age} años · ${ageStage.label}`}
                            className={`inline-block px-1.5 py-0.5 rounded font-semibold cursor-help ${ageStage.stage === 'prospect'
                              ? 'bg-[#DCFCE7] text-[#166534] dark:bg-[#15803D]/25 dark:text-[#86EFAC]'
                              : ageStage.stage === 'legend'
                                ? 'bg-[#FEF3C7] text-[#92400E] dark:bg-[#B45309]/25 dark:text-[#FDE68A]'
                                : 'text-[var(--text-primary)]'
                              }`}
                          >
                            {p.age}
                          </span>
                        </td>
                        {(
                          [
                            ['atk', p.stats.atk],
                            ['def', p.stats.def],
                            ['gk', p.stats.gk],
                            ['pas', p.stats.pas],
                            ['dri', p.stats.dri],
                          ] as const
                        ).map(([statKey, val]) => {
                          const delta = p.progression?.statDeltas[statKey] ?? 0;
                          return (
                            <td
                              key={statKey}
                              className="py-2.5 px-1.5 text-right font-mono text-xs tabular-nums whitespace-nowrap"
                            >
                              <span
                                title={
                                  delta !== 0
                                    ? `Evolución acumulada: ${delta > 0 ? `+${delta}` : delta}`
                                    : undefined
                                }
                                className={`inline-flex items-center justify-center gap-0.5 min-w-[28px] text-center px-1.5 py-0.5 rounded ${getStatBadgeClass(
                                  val
                                )}`}
                              >
                                <span>{val}</span>
                                {delta !== 0 && (
                                  <span
                                    className={`text-[9px] font-bold leading-none ${delta > 0
                                      ? 'text-[#15803D] dark:text-[#86EFAC]'
                                      : 'text-[#B91C1C] dark:text-[#FCA5A5]'
                                      }`}
                                  >
                                    {delta > 0 ? `+${delta}` : delta}
                                  </span>
                                )}
                              </span>
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          <div className="font-semibold text-[var(--text-primary)] flex items-center justify-end gap-1">
                            {p.draftPickNumber && (
                              <DraftPickBadge pickNumber={p.draftPickNumber} size={22} />
                            )}
                            <span>{formatExactMoney(p.marketValue)}</span>
                          </div>
                          <div
                            title={
                              isPlayerProtectedRookie(p)
                                ? 'Contrato Rookie: salario al 50% durante 1 temporada'
                                : undefined
                            }
                            className={`inline-flex items-center justify-end gap-1 ${
                              isPlayerProtectedRookie(p)
                                ? 'text-[#15803D] dark:text-[#56D382] font-semibold'
                                : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {isPlayerProtectedRookie(p) && <RookieContractBadge size={15} />}
                            <span>{formatExactMoney(p.seasonSalary)}/t</span>
                          </div>
                        </td>
                        <td className="py-2.5 pl-2 pr-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {onApplyConsumable && (
                              <button
                                type="button"
                                data-testid={`roster-consumable-btn-${p.id}`}
                                onClick={() => setConsumableTargetPlayerId(p.id)}
                                title={
                                  (eligibleConsumableCountByPlayerId.get(p.id) ?? 0) > 0
                                    ? `Aplicar consumible a ${p.name} (${eligibleConsumableCountByPlayerId.get(p.id)} disponibles)`
                                    : `Ver consumibles aplicables a ${p.name}`
                                }
                                aria-label={`Aplicar consumible a ${p.name}`}
                                className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${(eligibleConsumableCountByPlayerId.get(p.id) ?? 0) > 0
                                  ? 'bg-[#EEF7F0] hover:bg-[#DCFCE7] dark:bg-[#17281F] dark:hover:bg-[#1A3526] border border-[#15803D]/50 dark:border-[#56D382]/50 text-[#15803D] dark:text-[#56D382]'
                                  : 'bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)]'
                                  }`}
                              >
                                <ConsumableCardsIcon className="w-4 h-4 shrink-0" />
                                {(eligibleConsumableCountByPlayerId.get(p.id) ?? 0) > 0 && (
                                  <span className="font-mono text-[11px] font-bold leading-none tabular-nums">
                                    {eligibleConsumableCountByPlayerId.get(p.id)}
                                  </span>
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onToggleForSale(p.id)}
                              title={
                                isPlayerProtectedRookie(p)
                                  ? 'Protegido Draft: intransferible durante 1 temporada'
                                  : p.isForSale
                                    ? `En venta · Pulsa para retirar a ${p.name} del mercado`
                                    : `Poner a ${p.name} en venta`
                              }
                              aria-label={
                                isPlayerProtectedRookie(p)
                                  ? `${p.name} protegido por Contrato Rookie`
                                  : p.isForSale
                                    ? `Retirar a ${p.name} de la venta`
                                    : `Poner a ${p.name} en venta`
                              }
                              aria-pressed={p.isForSale}
                              className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${p.isForSale
                                ? 'tier-ovr-bronze hover:opacity-90'
                                : isPlayerProtectedRookie(p)
                                  ? 'bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] border border-[#D97706]/50'
                                  : 'bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)]'
                                }`}
                            >
                              {isPlayerProtectedRookie(p) ? (
                                <DraftLockBadge size={14} />
                              ) : (
                                <Tag className="w-3.5 h-3.5 shrink-0" />
                              )}
                              {p.isForSale && (
                                <span className="text-[11px] font-bold leading-none">En venta</span>
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* Apply Consumable Modal (Consumable -> Player) */}
      {
        applyingConsumable && onApplyConsumable && (
          <ApplyConsumableModal
            consumable={applyingConsumable}
            club={myClub}
            clubPlayers={myPlayers}
            busyAction={busyAction}
            onConfirm={(target) => onApplyConsumable(applyingConsumable.id, target)}
            onClose={() => setApplyingConsumable(null)}
          />
        )
      }

      {/* Player-First Consumable Modal (Player -> Consumable directly from Plantilla) */}
      {
        consumableTargetPlayer && onApplyConsumable && (
          <PlayerConsumableModal
            player={consumableTargetPlayer}
            club={myClub}
            clubPlayers={myPlayers}
            busyAction={busyAction}
            onApply={(consumableId, target) => onApplyConsumable(consumableId, target)}
            onOpenLocker={() => setSubTab('consumables')}
            onClose={() => setConsumableTargetPlayerId(null)}
          />
        )
      }

      {/* Starter Substitute Picker Modal */}
      {
        substituteModalSlotIdx !== null &&
        slots[substituteModalSlotIdx] &&
        starters[substituteModalSlotIdx] && (
          <StarterSubstituteModal
            starter={starters[substituteModalSlotIdx]}
            slotPosition={slots[substituteModalSlotIdx].position}
            bench={bench}
            club={myClub}
            eligibleConsumablesCount={
              eligibleConsumableCountByPlayerId.get(starters[substituteModalSlotIdx].id) ?? 0
            }
            onOpenConsumables={
              onApplyConsumable
                ? () => {
                  const starter = starters[substituteModalSlotIdx];
                  setSubstituteModalSlotIdx(null);
                  if (starter) {
                    setConsumableTargetPlayerId(starter.id);
                  }
                }
                : undefined
            }
            onSelectSubstitute={(substituteId) => {
              const starter = starters[substituteModalSlotIdx];
              if (starter) {
                swapPlayersById(starter.id, substituteId);
              }
              setSubstituteModalSlotIdx(null);
            }}
            onClose={() => setSubstituteModalSlotIdx(null)}
          />
        )
      }

      {/* Compact "Rangos" Guide Modal (portaled above mobile bars) */}
      {showTierGuide &&
        (() => {
          const tierGuideModal = (
            <div
              className="fixed inset-0 z-[75] bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))]"
              role="dialog"
              aria-modal="true"
              aria-labelledby="tier-guide-title"
              onClick={() => setShowTierGuide(false)}
            >
              <div
                className="w-full sm:max-w-md max-h-[90dvh] flex flex-col bg-[var(--bg-card)] border-t sm:border border-[var(--border-subtle)] rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-[var(--border-inner)] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Info className="w-4 h-4 text-[var(--accent-bright)]" />
                    <h3
                      id="tier-guide-title"
                      className="font-display text-xl font-bold text-[var(--text-primary)]"
                    >
                      Rangos de Calidad (OVR)
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowTierGuide(false)}
                    aria-label="Cerrar guía de rangos"
                    className="p-2 sm:p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-2.5">
                  {TIER_GUIDE_ITEMS.map((item) => {
                    const style = TIER_STYLES[item.tier];
                    return (
                      <div
                        key={item.tier}
                        className={`p-3 rounded-xl border ${style.cardBg} flex items-start justify-between gap-3`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-md text-xs font-bold ${style.ovrBadge}`}
                            >
                              {item.label}
                            </span>
                            <span className="font-mono text-xs font-bold text-[var(--text-primary)] tabular-nums">
                              {item.range} OVR
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[var(--text-secondary)] leading-snug">
                            {item.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
          return typeof document !== 'undefined'
            ? createPortal(tierGuideModal, document.body)
            : tierGuideModal;
        })()}
    </div >
  );
};
