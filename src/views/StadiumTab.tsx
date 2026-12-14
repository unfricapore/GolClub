import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Check,
  Flame,
  Sparkles,
  Target,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import type { Club, LeagueState, TicketPriceLevel } from '../types/game';
import {
  calculateAttendanceAndGateReceipts,
  calculateDynamicSponsorDuration,
  calculateDynamicTicketing,
  calculateMatchAppeal,
  calculateMaxSponsorSlots,
  calculateSponsorTerminationPenalty,
  calculateStadiumCapacity,
  calculateStadiumUpgradeCost,
  formatExactMoney,
  getClubRecurringPerRoundBreakdown,
  getDynamicSponsorMissionDisplay,
  getTierFromOvr,
  sortStandings,
  SPONSOR_CATALOG,
  TICKET_PRICES,
} from '../engine/calculations';
import {
  DYNAMIC_SPONSOR_CATALOG,
  DYNAMIC_SPONSOR_MAP,
  DYNAMIC_TICKET_TIERS,
} from '../config/economyBalance';
import { getClubStaffLevel, STAFF_EFFECT_TABLES } from '../config/staffBalance';

interface StadiumTabProps {
  league: LeagueState;
  myClub: Club;
  onUpgradeStadium: () => void;
  onChangeTicketPrice: (level: TicketPriceLevel) => void;
  onSignSponsor: (sponsorId: string) => void;
  onSignDynamicSponsor?: (sponsorId: string) => void;
  onTerminateDynamicSponsor?: (sponsorId: string) => void;
}

type SponsorLevelFilter = 'all' | '1' | '2-3' | '4-5' | '6-7' | '8-10';

export const StadiumTab: React.FC<StadiumTabProps> = ({
  league,
  myClub,
  onUpgradeStadium,
  onChangeTicketPrice,
  onSignSponsor,
  onSignDynamicSponsor,
  onTerminateDynamicSponsor,
}) => {
  const [sponsorFilter, setSponsorFilter] = useState<SponsorLevelFilter>('all');
  const [confirmTerminateId, setConfirmTerminateId] = useState<string | null>(null);

  const totalRounds = league.totalRounds || 18;
  const myPlayers = useMemo(
    () => league.players.filter((p) => p.ownerClubId === myClub.id),
    [league.players, myClub.id]
  );

  const dynamicTicketingOn = Boolean(league.dynamicTicketingEnabled);
  const dynamicSponsorsOn = Boolean(league.dynamicSponsorsEnabled);
  const extraRevenueOn = Boolean(league.extraRevenueEnabled);
  const marketingLevel = getClubStaffLevel(
    myClub.staff,
    'marketingDirector',
    Boolean(league.clubStaffEnabled)
  );
  const sponsorMult = 1 + marketingLevel * STAFF_EFFECT_TABLES.marketingSponsorFixedBonusPerLevel;

  const capacity = calculateStadiumCapacity(myClub.stadiumLevel);
  const nextCapacity =
    myClub.stadiumLevel < 10 ? calculateStadiumCapacity(myClub.stadiumLevel + 1) : capacity;
  const upgradeCost = calculateStadiumUpgradeCost(myClub.stadiumLevel);
  const canAffordUpgrade =
    myClub.stadiumLevel < 10 && myClub.budget >= 0 && myClub.budget >= upgradeCost;

  // Next scheduled home match for Dynamic Ticketing appeal preview
  const nextHomeMatch = useMemo(
    () =>
      league.matches.find(
        (m) =>
          m.season === league.currentSeason &&
          m.status !== 'finished' &&
          m.homeClubId === myClub.id
      ) ?? null,
    [league.currentSeason, league.matches, myClub.id]
  );

  const nextHomeOpponent = useMemo(
    () =>
      nextHomeMatch
        ? league.clubs.find((c) => c.id === nextHomeMatch.awayClubId) ?? null
        : null,
    [league.clubs, nextHomeMatch]
  );

  const isNextHomeFeatured = Boolean(
    extraRevenueOn && nextHomeMatch && league.featuredMatchId === nextHomeMatch.id
  );

  const matchAppeal = useMemo(
    () => calculateMatchAppeal(league, myClub, nextHomeOpponent, nextHomeMatch?.id),
    [league, myClub, nextHomeOpponent, nextHomeMatch?.id]
  );

  const gateEstimate = useMemo(() => {
    if (dynamicTicketingOn) {
      const res = calculateDynamicTicketing(
        myClub.stadiumLevel,
        myClub.ticketPrice,
        myClub.fanHappiness,
        matchAppeal.score
      );
      return {
        attendance: res.attendance,
        gateReceipts: res.gateReceipts,
        occupancyPct: res.occupancyPct,
        boycottApplied: res.isBoycott,
      };
    }
    const legacy = calculateAttendanceAndGateReceipts(
      myClub.stadiumLevel,
      myClub.ticketPrice,
      myClub.fanHappiness
    );
    return {
      attendance: legacy.attendance,
      gateReceipts: legacy.gateReceipts,
      occupancyPct: capacity > 0 ? Math.round((legacy.attendance / capacity) * 100) : 0,
      boycottApplied: false,
    };
  }, [
    capacity,
    dynamicTicketingOn,
    matchAppeal.score,
    myClub.fanHappiness,
    myClub.stadiumLevel,
    myClub.ticketPrice,
  ]);

  const cashflow = useMemo(
    () => getClubRecurringPerRoundBreakdown(league, myClub, myPlayers),
    [league, myClub, myPlayers]
  );

  const maxSponsorSlots = calculateMaxSponsorSlots(myClub.stadiumLevel);
  const activeDynamicSponsors = myClub.dynamicSponsors ?? [];

  const missionDisplayCtx = useMemo(() => {
    const standings = sortStandings(league.clubs);
    const rankIdx = standings.findIndex((c) => c.id === myClub.id);
    const starterSet = new Set(myClub.tactics.starterIds.filter((id): id is string => Boolean(id)));
    const hasGoldOrDiamondStarter = myPlayers.some((p) => {
      if (!starterSet.has(p.id)) return false;
      const tier = getTierFromOvr(p.ovr);
      return tier === 'gold' || tier === 'diamond';
    });
    return {
      currentRank: rankIdx >= 0 ? rankIdx + 1 : undefined,
      totalTeams: standings.length,
      currentFanHappiness: myClub.fanHappiness,
      hasGoldOrDiamondStarter,
    };
  }, [league.clubs, myClub.fanHappiness, myClub.id, myClub.tactics.starterIds, myPlayers]);

  const filteredDynamicCatalog = useMemo(() => {
    return DYNAMIC_SPONSOR_CATALOG.filter((sp) => {
      if (sponsorFilter === 'all') return true;
      if (sponsorFilter === '1') return sp.minStadiumLevel === 1;
      if (sponsorFilter === '2-3') return sp.minStadiumLevel >= 2 && sp.minStadiumLevel <= 3;
      if (sponsorFilter === '4-5') return sp.minStadiumLevel >= 4 && sp.minStadiumLevel <= 5;
      if (sponsorFilter === '6-7') return sp.minStadiumLevel >= 6 && sp.minStadiumLevel <= 7;
      return sp.minStadiumLevel >= 8;
    });
  }, [sponsorFilter]);

  const standTiers = Math.min(4, Math.ceil(myClub.stadiumLevel / 2.5));

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top Row: Architectural Stadium Graphic & Capacity Upgrade + Fan Happiness / Ticket Pricing */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
        {/* Stadium & Upgrade Card (7 cols) */}
        <section className="lg:col-span-7 bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5">
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-start justify-between gap-3 sm:gap-4">
            <div className="min-w-0">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)] leading-tight">
                Estadio de {myClub.clubName}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
                Nivel {myClub.stadiumLevel}/10 · Aforo máximo{' '}
                <strong className="font-mono text-[var(--text-primary)] tabular-nums">
                  {capacity.toLocaleString('es-ES')}
                </strong>{' '}
                espectadores
              </p>
            </div>
            <div className="w-full sm:w-auto flex sm:block items-baseline justify-between gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--border-inner)] text-left sm:text-right">
              <div>
                <div className="text-[11px] sm:text-xs text-[var(--text-muted)]">Taquilla estimada (local)</div>
                <div className="text-[11px] sm:text-xs text-[var(--text-secondary)] font-mono tabular-nums sm:hidden">
                  ~{gateEstimate.attendance.toLocaleString('es-ES')} ({gateEstimate.occupancyPct}%)
                </div>
              </div>
              <div>
                <div className="font-mono text-lg sm:text-xl font-bold text-[var(--accent-bright)] tabular-nums">
                  +{formatExactMoney(gateEstimate.gateReceipts)}
                </div>
                <div className="hidden sm:block text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                  ~{gateEstimate.attendance.toLocaleString('es-ES')} asistentes ({gateEstimate.occupancyPct}%)
                </div>
              </div>
            </div>
          </div>

          {/* Procedural SVG Retro-Modern Stadium Graphic scaling with Level */}
          <div className="bg-[#12261C] rounded-lg p-4 border border-[#1E3A2C]">
            <svg
              viewBox="0 0 560 170"
              className="w-full h-auto block"
              aria-label={`Estadio nivel ${myClub.stadiumLevel} con aforo de ${capacity} asientos`}
            >
              {/* Floodlights unlocked from level 3 */}
              {myClub.stadiumLevel >= 3 && (
                <>
                  <rect x="40" y="14" width="6" height="44" fill="#64748B" />
                  <rect x="31" y="10" width="24" height="10" fill="#FEF08A" />
                  <rect x="514" y="14" width="6" height="44" fill="#64748B" />
                  <rect x="505" y="10" width="24" height="10" fill="#FEF08A" />
                </>
              )}
              {/* Stadium Stands growing with level */}
              {Array.from({ length: standTiers }).map((_, idx) => {
                const y = 78 - idx * 14;
                const w = 380 + idx * 24;
                const x = (560 - w) / 2;
                return (
                  <g key={idx}>
                    <rect
                      x={x}
                      y={y}
                      width={w}
                      height="11"
                      rx="2"
                      fill={idx % 2 === 0 ? myClub.primaryColor : '#334155'}
                      stroke="#0B1410"
                      strokeWidth="1.5"
                    />
                    <rect
                      x={x + 12}
                      y={y + 4}
                      width={w - 24}
                      height="3"
                      fill={myClub.secondaryColor}
                      opacity="0.7"
                    />
                  </g>
                );
              })}

              {/* Pitch */}
              <rect x="70" y="96" width="420" height="60" rx="3" fill="#1B6E3A" stroke="#FFFFFF" strokeWidth="2" />
              <line x1="280" y1="96" x2="280" y2="156" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.8" />
              <circle cx="280" cy="126" r="14" fill="none" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.8" />
              <rect x="70" y="110" width="28" height="32" fill="none" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.8" />
              <rect x="462" y="110" width="28" height="32" fill="none" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.8" />
            </svg>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[var(--border-inner)]">
            <div className="text-sm text-[var(--text-secondary)]">
              {myClub.stadiumLevel < 10 ? (
                <>
                  Ampliar a <strong className="text-[var(--text-primary)]">Nivel {myClub.stadiumLevel + 1}</strong>:{' '}
                  <span className="font-mono tabular-nums">
                    {nextCapacity.toLocaleString('es-ES')}
                  </span>{' '}
                  asientos · Espacios de patrocinio: {calculateMaxSponsorSlots(myClub.stadiumLevel + 1)}
                </>
              ) : (
                <strong className="text-[var(--accent-bright)]">Estadio al nivel máximo (45.000 asientos).</strong>
              )}
            </div>

            {myClub.stadiumLevel < 10 && (
              <button
                type="button"
                onClick={onUpgradeStadium}
                disabled={!canAffordUpgrade}
                className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] sm:min-h-0 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  canAffordUpgrade
                    ? 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-inner)] cursor-not-allowed'
                }`}
              >
                <ArrowUpCircle className="w-4 h-4" />
                Ampliar Gradas ({formatExactMoney(upgradeCost)})
              </button>
            )}
          </div>
        </section>

        {/* Ticket Price & Fan Happiness Card (5 cols) */}
        <section className="lg:col-span-5 bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                Afición y Entradas
              </h2>
              <span className="font-mono text-lg font-bold text-[var(--text-primary)] tabular-nums">
                {myClub.fanHappiness}%
              </span>
            </div>

            {/* Fan Happiness Meter */}
            <div className="mt-2.5">
              <div className="h-3 bg-[var(--bg-elevated)] rounded-full overflow-hidden border border-[var(--border-inner)]">
                <div
                  className={`h-full transition-all duration-300 ${
                    myClub.fanHappiness >= 70
                      ? 'bg-[#15803D] dark:bg-[#56D382]'
                      : myClub.fanHappiness >= 40
                      ? 'bg-[#D97706] dark:bg-[#F59E0B]'
                      : 'bg-[#DC2626] dark:bg-[#F87171]'
                  }`}
                  style={{ width: `${myClub.fanHappiness}%` }}
                />
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-2">
                {dynamicTicketingOn
                  ? myClub.fanHappiness >= 75
                    ? 'Grada volcada: máximo atractivo y empuje en taquilla y merchandising.'
                    : myClub.fanHappiness >= 45
                      ? 'Afición estable: sube con victorias y precios razonables.'
                      : 'Grada descontenta: baja las entradas para evitar caída de asistencia.'
                  : myClub.fanHappiness >= 75
                    ? 'Ambiente eléctrico: máximo impulso en casa y alta asistencia.'
                    : myClub.fanHappiness >= 45
                      ? 'Afición estable: sube con victorias y entradas asequibles.'
                      : 'Grada descontenta: reduce el precio de entradas para recuperar apoyo.'}
              </p>
            </div>

            {/* Match Appeal Indicator (only when Dynamic Ticketing is enabled) */}
            {dynamicTicketingOn && (
              <div className="mt-4 p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-inner)] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Flame className="w-3.5 h-3.5 text-[#D97706] dark:text-[#FBBF24] shrink-0" />
                    <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {nextHomeOpponent
                        ? `Próx. en casa vs ${nextHomeOpponent.clubName}`
                        : 'Atractivo próximo partido local'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/40 text-[var(--accent-bright)]">
                      {matchAppeal.tierLabel}
                    </span>
                    <span className="font-mono text-xs font-bold text-[var(--text-primary)] tabular-nums">
                      {matchAppeal.score}/100
                    </span>
                  </div>
                </div>

                {matchAppeal.factors.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {matchAppeal.factors.map((f, idx) => (
                      <span
                        key={idx}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold border ${
                          f.delta >= 0
                            ? 'bg-[#DCFCE7]/75 dark:bg-[#123022] border-[#15803D]/35 text-[#15803D] dark:text-[#56D382]'
                            : 'bg-[#FEE2E2]/75 dark:bg-[#7F1D1D]/30 border-[#DC2626]/35 text-[#991B1B] dark:text-[#FCA5A5]'
                        }`}
                      >
                        {f.label === 'Partidazo TV' && <Tv className="w-2.5 h-2.5" />}
                        <span>{f.label}</span>
                        <span>{f.delta >= 0 ? `+${f.delta}` : f.delta}</span>
                      </span>
                    ))}
                  </div>
                )}

                {myClub.fanHappiness < 20 && (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#991B1B] dark:text-[#FCA5A5] bg-[#FEE2E2]/80 dark:bg-[#7F1D1D]/30 border border-[#EF4444]/40 rounded-md px-2.5 py-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Boicot activo (&lt;20% afición): -35% asistencia en tarifas Alta y Abusiva.
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Ticket Price Selector */}
            <div className="mt-4">
              <div className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
                Precio de entradas por partido como local
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {(Object.keys(TICKET_PRICES) as TicketPriceLevel[]).map((lvl) => {
                  const item = TICKET_PRICES[lvl];
                  const dynTier = DYNAMIC_TICKET_TIERS[lvl];
                  const active = myClub.ticketPrice === lvl;
                  const dynPreview = dynamicTicketingOn
                    ? calculateDynamicTicketing(
                        myClub.stadiumLevel,
                        lvl,
                        myClub.fanHappiness,
                        matchAppeal.score
                      )
                    : null;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => onChangeTicketPrice(lvl)}
                      className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-inner)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)]/60 hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {dynamicTicketingOn ? dynTier.label : item.label}
                        </span>
                        <span className="font-mono text-xs font-bold text-[var(--accent-bright)] tabular-nums">
                          €{dynamicTicketingOn ? dynTier.euro : item.euro}
                        </span>
                      </div>
                      {dynPreview ? (
                        <div className="mt-1.5 space-y-0.5 font-mono tabular-nums">
                          <div className="text-xs font-bold text-[var(--text-primary)]">
                            +{formatExactMoney(dynPreview.gateReceipts)}
                          </div>
                          <div className="text-[10px] text-[var(--text-secondary)]">
                            ~{dynPreview.attendance.toLocaleString('es-ES')} ({dynPreview.occupancyPct}%)
                          </div>
                          <div className="text-[10px] font-sans text-[var(--text-muted)] leading-tight">
                            {dynTier.happinessMod > 0
                              ? `+${dynTier.happinessMod}% afición`
                              : dynTier.happinessMod < 0
                                ? `${dynTier.happinessMod}% afición`
                                : 'Afición neutra'}
                            {dynPreview.isBoycott ? ' · Boicot -35%' : ''}
                          </div>
                        </div>
                      ) : (
                        <div className="text-[11px] text-[var(--text-secondary)] mt-1 leading-tight">
                          {item.desc}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Per-Round Cashflow Summary (shows ONLY active modules) */}
          <div className="pt-4 border-t border-[var(--border-inner)] space-y-1.5 text-xs font-mono tabular-nums">
            <div className="flex justify-between text-[var(--text-secondary)]">
              <span>Patrocinadores / jornada</span>
              <span className="text-[var(--accent-bright)] font-bold">
                +{formatExactMoney(cashflow.sponsorIncome)}
              </span>
            </div>
            {extraRevenueOn && (
              <div className="flex justify-between text-[var(--text-secondary)]">
                <span>Merchandising estimado / jor.</span>
                <span className="text-[var(--accent-bright)] font-bold">
                  +{formatExactMoney(cashflow.merchandisingIncome)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-[var(--text-secondary)]">
              <span>Salarios plantilla / jornada</span>
              <span className="text-[var(--danger-text)] font-bold">
                -{formatExactMoney(cashflow.salaryExpense)}
              </span>
            </div>
            {cashflow.loanPayment > 0 && (
              <div className="flex justify-between text-[var(--text-secondary)]">
                <span>Cuota crédito bancario</span>
                <span className="text-[var(--danger-text)] font-bold">
                  -{formatExactMoney(cashflow.loanPayment)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-[var(--text-primary)] font-bold pt-1 border-t border-[var(--border-inner)]">
              <span>Balance base por jornada</span>
              <span
                className={
                  cashflow.netBase >= 0 ? 'text-[var(--accent-bright)]' : 'text-[var(--danger-text)]'
                }
              >
                {cashflow.netBase >= 0 ? '+' : ''}
                {formatExactMoney(cashflow.netBase)}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Sponsors Section: Dynamic Sponsors (18 brands + mini-missions) OR Classic Legacy Sponsors */}
      {dynamicSponsorsOn ? (
        <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[var(--border-inner)]">
            <div>
              <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                Patrocinadores Vivos y Mini-Misiones
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Espacios activos:{' '}
                <strong className="font-mono text-[var(--text-primary)]">
                  {activeDynamicSponsors.length}/{maxSponsorSlots}
                </strong>{' '}
                · Contratos por jornadas con ingreso fijo + prima al cumplir objetivo.
                {marketingLevel > 0 && (
                  <span className="ml-1.5 text-[var(--accent-bright)] font-semibold">
                    (+{Math.round((sponsorMult - 1) * 100)}% Dir. Marketing)
                  </span>
                )}
              </p>
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Más espacios en Estadio Niv. 2, 4 y 7
            </div>
          </div>

          {/* Empty Sponsor Alert in T1 / Active season */}
          {activeDynamicSponsors.length === 0 && (
            <div className="p-3.5 rounded-xl bg-[#FEF3C7]/85 dark:bg-[#2B2210] border border-[#D97706]/55 flex items-center gap-3 text-xs text-[#92400E] dark:text-[#FDE68A]">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>
                <strong>Espacio libre · Elige tu primer patrocinador.</strong> Empiezas con el
                espacio de Estadio Nivel 1 disponible para firmar la marca que mejor encaje con tu
                estrategia.
              </span>
            </div>
          )}

          {/* Active Dynamic Contracts */}
          {activeDynamicSponsors.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Contratos Activos ({activeDynamicSponsors.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {activeDynamicSponsors.map((contract) => {
                  const def = DYNAMIC_SPONSOR_MAP[contract.id];
                  const mission = getDynamicSponsorMissionDisplay(contract, missionDisplayCtx);
                  const penalty = calculateSponsorTerminationPenalty(contract);
                  const canTerminate =
                    Boolean(onTerminateDynamicSponsor) &&
                    myClub.budget >= 0 &&
                    myClub.budget >= penalty;
                  const confirming = confirmTerminateId === contract.id;

                  return (
                    <div
                      key={contract.id}
                      className="p-4 rounded-xl bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/55 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="font-display text-xl font-bold text-[var(--text-primary)] leading-tight">
                              {def?.name ?? contract.name}
                            </h4>
                            <p className="text-xs text-[var(--text-secondary)]">
                              {def?.sector ?? contract.sector}
                            </p>
                          </div>
                          <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-primary)] shrink-0">
                            {contract.roundsRemaining}/{contract.durationRounds} jor.
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs tabular-nums">
                          <span className="text-[var(--accent-bright)] font-bold">
                            +{formatExactMoney(contract.perRoundPayout)} / jor.
                          </span>
                          <span className="text-[#B45309] dark:text-[#FBBF24] font-semibold">
                            Prima: +{formatExactMoney(contract.bonusPayout)}
                          </span>
                        </div>

                        {/* Mini-mission progress */}
                        <div className="p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-inner)] space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                              <Target className="w-3.5 h-3.5 text-[var(--accent-bright)] shrink-0" />
                              {def?.missionDescription ?? contract.missionDescription}
                            </span>
                            {mission.status === 'completed' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#DCFCE7] dark:bg-[#123022] text-[#15803D] dark:text-[#56D382] text-[10px] font-bold shrink-0">
                                <Check className="w-3 h-3" />
                                Cumplida
                              </span>
                            ) : mission.status === 'failed' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEE2E2] dark:bg-[#3B1219] text-[#DC2626] dark:text-[#F87171] text-[10px] font-bold shrink-0">
                                <X className="w-3 h-3" />
                                Fallida
                              </span>
                            ) : (
                              <span
                                className={`font-mono text-[11px] font-bold shrink-0 tabular-nums ${
                                  mission.status === 'on_track'
                                    ? 'text-[#15803D] dark:text-[#56D382]'
                                    : 'text-[var(--text-secondary)]'
                                }`}
                              >
                                {mission.label}
                              </span>
                            )}
                          </div>
                          <div className="h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                            <div
                              className={`h-full transition-all duration-300 ${
                                mission.status === 'completed' || mission.status === 'on_track'
                                  ? 'bg-[#15803D] dark:bg-[#56D382]'
                                  : mission.status === 'failed'
                                    ? 'bg-[#DC2626] dark:bg-[#EF4444]'
                                    : 'bg-[#D97706] dark:bg-[#FBBF24]'
                              }`}
                              style={{ width: `${mission.pct}%` }}
                            />
                          </div>
                          {mission.detail && (
                            <p
                              className={`text-[11px] leading-snug ${
                                mission.status === 'failed'
                                  ? 'text-[#DC2626] dark:text-[#F87171]'
                                  : 'text-[var(--text-muted)]'
                              }`}
                            >
                              {mission.detail}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Terminate button with inline 2-click confirmation */}
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-inner)]">
                        <span className="text-[11px] text-[var(--text-muted)]">
                          Cláusula rescisión: {formatExactMoney(penalty)}
                        </span>
                        {confirming ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmTerminateId(null)}
                              className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)] cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={!canTerminate}
                              onClick={() => {
                                setConfirmTerminateId(null);
                                onTerminateDynamicSponsor?.(contract.id);
                              }}
                              className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white cursor-pointer disabled:opacity-50"
                            >
                              Confirmar (-{formatExactMoney(penalty)})
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!canTerminate}
                            onClick={() => setConfirmTerminateId(contract.id)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                              canTerminate
                                ? 'bg-[var(--bg-card)] border-[#EF4444]/40 text-[var(--danger-text)] hover:bg-[#FEE2E2] dark:hover:bg-[#7F1D1D]/30 cursor-pointer'
                                : 'bg-[var(--bg-elevated)] border-[var(--border-inner)] text-[var(--text-muted)] cursor-not-allowed'
                            }`}
                          >
                            <Trash2 className="w-3 h-3" />
                            Rescindir
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Filter Pills for the 18-Brand Catalog */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Catálogo de Patrocinadores (18 marcas)
            </h3>
            <div className="inline-flex flex-wrap items-center gap-1 p-0.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-inner)]">
              {(
                [
                  ['all', 'Todos (18)'],
                  ['1', 'Niv. 1'],
                  ['2-3', 'Niv. 2-3'],
                  ['4-5', 'Niv. 4-5'],
                  ['6-7', 'Niv. 6-7'],
                  ['8-10', 'Niv. 8-10'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSponsorFilter(key)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                    sponsorFilter === key
                      ? 'bg-[var(--bg-highlight)] text-[var(--accent-bright)] border border-[var(--accent-primary)]/40'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredDynamicCatalog.map((sp) => {
              const signed = activeDynamicSponsors.some((c) => c.id === sp.id);
              const unlocked = myClub.stadiumLevel >= sp.minStadiumLevel;
              const hasSlot = activeDynamicSponsors.length < maxSponsorSlots;
              const duration = calculateDynamicSponsorDuration(
                sp.durationTier,
                totalRounds,
                league.currentRound || 1
              );
              const boostedPerRound = Math.round((sp.seasonPayout * sponsorMult) / totalRounds);

              return (
                <div
                  key={sp.id}
                  className={`p-4 rounded-xl border flex flex-col justify-between gap-3.5 ${
                    signed
                      ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)]/60'
                      : unlocked
                        ? 'bg-[var(--bg-elevated)] border-[var(--border-inner)]'
                        : 'bg-[var(--bg-elevated)]/55 border-[var(--border-inner)] opacity-70'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-display text-xl font-bold text-[var(--text-primary)] leading-tight">
                        {sp.name}
                      </h4>
                      <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-inner)] text-[var(--text-muted)] shrink-0">
                        Niv. {sp.minStadiumLevel}+
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">{sp.sector}</p>

                    <div className="pt-1 font-mono tabular-nums space-y-0.5">
                      <div className="text-base font-bold text-[var(--accent-bright)]">
                        +{formatExactMoney(boostedPerRound)}{' '}
                        <span className="text-xs font-normal text-[var(--text-secondary)]">
                          / jor. · {duration} jor.
                        </span>
                      </div>
                      <div className="text-xs text-[#B45309] dark:text-[#FBBF24] font-semibold">
                        Prima objetivo: +{formatExactMoney(sp.bonusPayout)}
                      </div>
                    </div>

                    <div className="p-2 rounded-lg bg-[var(--bg-card)] border border-[var(--border-inner)] text-[11px] text-[var(--text-secondary)] flex items-start gap-1.5">
                      <Target className="w-3.5 h-3.5 text-[var(--accent-bright)] shrink-0 mt-0.5" />
                      <span>{sp.missionDescription}</span>
                    </div>
                  </div>

                  {signed ? (
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-bright)]">
                      <Check className="w-4 h-4" />
                      Contrato activo
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!unlocked || !hasSlot || !onSignDynamicSponsor}
                      onClick={() => onSignDynamicSponsor?.(sp.id)}
                      className={`w-full py-2.5 sm:py-2 px-3 min-h-[40px] sm:min-h-0 rounded-lg text-xs font-semibold transition-colors ${
                        unlocked && hasSlot && onSignDynamicSponsor
                          ? 'bg-[#14201A] hover:bg-[#15803D] dark:bg-[#3E8E52] dark:hover:bg-[#4DA864] text-white cursor-pointer'
                          : 'bg-[var(--bg-card)] text-[var(--text-muted)] border border-[var(--border-inner)] cursor-not-allowed'
                      }`}
                    >
                      {!unlocked
                        ? `Requiere Estadio Nivel ${sp.minStadiumLevel}`
                        : !hasSlot
                          ? 'Sin espacios libres'
                          : 'Firmar Contrato'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[var(--border-inner)]">
            <div>
              <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                Patrocinadores de Temporada (Pago Prorrateado)
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Espacios activos:{' '}
                <strong className="font-mono text-[var(--text-primary)]">
                  {myClub.sponsors.length}/{maxSponsorSlots}
                </strong>{' '}
                · El importe de temporada se divide entre las {totalRounds} jornadas y se abona en
                cada partido.
              </p>
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Desbloquea más espacios en Estadio Niv. 2, 4 y 7
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {SPONSOR_CATALOG.map((sp) => {
              const signed = myClub.sponsors.some((s) => s.id === sp.id);
              const unlocked = myClub.stadiumLevel >= sp.minStadiumLevel;
              const hasSlot = myClub.sponsors.length < maxSponsorSlots;
              const perRound = Math.round((sp.seasonPayout * sponsorMult) / totalRounds);

              return (
                <div
                  key={sp.id}
                  className={`p-4 rounded-lg border flex flex-col justify-between gap-4 ${
                    signed
                      ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)]/60'
                      : unlocked
                        ? 'bg-[var(--bg-elevated)] border-[var(--border-inner)]'
                        : 'bg-[var(--bg-elevated)]/60 border-[var(--border-inner)] opacity-70'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                        {sp.name}
                      </h3>
                      <span className="font-mono text-xs text-[var(--text-muted)] shrink-0">
                        Niv. {sp.minStadiumLevel}+
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">{sp.tagline}</p>

                    <div className="mt-3 font-mono tabular-nums">
                      <div className="text-lg font-bold text-[var(--accent-bright)]">
                        {formatExactMoney(Math.round(sp.seasonPayout * sponsorMult))}{' '}
                        <span className="text-xs font-normal text-[var(--text-secondary)]">
                          / temp.
                        </span>
                      </div>
                      <div className="text-xs text-[var(--text-secondary)]">
                        +{formatExactMoney(perRound)} abonados por jornada
                      </div>
                    </div>
                  </div>

                  {signed ? (
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-bright)]">
                      <Check className="w-4 h-4" />
                      Contrato activo esta temporada
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!unlocked || !hasSlot}
                      onClick={() => onSignSponsor(sp.id)}
                      className={`w-full py-2.5 sm:py-2 px-3 min-h-[40px] sm:min-h-0 rounded-lg text-xs font-semibold transition-colors ${
                        unlocked && hasSlot
                          ? 'bg-[#14201A] hover:bg-[#15803D] dark:bg-[#3E8E52] dark:hover:bg-[#4DA864] text-white cursor-pointer'
                          : 'bg-[var(--bg-card)] text-[var(--text-muted)] border border-[var(--border-inner)] cursor-not-allowed'
                      }`}
                    >
                      {!unlocked
                        ? `Requiere Estadio Nivel ${sp.minStadiumLevel}`
                        : !hasSlot
                          ? 'Sin espacios libres'
                          : 'Firmar Contrato'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
