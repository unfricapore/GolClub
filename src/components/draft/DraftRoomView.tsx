import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Gift,
  History,
  ListOrdered,
  Save,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  Club,
  DraftAutoPickStrategy,
  LeagueState,
  PositionLine,
} from '../../types/game';
import {
  CASH_PER_UNUSED_STAR,
  DRAFT_AUTOPICK_STRATEGY_OPTIONS,
  MAX_PICKS_PER_CLUB,
} from '../../config/draftBalance';
import { formatExactMoney, getPositionLine } from '../../engine/calculations';
import { ClubCrest } from '../ClubCrest';
import { DraftPickBadge, DraftStarBadge } from './DraftBadges';
import { DraftRoomHeader } from './DraftRoomHeader';
import { DraftSquadPreview } from './DraftSquadPreview';
import { RookieDraftCard } from './RookieDraftCard';

interface DraftRoomViewProps {
  league: LeagueState;
  myClub: Club;
  isAdmin: boolean;
  nowMs: number;
  busy?: boolean;
  onSubmitTurn: (prospectIds: string[], passAndTakeCash?: boolean) => void;
  onSaveQueue: (prospectIds: string[], strategy: DraftAutoPickStrategy) => void;
  onForceAutoPick: () => void;
  onOpenPodiumPacks?: () => void;
  onClose: () => void;
}

export const DraftRoomView: React.FC<DraftRoomViewProps> = ({
  league,
  myClub,
  isAdmin,
  nowMs,
  busy = false,
  onSubmitTurn,
  onSaveQueue,
  onForceAutoPick,
  onOpenPodiumPacks,
  onClose,
}) => {
  const draft = league.draftState;

  const [lotteryExpanded, setLotteryExpanded] = useState(true);
  const [costFilter, setCostFilter] = useState<'ALL' | 1 | 2 | 3 | 4 | 5>('ALL');
  const [lineFilter, setLineFilter] = useState<'ALL' | PositionLine>('ALL');
  const [availableOnly, setAvailableOnly] = useState(true);
  const [mobileSection, setMobileSection] = useState<'pool' | 'squad' | 'history'>('pool');
  const [desktopSideTab, setDesktopSideTab] = useState<'squad' | 'history'>('squad');
  const [showQueueDrawer, setShowQueueDrawer] = useState(false);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const savedQueue = draft?.queues[myClub.id];
  const savedQueueIds = useMemo(() => savedQueue?.prospectIds ?? [], [savedQueue?.prospectIds]);
  const savedQueueStrategy: DraftAutoPickStrategy = savedQueue?.strategy ?? 'weakest_position';
  const savedQueueSig = useMemo(
    () => `${savedQueueStrategy}:${savedQueueIds.join(',')}`,
    [savedQueueIds, savedQueueStrategy]
  );

  const [queueDraftIds, setQueueDraftIds] = useState<string[]>(savedQueueIds);
  const [queueStrategy, setQueueStrategy] = useState<DraftAutoPickStrategy>(savedQueueStrategy);

  // Lock body scroll while Draft Room is open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Prune drafted prospects from local selection & queue draft without clobbering unsaved edits
  const draftPool = draft?.pool ?? [];
  useEffect(() => {
    if (!draft) return;
    const availableSet = new Set(draft.pool.filter((p) => !p.pickedByClubId).map((p) => p.id));
    setSelectedIds((prev) => {
      const next = prev.filter((id) => availableSet.has(id));
      return next.length === prev.length ? prev : next;
    });
    setQueueDraftIds((prev) => {
      const next = prev.filter((id) => availableSet.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [draft]);

  // Sync local queue draft only when the server-persisted queue for this club changes
  useEffect(() => {
    const availableSet = new Set(draftPool.filter((p) => !p.pickedByClubId).map((p) => p.id));
    setQueueDraftIds(savedQueueIds.filter((id) => availableSet.has(id)));
    setQueueStrategy(savedQueueStrategy);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedQueueSig, myClub.id]);

  const clubMap = useMemo(() => new Map(league.clubs.map((c) => [c.id, c])), [league.clubs]);
  const mySquad = useMemo(
    () => league.players.filter((p) => p.ownerClubId === myClub.id),
    [league.players, myClub.id]
  );

  const prospectMap = useMemo(() => new Map(draftPool.map((p) => [p.id, p])), [draftPool]);

  const filteredPool = useMemo(() => {
    return draftPool.filter((pr) => {
      if (availableOnly && pr.pickedByClubId) return false;
      if (costFilter !== 'ALL' && pr.cost !== costFilter) return false;
      if (lineFilter !== 'ALL' && getPositionLine(pr.player.position) !== lineFilter) return false;
      return true;
    });
  }, [availableOnly, costFilter, draftPool, lineFilter]);

  const draftDirection = draft?.direction ?? 1;
  const draftTurnOrder = draft?.turnOrder ?? [];
  const orderedTurnClubs = useMemo(() => {
    const ids =
      draftDirection === -1 ? [...draftTurnOrder].reverse() : [...draftTurnOrder];
    return ids
      .map((id) => clubMap.get(id))
      .filter((c): c is Club => Boolean(c));
  }, [clubMap, draftDirection, draftTurnOrder]);

  const hasUnsavedQueueChanges = useMemo(() => {
    const availableSet = new Set(draftPool.filter((p) => !p.pickedByClubId).map((p) => p.id));
    const cleanServerIds = savedQueueIds.filter((id) => availableSet.has(id));
    const cleanDraftIds = queueDraftIds.filter((id) => availableSet.has(id));
    if (queueStrategy !== savedQueueStrategy) return true;
    if (cleanDraftIds.length !== cleanServerIds.length) return true;
    return cleanDraftIds.some((id, idx) => id !== cleanServerIds[idx]);
  }, [draftPool, queueDraftIds, queueStrategy, savedQueueIds, savedQueueStrategy]);

  if (!draft || draft.status !== 'active') return null;

  const activeClub = clubMap.get(draft.activeClubId) ?? null;
  const isMyTurn = draft.activeClubId === myClub.id;
  const myStars = draft.clubBudgets[myClub.id] ?? 0;
  const myPickCount = draft.clubPickCounts[myClub.id] ?? 0;
  const slotsLeft = Math.max(0, MAX_PICKS_PER_CLUB - myPickCount);
  const maxTurnPicks = draft.format === 'snake_rounds' ? Math.min(1, slotsLeft) : slotsLeft;

  const selectedProspects = selectedIds
    .map((id) => prospectMap.get(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p && !p.pickedByClubId));

  const cartCost = selectedProspects.reduce((acc, p) => acc + p.cost, 0);
  const starsAfterCart = Math.max(0, myStars - cartCost);
  const cashAfterCart = starsAfterCart * CASH_PER_UNUSED_STAR;

  const handleToggleSelect = (prospectId: string) => {
    if (!isMyTurn) return;
    const pr = prospectMap.get(prospectId);
    if (!pr || pr.pickedByClubId) return;

    setSelectedIds((prev) => {
      if (prev.includes(prospectId)) {
        return prev.filter((id) => id !== prospectId);
      }
      if (draft.format === 'snake_rounds') {
        if (pr.cost > myStars || slotsLeft <= 0) return prev;
        return [prospectId];
      }
      if (prev.length >= maxTurnPicks) return prev;
      const currentCost = prev.reduce((acc, id) => acc + (prospectMap.get(id)?.cost ?? 0), 0);
      if (currentCost + pr.cost > myStars) return prev;
      return [...prev, prospectId];
    });
  };

  // Local batch editing for Priority Queue (0 Firestore writes until user clicks "Guardar cola")
  const handleToggleQueueItem = (prospectId: string) => {
    setQueueDraftIds((prev) =>
      prev.includes(prospectId)
        ? prev.filter((id) => id !== prospectId)
        : [...prev, prospectId].slice(0, 15)
    );
  };

  const handleMoveQueueItem = (index: number, dir: -1 | 1) => {
    setQueueDraftIds((prev) => {
      const targetIdx = index + dir;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[targetIdx]] = [next[targetIdx], next[index]];
      return next;
    });
  };

  const handleChangeStrategy = (strategy: DraftAutoPickStrategy) => {
    setQueueStrategy(strategy);
  };

  const handleSaveQueueBatch = () => {
    if (!hasUnsavedQueueChanges || busy) return;
    onSaveQueue(queueDraftIds, queueStrategy);
  };

  const handleDiscardQueueDraft = () => {
    const availableSet = new Set(draft.pool.filter((p) => !p.pickedByClubId).map((p) => p.id));
    setQueueDraftIds(savedQueueIds.filter((id) => availableSet.has(id)));
    setQueueStrategy(savedQueueStrategy);
  };

  const pendingPacksCount = myClub.pendingPacks?.length ?? 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Sala del Draft · Temporada ${draft.season}`}
      className="fixed inset-0 z-[70] h-[100dvh] w-full max-w-[100vw] flex flex-col bg-[var(--bg-app)] text-[var(--text-primary)] overflow-hidden"
    >
      {/* 1. MODULAR NIGHT-STADIUM HEADER */}
      <DraftRoomHeader
        draft={draft}
        activeClub={activeClub}
        myClub={myClub}
        isMyTurn={isMyTurn}
        isAdmin={isAdmin}
        nowMs={nowMs}
        busy={busy}
        onForceAutoPick={onForceAutoPick}
        onClose={onClose}
      />

      {/* 2. SCROLLABLE BODY */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain app-scrollbar">
        <div className="max-w-7xl mx-auto px-3 sm:px-5 py-3.5 sm:py-4 space-y-3.5">
          {/* Podium Pack Reminder Banner (if user has unopened podium packs before picking) */}
          {pendingPacksCount > 0 && onOpenPodiumPacks && (
            <div className="rounded-xl bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#D97706]/60 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E] dark:text-[#FDE68A]">
              <div className="flex items-center gap-2 min-w-0">
                <Gift className="w-4 h-4 shrink-0" />
                <span>
                  Tienes <strong>{pendingPacksCount}</strong>{' '}
                  {pendingPacksCount === 1 ? 'Sobre de Podio' : 'Sobres de Podio'} pendiente
                  {pendingPacksCount === 1 ? '' : 's'}. Puedes abrirlo antes de realizar tu pick para ver qué posiciones reforzar.
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenPodiumPacks}
                className="px-3 py-1.5 rounded-lg bg-[#D97706] hover:bg-[#B45309] text-white font-bold cursor-pointer shrink-0"
              >
                Abrir Sobres
              </button>
            </div>
          )}

          {/* COLLAPSIBLE LOTTERY RESULT (6★ TAIL) */}
          {draft.lotteryResult.entries.length > 0 && (
            <section className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] overflow-hidden">
              <button
                type="button"
                onClick={() => setLotteryExpanded((v) => !v)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles className="w-4 h-4 text-[#D97706] dark:text-[#FACC15] shrink-0" />
                  <span className="font-display font-bold text-base sm:text-lg tracking-wide uppercase truncate">
                    Resultado del Sorteo · Cola 6★
                  </span>
                  <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[10px] font-semibold text-[var(--text-secondary)]">
                    {draft.lotteryResult.weightMode === 'equal'
                      ? 'Igualdad de opciones'
                      : 'Ponderado suave'}
                  </span>
                </div>
                {lotteryExpanded ? (
                  <ChevronUp className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                )}
              </button>

              {lotteryExpanded && (
                <div className="px-3.5 pb-3 pt-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 border-t border-[var(--border-inner)]">
                  {[...draft.lotteryResult.entries]
                    .sort((a, b) => a.drawnPick - b.drawnPick)
                    .map((entry) => {
                      const club = clubMap.get(entry.clubId);
                      if (!club) return null;
                      return (
                        <div
                          key={entry.clubId}
                          className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 min-w-0 ${
                            entry.drawnPick === 1
                              ? 'bg-[#FEF9C3]/65 dark:bg-[#2B2210]/70 border-[#D97706]/55'
                              : 'bg-[var(--bg-elevated)] border-[var(--border-inner)]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <DraftPickBadge pickNumber={entry.drawnPick} size={30} />
                            <ClubCrest
                              primaryColor={club.primaryColor}
                              secondaryColor={club.secondaryColor}
                              shortName={club.shortName}
                              crest={club.crest}
                              size={24}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">{club.clubName}</div>
                              <div className="text-[10px] text-[var(--text-secondary)] flex flex-wrap items-center gap-1">
                                <span className="font-mono">{entry.finishPos}º</span>
                                <span>·</span>
                                <span className="font-mono">{entry.oddsFirstPickPct}% #1</span>
                                {entry.blockedFirstPick && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#FEE2E2] dark:bg-[#991B1B]/40 text-[#B91C1C] dark:text-[#FCA5A5] font-semibold">
                                    Sin #1 por repetir
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </section>
          )}

          {/* TURN ORDER STRIP */}
          <section className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-3">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                <Users className="w-3.5 h-3.5 text-[#15803D] dark:text-[#56D382]" />
                <span>
                  Orden de Turnos{' '}
                  {draft.format === 'snake_rounds'
                    ? `· Ronda ${draft.round} (${draft.direction === 1 ? '→' : '←'})`
                    : ''}
                </span>
              </div>
              <span className="text-[11px] font-mono text-[var(--text-secondary)] tabular-nums">
                {draft.picksLog.length} picks realizados
              </span>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {orderedTurnClubs.map((club, idx) => {
                const isActive = draft.activeClubId === club.id;
                const isDone = draft.doneClubIds.includes(club.id);
                const remStars = draft.clubBudgets[club.id] ?? 0;
                const isMine = club.id === myClub.id;
                return (
                  <div
                    key={club.id}
                    className={`shrink-0 px-2.5 py-1.5 rounded-lg border flex items-center gap-2 transition-all ${
                      isActive
                        ? 'bg-[var(--bg-highlight)] border-[#15803D] dark:border-[#56D382] shadow-[0_0_12px_rgba(86,211,130,0.3)]'
                        : isDone
                          ? 'bg-[var(--bg-elevated)]/65 border-[var(--border-inner)] opacity-60'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]'
                    }`}
                  >
                    <span className="font-mono text-[10px] font-bold text-[var(--text-muted)] tabular-nums">
                      {idx + 1}.
                    </span>
                    <ClubCrest
                      primaryColor={club.primaryColor}
                      secondaryColor={club.secondaryColor}
                      shortName={club.shortName}
                      crest={club.crest}
                      size={22}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-tight flex items-center gap-1">
                        <span className="truncate max-w-[78px]">{club.shortName}</span>
                        {isMine && (
                          <span className="text-[9px] px-1 rounded bg-[#15803D] dark:bg-[#56D382] text-white dark:text-[#0B140F] font-bold">
                            TÚ
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-[10px] font-mono tabular-nums text-[var(--text-secondary)]">
                        {isDone ? (
                          <span className="text-[#15803D] dark:text-[#56D382] font-semibold">
                            Listo
                          </span>
                        ) : (
                          <>
                            <DraftStarBadge size={12} />
                            <span>{remStars}★</span>
                            {isActive && (
                              <span className="text-[#15803D] dark:text-[#56D382] font-bold">
                                · En turno
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* FILTERS BAR + PRIORITY QUEUE ACCESS + MOBILE TAB SWITCH */}
          <section className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Cost filter chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(['ALL', 5, 4, 3, 2, 1] as const).map((costVal) => {
                  const active = costFilter === costVal;
                  return (
                    <button
                      key={String(costVal)}
                      type="button"
                      onClick={() => setCostFilter(costVal)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#15803D] dark:bg-[#56D382] text-white dark:text-[#0B140F] border-transparent'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                      }`}
                    >
                      {costVal === 'ALL' ? (
                        'Todos'
                      ) : (
                        <>
                          <span>{costVal}</span>
                          <DraftStarBadge size={13} />
                        </>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Priority Queue Button + Unsaved Changes Indicator */}
              <div className="flex flex-wrap items-center gap-2">
                {hasUnsavedQueueChanges && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSaveQueueBatch}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#15803D] hover:bg-[#166534] dark:bg-[#56D382] dark:hover:bg-[#6EE798] text-white dark:text-[#0B140F] shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5 shrink-0" />
                    <span>Guardar cola</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowQueueDrawer((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    showQueueDrawer || hasUnsavedQueueChanges
                      ? 'bg-[#FEF3C7] dark:bg-[#2B2210] border-[#D97706] text-[#92400E] dark:text-[#FACC15]'
                      : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <ListOrdered className="w-3.5 h-3.5 shrink-0" />
                  <span>Mi Cola ({queueDraftIds.length})</span>
                  {hasUnsavedQueueChanges && (
                    <span
                      className="w-2 h-2 rounded-full bg-[#D97706] dark:bg-[#FACC15] shrink-0"
                      title="Cambios sin guardar"
                    />
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Line filter chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(['ALL', 'POR', 'DEF', 'MED', 'DEL'] as const).map((lineVal) => {
                  const active = lineFilter === lineVal;
                  return (
                    <button
                      key={lineVal}
                      type="button"
                      onClick={() => setLineFilter(lineVal)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--bg-highlight)] border-[#15803D] dark:border-[#56D382] text-[#15803D] dark:text-[#56D382]'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {lineVal === 'ALL' ? 'Todas las líneas' : lineVal}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={availableOnly}
                    onChange={(e) => setAvailableOnly(e.target.checked)}
                    className="rounded accent-[#15803D] dark:accent-[#56D382]"
                  />
                  <span>Solo disponibles</span>
                </label>

                {/* Mobile Pool / Plantilla / History switcher */}
                <div className="lg:hidden inline-flex rounded-lg bg-[var(--bg-elevated)] p-0.5 border border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => setMobileSection('pool')}
                    className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                      mobileSection === 'pool'
                        ? 'bg-[#15803D] dark:bg-[#56D382] text-white dark:text-[#0B140F]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Pool ({filteredPool.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileSection('squad')}
                    className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                      mobileSection === 'squad'
                        ? 'bg-[#15803D] dark:bg-[#56D382] text-white dark:text-[#0B140F]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Plantilla ({mySquad.length}
                    {selectedProspects.length > 0 ? `+${selectedProspects.length}` : ''})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileSection('history')}
                    className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                      mobileSection === 'history'
                        ? 'bg-[#15803D] dark:bg-[#56D382] text-white dark:text-[#0B140F]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Historial ({draft.picksLog.length})
                  </button>
                </div>
              </div>
            </div>

            {/* COLLAPSIBLE PRIORITY QUEUE PANEL (batch-saved in 1 Firestore write via "Guardar cola") */}
            {showQueueDrawer && (
              <div className="mt-2 pt-3 border-t border-[var(--border-inner)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                        Mi Cola de Prioridades y Auto-pick
                      </h3>
                      {hasUnsavedQueueChanges && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#D97706]/60 text-[10px] font-bold text-[#92400E] dark:text-[#FACC15]">
                          Cambios sin guardar
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                      Si se agota tu tiempo, el motor elegirá primero de tu cola respetando estrellas y el límite de {MAX_PICKS_PER_CLUB} picks. Pulsa <strong>Guardar cola</strong> para confirmar los cambios.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {hasUnsavedQueueChanges && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleDiscardQueueDraft}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
                      >
                        Descartar
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!hasUnsavedQueueChanges || busy}
                      onClick={handleSaveQueueBatch}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#15803D] hover:bg-[#166534] dark:bg-[#56D382] dark:hover:bg-[#6EE798] text-white dark:text-[#0B140F] text-xs font-bold cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Save className="w-3.5 h-3.5 shrink-0" />
                      <span>Guardar cola</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowQueueDrawer(false)}
                      className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      aria-label="Cerrar cola de prioridades"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Auto-pick strategy selector */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {DRAFT_AUTOPICK_STRATEGY_OPTIONS.map((opt) => {
                    const active = queueStrategy === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleChangeStrategy(opt.value)}
                        className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--bg-highlight)] border-[#15803D] dark:border-[#56D382]'
                            : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]'
                        }`}
                      >
                        <div className="text-xs font-bold">{opt.label}</div>
                        <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                          {opt.description}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Ordered favorites list */}
                {queueDraftIds.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] bg-[var(--bg-elevated)] rounded-lg p-3 border border-dashed border-[var(--border-subtle)]">
                    Tu cola está vacía. Pulsa <strong>★ / A mi cola</strong> en cualquier cromo del pool para fijar tus favoritos.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto app-scrollbar">
                    {queueDraftIds.map((pid, idx) => {
                      const pr = prospectMap.get(pid);
                      if (!pr) return null;
                      return (
                        <div
                          key={pid}
                          className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-inner)] flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono text-xs font-bold text-[#15803D] dark:text-[#56D382] w-5 text-center">
                              #{idx + 1}
                            </span>
                            <span className="font-mono text-xs font-bold px-1.5 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)]">
                              {pr.player.ovr} {pr.player.position}
                            </span>
                            <span className="text-xs font-bold truncate">{pr.player.name}</span>
                            <span className="inline-flex items-center gap-0.5 font-mono text-xs font-bold text-[#92400E] dark:text-[#FACC15] shrink-0">
                              {pr.cost}
                              <DraftStarBadge size={13} />
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveQueueItem(idx, -1)}
                              className="p-1 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] disabled:opacity-35 cursor-pointer"
                              aria-label="Subir prioridad"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === queueDraftIds.length - 1}
                              onClick={() => handleMoveQueueItem(idx, 1)}
                              className="p-1 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] disabled:opacity-35 cursor-pointer"
                              aria-label="Bajar prioridad"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleQueueItem(pid)}
                              className="p-1 rounded text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEE2E2]/60 dark:hover:bg-[#991B1B]/30 cursor-pointer"
                              aria-label="Quitar de la cola"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* MAIN WORKSPACE: ROOKIE CARDS POOL + PICKS HISTORY */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Global Pool Grid */}
            <section
              className={`lg:col-span-8 ${mobileSection === 'pool' ? 'block' : 'hidden lg:block'}`}
            >
              {filteredPool.length === 0 ? (
                <div className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-8 text-center text-sm text-[var(--text-secondary)]">
                  No hay rookies que coincidan con estos filtros.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3">
                  {filteredPool.map((pr) => {
                    const isSelected = selectedIds.includes(pr.id);
                    const qIdx = queueDraftIds.indexOf(pr.id);
                    const canAfford =
                      draft.format === 'snake_rounds'
                        ? pr.cost <= myStars && slotsLeft > 0
                        : selectedIds.length < maxTurnPicks && cartCost + pr.cost <= myStars;
                    return (
                      <RookieDraftCard
                        key={pr.id}
                        prospect={pr}
                        pickedByClub={pr.pickedByClubId ? clubMap.get(pr.pickedByClubId) : null}
                        selected={isSelected}
                        inQueue={qIdx >= 0}
                        queuePosition={qIdx >= 0 ? qIdx + 1 : undefined}
                        canSelect={canAfford}
                        isMyTurn={isMyTurn}
                        onToggleSelect={handleToggleSelect}
                        onToggleQueue={handleToggleQueueItem}
                      />
                    );
                  })}
                </div>
              )}
            </section>

            {/* Right Sidebar: Live Squad Preview + Picks History (Tab-switched on desktop & mobile) */}
            <aside
              className={`lg:col-span-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] overflow-hidden ${
                mobileSection === 'squad' || mobileSection === 'history'
                  ? 'block'
                  : 'hidden lg:block'
              }`}
            >
              {/* Desktop Sidebar Tab Header */}
              <div className="hidden lg:grid grid-cols-2 p-1 bg-[var(--bg-elevated)] border-b border-[var(--border-inner)] gap-1">
                <button
                  type="button"
                  onClick={() => setDesktopSideTab('squad')}
                  className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    desktopSideTab === 'squad'
                      ? 'bg-[#15803D] dark:bg-[#56D382] text-white dark:text-[#0B140F]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Mi Plantilla ({mySquad.length}
                    {selectedProspects.length > 0 ? `+${selectedProspects.length}` : ''})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setDesktopSideTab('history')}
                  className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    desktopSideTab === 'history'
                      ? 'bg-[#15803D] dark:bg-[#56D382] text-white dark:text-[#0B140F]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <History className="w-3.5 h-3.5 shrink-0" />
                  <span>Historial ({draft.picksLog.length})</span>
                </button>
              </div>

              {/* Squad Preview View */}
              <div
                className={
                  mobileSection === 'squad'
                    ? desktopSideTab === 'squad'
                      ? 'block'
                      : 'block lg:hidden'
                    : desktopSideTab === 'squad'
                      ? 'hidden lg:block'
                      : 'hidden'
                }
              >
                <DraftSquadPreview
                  club={myClub}
                  squad={mySquad}
                  cartProspects={selectedProspects}
                />
              </div>

              {/* Picks History View */}
              <div
                className={
                  mobileSection === 'history'
                    ? desktopSideTab === 'history'
                      ? 'block'
                      : 'block lg:hidden'
                    : desktopSideTab === 'history'
                      ? 'hidden lg:block'
                      : 'hidden'
                }
              >
                <div className="lg:hidden px-3.5 py-2.5 bg-[var(--bg-elevated)] border-b border-[var(--border-inner)] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
                    <History className="w-3.5 h-3.5 text-[#15803D] dark:text-[#56D382]" />
                    <span>Historial de Picks</span>
                  </div>
                  <span className="font-mono text-[11px] font-bold text-[var(--text-secondary)] tabular-nums">
                    {draft.picksLog.length}
                  </span>
                </div>

                {draft.picksLog.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                    Aún no se ha confirmado ningún pick en la Temporada {draft.season}.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-inner)] lg:max-h-[540px] lg:overflow-y-auto app-scrollbar">
                    {[...draft.picksLog].reverse().map((entry) => {
                      const cl = clubMap.get(entry.clubId);
                      return (
                        <div
                          key={`${entry.pickNumber}_${entry.prospectId}`}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <DraftPickBadge pickNumber={entry.pickNumber} size={28} />
                            <div className="min-w-0">
                              <div className="font-bold truncate flex items-center gap-1">
                                <span className="truncate">{entry.playerName}</span>
                                <span className="font-mono text-[10px] px-1 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shrink-0">
                                  {entry.ovr} {entry.position}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] mt-0.5">
                                {cl && (
                                  <ClubCrest
                                    primaryColor={cl.primaryColor}
                                    secondaryColor={cl.secondaryColor}
                                    shortName={cl.shortName}
                                    crest={cl.crest}
                                    size={14}
                                  />
                                )}
                                <span className="truncate">{cl?.clubName ?? entry.clubId}</span>
                                {entry.isAutoPick && (
                                  <span className="px-1 rounded bg-[#FEF3C7] dark:bg-[#2B2210] text-[#92400E] dark:text-[#FACC15] text-[9px] font-bold shrink-0">
                                    Auto
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-col items-end shrink-0">
                            <span className="inline-flex items-center gap-0.5 font-display font-extrabold text-sm text-[#92400E] dark:text-[#FACC15] tabular-nums">
                              {entry.cost}
                              <DraftStarBadge size={14} />
                            </span>
                            {entry.unusedStarsCash && entry.unusedStarsCash > 0 && (
                              <span className="text-[10px] font-mono text-[#15803D] dark:text-[#56D382] tabular-nums">
                                +{formatExactMoney(entry.unusedStarsCash)}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </aside>
          </div>
        </div>
      </div>

      {/* 3. PINNED SAFE-AREA FOOTER (LIVE CART & CONFIRM CTA) */}
      <footer className="shrink-0 bg-[var(--bg-card)] border-t-2 border-[var(--border-subtle)] dark:border-[rgba(86,211,130,0.35)] px-3 sm:px-5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-6px_20px_rgba(0,0,0,0.18)]">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {/* Cart Summary */}
          <div className="min-w-0 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            {isMyTurn ? (
              <>
                <span className="inline-flex items-center gap-1 font-bold text-[var(--text-primary)]">
                  <DraftStarBadge size={16} />
                  {selectedProspects.length > 0
                    ? selectedProspects.map((p) => `${p.cost}★`).join(' + ')
                    : '0★ seleccionadas'}
                </span>
                <span className="text-[var(--text-secondary)] font-mono tabular-nums">
                  · {myPickCount + selectedProspects.length}/{MAX_PICKS_PER_CLUB} picks
                </span>
                <span className="inline-flex items-center gap-1 font-mono font-bold text-[#15803D] dark:text-[#56D382] tabular-nums">
                  <Coins className="w-3.5 h-3.5 shrink-0" />
                  {starsAfterCart > 0
                    ? `Sobran ${starsAfterCart}★ → +${formatExactMoney(cashAfterCart)} en caja`
                    : 'Presupuesto completo'}
                </span>
              </>
            ) : (
              <span className="text-[var(--text-secondary)]">
                Esperando el turno de{' '}
                <strong className="text-[var(--text-primary)]">
                  {activeClub?.clubName ?? 'otro club'}
                </strong>
                . Mientras tanto puedes ajustar <strong>Mi Cola de Prioridades</strong>.
              </span>
            )}
          </div>

          {/* Action Buttons */}
          {isMyTurn && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {selectedProspects.length > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setSelectedIds([])}
                  className="px-3 py-2 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
                >
                  Limpiar
                </button>
              )}

              {draft.format === 'snake_rounds' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    onSubmitTurn([], true);
                    setSelectedIds([]);
                  }}
                  className="px-3 py-2 rounded-lg bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#D97706]/65 text-[#92400E] dark:text-[#FACC15] text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Pasar y cobrar caja (+{formatExactMoney(myStars * CASH_PER_UNUSED_STAR)})
                </button>
              )}

              <button
                type="button"
                disabled={busy || (draft.format === 'snake_rounds' && selectedProspects.length !== 1)}
                onClick={() => {
                  onSubmitTurn(
                    selectedProspects.map((p) => p.id),
                    selectedProspects.length === 0
                  );
                  setSelectedIds([]);
                }}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] sm:min-h-0 rounded-lg bg-[#15803D] hover:bg-[#166534] dark:bg-[#56D382] dark:hover:bg-[#6EE798] text-white dark:text-[#0B140F] text-xs sm:text-sm font-bold shadow cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>
                  {selectedProspects.length > 0
                    ? `Confirmar Pick (${cartCost}★)`
                    : `Pasar y cobrar +${formatExactMoney(myStars * CASH_PER_UNUSED_STAR)}`}
                </span>
              </button>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
};
