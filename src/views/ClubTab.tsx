import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Briefcase,
  Check,
  ClipboardList,
  Dumbbell,
  FlaskConical,
  HeartPulse,
  Landmark,
  Lock,
  Megaphone,
  Search,
  Sparkles,
  Sprout,
  UserCheck,
} from 'lucide-react';
import type { BankId, Club, LeagueState, StaffRole } from '../types/game';
import {
  calculateClubEstimatedRecurringIncomePerRound,
  calculateEarlyRepaymentAmount,
  evaluateLoanOffer,
  formatExactMoney,
  getPositionFullName,
  getTierLabel,
} from '../engine/calculations';
import { BANK_CATALOG, BANK_CONSTRAINTS } from '../config/economyBalance';
import {
  getClubStaffLevel,
  getStaffNextUpgradeCost,
  STAFF_CATALOG,
} from '../config/staffBalance';
import { CountryFlag } from '../components/CountryFlag';
import { getOvrBadgeClass, getTierFromOvr, PlayerAvatar } from '../components/PlayerAvatar';

interface ClubTabProps {
  league: LeagueState;
  myClub: Club;
  isDemo: boolean;
  busyAction?: string | null;
  onUpgradeStaff: (role: StaffRole) => void;
  onChooseYouthTrial: (candidateId: string) => void;
  onSignPrivateScout: () => void;
  onTakeLoan: (bankId: BankId, principal: number) => void;
  onRepayLoanEarly: () => void;
  onDemoTriggerDilemma?: () => void;
  onDemoTriggerYouthTrial?: () => void;
  onDemoTriggerPrivateScout?: () => void;
}

type ClubSubTab = 'staff' | 'bank';

const STAFF_ICONS: Record<StaffRole, React.ComponentType<{ className?: string }>> = {
  fitnessCoach: Dumbbell,
  chiefScout: Search,
  chiefMedic: HeartPulse,
  marketingDirector: Megaphone,
  youthDirector: Sprout,
  assistantCoach: ClipboardList,
};

export const ClubTab: React.FC<ClubTabProps> = ({
  league,
  myClub,
  isDemo,
  busyAction,
  onUpgradeStaff,
  onChooseYouthTrial,
  onSignPrivateScout,
  onTakeLoan,
  onRepayLoanEarly,
  onDemoTriggerDilemma,
  onDemoTriggerYouthTrial,
  onDemoTriggerPrivateScout,
}) => {
  const staffEnabled = Boolean(league.clubStaffEnabled);
  const bankEnabled = Boolean(league.bankLoansEnabled);
  const extraRevEnabled = Boolean(league.extraRevenueEnabled);
  const dilemmasEnabled = Boolean(league.randomDilemmasEnabled);

  const [subTab, setSubTab] = useState<ClubSubTab>(staffEnabled ? 'staff' : 'bank');
  const activeSubTab: ClubSubTab =
    staffEnabled && bankEnabled ? subTab : staffEnabled ? 'staff' : 'bank';

  const [selectedAmounts, setSelectedAmounts] = useState<Record<BankId, number>>(() => ({
    bank_caja_vecinal: BANK_CATALOG[0].amountPresets[0],
    bank_cantabria: BANK_CATALOG[1].amountPresets[0],
    bank_bbvia: BANK_CATALOG[2].amountPresets[0],
    bank_prestige: BANK_CATALOG[3].amountPresets[0],
  }));

  const myPlayers = useMemo(
    () => league.players.filter((p) => p.ownerClubId === myClub.id),
    [league.players, myClub.id]
  );

  const estimatedRecurring = useMemo(
    () => calculateClubEstimatedRecurringIncomePerRound(league, myClub, myPlayers),
    [league, myClub, myPlayers]
  );

  const maxInstallmentAllowed = Math.floor(
    estimatedRecurring * BANK_CONSTRAINTS.solvencyMaxInstallmentRatio
  );

  const hasNegativeBudget = myClub.budget < 0;
  const activeLoan = myClub.loan ?? null;
  const earlyRepay = activeLoan ? calculateEarlyRepaymentAmount(activeLoan) : null;
  const youthTrial = myClub.youthTrial ?? null;
  const scoutPrivateOffer = myClub.scoutPrivateOffer ?? null;

  const isSprintLocked =
    league.status === 'active' &&
    league.totalRounds > 0 &&
    league.totalRounds - league.currentRound <= BANK_CONSTRAINTS.finalSprintRemainingRoundsLock;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header & Dynamic Subtabs */}
      <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-3.5 sm:p-5 space-y-3 sm:space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)] leading-tight">
              Gestión del Club · {myClub.clubName}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
              {staffEnabled && bankEnabled
                ? 'Invierte en cuerpo técnico permanente (€0 mantenimiento) y gestiona financiación bancaria estratégica.'
                : staffEnabled
                  ? 'Invierte en los 6 empleados permanentes del cuerpo técnico (€0 mantenimiento por jornada).'
                  : 'Financiación estratégica con 4 entidades bancarias y control de solvencia.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
            <span className="px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-inner)] text-[var(--text-secondary)]">
              Caja:{' '}
              <strong
                className={
                  hasNegativeBudget ? 'text-[var(--danger-text)]' : 'text-[var(--accent-bright)]'
                }
              >
                {formatExactMoney(myClub.budget)}
              </strong>
            </span>
            {activeLoan && (
              <span className="px-3 py-1.5 rounded-lg bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#D97706]/55 text-[#92400E] dark:text-[#F5C451] font-semibold">
                Crédito activo · {activeLoan.remainingInstallments} cuotas
              </span>
            )}
          </div>
        </div>

        {hasNegativeBudget && (
          <div className="px-3.5 py-2.5 rounded-lg bg-[#FEE2E2] dark:bg-[#7F1D1D]/35 border border-[#EF4444]/55 flex items-start gap-2 text-xs text-[#991B1B] dark:text-[#FECACA]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              <strong>Saldo negativo activo:</strong> las nuevas compras, pujas y mejoras de estadio o
              cuerpo técnico quedan bloqueadas hasta recuperar saldo positivo (≥ €0). Tu plantilla y
              el avance de jornadas continúan con normalidad.
            </span>
          </div>
        )}

        {staffEnabled && bankEnabled && (
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[var(--bg-pill)] rounded-lg border border-[var(--border-inner)]">
            <button
              type="button"
              onClick={() => setSubTab('staff')}
              className={`inline-flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                activeSubTab === 'staff'
                  ? 'bg-[var(--bg-card)] dark:bg-[#1E3529] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Briefcase className="w-4 h-4 shrink-0" />
              <span>Cuerpo Técnico</span>
              {(youthTrial || scoutPrivateOffer) && (
                <span className="px-1.5 py-0.5 rounded-full bg-[var(--accent-primary)] text-white text-[10px] font-mono leading-none">
                  {(youthTrial ? 1 : 0) + (scoutPrivateOffer ? 1 : 0)}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('bank')}
              className={`inline-flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                activeSubTab === 'bank'
                  ? 'bg-[var(--bg-card)] dark:bg-[#1E3529] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Landmark className="w-4 h-4 shrink-0" />
              <span>Banca y Créditos</span>
              {activeLoan && (
                <span className="w-2 h-2 rounded-full bg-[#D97706] dark:bg-[#F5C451]" />
              )}
            </button>
          </div>
        )}
      </section>

      {/* =================================================================== */}
      {/* SUBSECTION A: CUERPO TÉCNICO (6 EMPLEADOS + EQUIPO B + AGENDA)      */}
      {/* =================================================================== */}
      {staffEnabled && activeSubTab === 'staff' && (
        <div className="space-y-6">
          {/* Active Youth Trial ("Pruebas del Equipo B") Banner */}
          {youthTrial && youthTrial.candidates.length > 0 && (
            <section
              data-testid="youth-trial-panel"
              className="bg-[var(--bg-card)] border-2 border-[var(--accent-primary)]/65 rounded-xl p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--accent-bright)]">
                    <Sprout className="w-4 h-4" />
                    Pruebas del Equipo B · Elección gratuita (1 de 3)
                  </div>
                  <h3 className="font-display text-2xl font-bold text-[var(--text-primary)] mt-0.5">
                    Elige 1 promesa para subir gratis al primer equipo
                  </h3>
                </div>
                <span className="text-xs font-mono text-[var(--text-secondary)]">
                  T{youthTrial.season} · J{youthTrial.round}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {youthTrial.candidates.map((cand) => {
                  const tier = getTierFromOvr(cand.ovr);
                  return (
                    <div
                      key={cand.id}
                      className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-inner)] flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <PlayerAvatar
                          seed={cand.avatarSeed}
                          tier={tier}
                          primaryColor={myClub.primaryColor}
                          secondaryColor={myClub.secondaryColor}
                          size={44}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <CountryFlag code={cand.nationality} size={14} />
                            <span className="text-sm font-bold text-[var(--text-primary)] truncate">
                              {cand.name}
                            </span>
                          </div>
                          <div className="text-xs text-[var(--text-secondary)] font-mono mt-0.5">
                            <span title={getPositionFullName(cand.position)}>{cand.position}</span> ·{' '}
                            {cand.age} años · {getTierLabel(tier)}
                          </div>
                        </div>
                        <span
                          className={`font-mono text-sm font-bold px-2 py-0.5 rounded-md tabular-nums ${getOvrBadgeClass(
                            cand.ovr
                          )}`}
                        >
                          {cand.ovr}
                        </span>
                      </div>

                      <div className="grid grid-cols-5 gap-1 text-center font-mono text-[11px] bg-[var(--bg-card)] border border-[var(--border-inner)] rounded-lg py-1.5">
                        <div>
                          <div className="text-[9px] text-[var(--text-muted)]">ATQ</div>
                          <div className="font-bold text-[var(--text-primary)]">{cand.stats.atk}</div>
                        </div>
                        <div>
                          <div className="text-[9px] text-[var(--text-muted)]">DEF</div>
                          <div className="font-bold text-[var(--text-primary)]">{cand.stats.def}</div>
                        </div>
                        <div>
                          <div className="text-[9px] text-[var(--text-muted)]">PAS</div>
                          <div className="font-bold text-[var(--text-primary)]">{cand.stats.pas}</div>
                        </div>
                        <div>
                          <div className="text-[9px] text-[var(--text-muted)]">REG</div>
                          <div className="font-bold text-[var(--text-primary)]">{cand.stats.dri}</div>
                        </div>
                        <div>
                          <div className="text-[9px] text-[var(--text-muted)]">POR</div>
                          <div className="font-bold text-[var(--text-primary)]">{cand.stats.gk}</div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => onChooseYouthTrial(cand.id)}
                        className="w-full py-2 px-3 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Subir gratis al 1er equipo
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Active Chief Scout Lv4 Private Agenda Card */}
          {scoutPrivateOffer && (
            <section
              data-testid="scout-private-offer-panel"
              className="bg-[var(--bg-card)] border-2 border-[#CA8A04]/60 dark:border-[#F5C542]/55 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <PlayerAvatar
                  seed={scoutPrivateOffer.player.avatarSeed}
                  tier={getTierFromOvr(scoutPrivateOffer.player.ovr)}
                  primaryColor={myClub.primaryColor}
                  secondaryColor={myClub.secondaryColor}
                  size={52}
                />
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#B45309] dark:text-[#FDE047]">
                    <Sparkles className="w-3.5 h-3.5" />
                    Agenda Privada del Ojeador Jefe · Exclusivo esta jornada
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                    <CountryFlag code={scoutPrivateOffer.player.nationality} size={15} />
                    <span className="font-display text-2xl font-bold text-[var(--text-primary)] leading-none">
                      {scoutPrivateOffer.player.name}
                    </span>
                    <span
                      className={`font-mono text-xs font-bold px-2 py-0.5 rounded ${getOvrBadgeClass(
                        scoutPrivateOffer.player.ovr
                      )}`}
                    >
                      {scoutPrivateOffer.player.ovr} OVR
                    </span>
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] font-mono mt-1">
                    {scoutPrivateOffer.player.position} · {scoutPrivateOffer.player.age} años ·
                    Fichaje directo sin subasta (-5% dto. y -12% salario aplicados)
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right font-mono tabular-nums">
                  <div className="text-[11px] text-[var(--text-muted)]">Precio directo</div>
                  <div className="text-base font-bold text-[var(--accent-bright)]">
                    {formatExactMoney(scoutPrivateOffer.price)}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={
                    Boolean(busyAction) || hasNegativeBudget || myClub.budget < scoutPrivateOffer.price
                  }
                  onClick={onSignPrivateScout}
                  className={`px-4 py-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    !hasNegativeBudget && myClub.budget >= scoutPrivateOffer.price
                      ? 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-inner)] cursor-not-allowed'
                  }`}
                >
                  Fichar ahora
                </button>
              </div>
            </section>
          )}

          {/* 6 Permanent Staff Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {STAFF_CATALOG.map((def) => {
              const Icon = STAFF_ICONS[def.role];
              const level = getClubStaffLevel(myClub.staff, def.role, true);
              const nextCost = getStaffNextUpgradeCost(myClub.staff, def.role);
              const isMax = level >= def.maxLevel;
              const canAfford =
                !isMax && nextCost !== null && !hasNegativeBudget && myClub.budget >= nextCost;
              const descriptions =
                def.role === 'marketingDirector' && !extraRevEnabled && def.levelDescriptionsNoMerch
                  ? def.levelDescriptionsNoMerch
                  : def.levelDescriptions;
              const currentDesc =
                level > 0
                  ? descriptions[level - 1]
                  : 'Sin contratar todavía. Inversión única permanente sin coste por jornada.';
              const nextDesc = !isMax ? descriptions[level] : null;

              return (
                <article
                  key={def.role}
                  className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 sm:gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/35 text-[var(--accent-bright)] flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-display text-xl font-bold text-[var(--text-primary)] leading-tight truncate">
                            {def.name}
                          </h3>
                          <p className="text-[11px] text-[var(--text-secondary)] truncate">
                            {def.subtitle}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-inner)] text-[var(--text-primary)] shrink-0 tabular-nums">
                        Niv. {level}/{def.maxLevel}
                      </span>
                    </div>

                    {/* Level Pips */}
                    <div className="flex items-center gap-1.5">
                      {Array.from({ length: def.maxLevel }).map((_, i) => (
                        <div
                          key={i}
                          className={`h-1.5 flex-1 rounded-full transition-colors ${
                            i < level
                              ? 'bg-[#15803D] dark:bg-[#56D382]'
                              : 'bg-[var(--bg-elevated)] border border-[var(--border-inner)]'
                          }`}
                        />
                      ))}
                    </div>

                    <div className="p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-inner)] space-y-1.5 text-xs">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        {level > 0 ? `Efecto actual (Nivel ${level})` : 'Estado actual'}
                      </div>
                      <p className="text-[var(--text-primary)] leading-snug">{currentDesc}</p>
                    </div>

                    {nextDesc && (
                      <div className="text-xs text-[var(--text-secondary)] leading-snug">
                        <span className="font-semibold text-[var(--accent-bright)]">
                          Siguiente (Niv. {level + 1}):
                        </span>{' '}
                        {nextDesc}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-[var(--border-inner)] flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-[var(--text-muted)]">
                      Mantenimiento: €0/jor.
                    </span>
                    {isMax ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-bright)]">
                        <Check className="w-3.5 h-3.5" />
                        Nivel máximo
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford || Boolean(busyAction)}
                        onClick={() => onUpgradeStaff(def.role)}
                        data-testid={`upgrade-staff-${def.role}`}
                        className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] sm:min-h-0 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                          canAfford && !busyAction
                            ? 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-inner)] cursor-not-allowed'
                        }`}
                      >
                        <ArrowUpCircle className="w-3.5 h-3.5" />
                        {level === 0 ? 'Contratar' : `Subir N${level + 1}`} (
                        {formatExactMoney(nextCost!)})
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUBSECTION B: BANCA Y CRÉDITOS (4 ENTIDADES + 5 CANDADOS)           */}
      {/* =================================================================== */}
      {bankEnabled && activeSubTab === 'bank' && (
        <div className="space-y-6">
          {/* Solvency & Active Loan Banner */}
          <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-5 space-y-3.5 sm:space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                  Banca y Créditos del Club
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Los tipos fluctúan cada {BANK_CONSTRAINTS.interestFluctuationRounds} jornadas.
                  Máx. 1 crédito activo · Tope cuota ≤55% de ingresos recurrentes · Las deudas se
                  arrastran entre temporadas (retención máx. 65% del premio).
                </p>
              </div>
              <div className="text-left sm:text-right font-mono tabular-nums text-xs">
                <div className="text-[var(--text-muted)]">Ingresos recurrentes est./jor.</div>
                <div className="text-sm font-bold text-[var(--text-primary)]">
                  {formatExactMoney(estimatedRecurring)}
                </div>
                <div className="text-[11px] text-[var(--accent-bright)]">
                  Cuota máx. asumible (55%): {formatExactMoney(maxInstallmentAllowed)}/jor.
                </div>
              </div>
            </div>

            {isSprintLocked && (
              <div className="px-3.5 py-2.5 rounded-lg bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#D97706]/50 text-xs text-[#92400E] dark:text-[#F5C451] flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  <strong>Sprint final (≤4 jornadas):</strong> por equilibrio competitivo solo{' '}
                  <strong>Caja Vecinal</strong> permanece disponible hasta el cierre de temporada.
                </span>
              </div>
            )}

            {activeLoan && earlyRepay && (
              <div
                data-testid="active-loan-card"
                className="p-4 rounded-xl bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/50 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-[var(--accent-bright)]">
                      Crédito activo · {activeLoan.bankName}
                    </div>
                    <div className="text-sm text-[var(--text-primary)] mt-0.5 font-mono tabular-nums">
                      Cuota: <strong>-{formatExactMoney(activeLoan.installmentAmount)}/jor.</strong> ·{' '}
                      Quedan <strong>{activeLoan.remainingInstallments}</strong>/{activeLoan.totalInstallments}{' '}
                      jornadas · Interés {activeLoan.interestRatePct}%
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(busyAction) || myClub.budget < earlyRepay.payoffAmount}
                    onClick={onRepayLoanEarly}
                    data-testid="repay-loan-early-btn"
                    className={`w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[40px] sm:min-h-0 rounded-lg text-xs font-semibold transition-colors text-center whitespace-normal sm:whitespace-nowrap ${
                      !busyAction && myClub.budget >= earlyRepay.payoffAmount
                        ? 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-inner)] cursor-not-allowed'
                    }`}
                  >
                    Amortizar anticipadamente ({formatExactMoney(earlyRepay.payoffAmount)})
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums pt-2 border-t border-[var(--border-inner)]">
                  <div>
                    <div className="text-[var(--text-muted)] font-sans">Capital pendiente</div>
                    <div className="font-bold text-[var(--text-primary)]">
                      {formatExactMoney(activeLoan.remainingPrincipal)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--text-muted)] font-sans">Intereses pendientes</div>
                    <div className="font-bold text-[var(--text-primary)]">
                      {formatExactMoney(activeLoan.remainingInterest)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--text-muted)] font-sans">Coste cancelación</div>
                    <div className="font-bold text-[#B45309] dark:text-[#FDE047]">
                      {formatExactMoney(earlyRepay.payoffAmount)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--text-muted)] font-sans">Ahorro (75% int.)</div>
                    <div className="font-bold text-[var(--accent-bright)]">
                      +{formatExactMoney(earlyRepay.interestSaved)}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* 4 Bank Entities Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {BANK_CATALOG.map((bank) => {
              const chosenPrincipal = selectedAmounts[bank.id] ?? bank.amountPresets[0];
              const evalOffer = evaluateLoanOffer(
                league,
                myClub,
                myPlayers,
                bank.id,
                chosenPrincipal
              );
              const statusPillClass =
                evalOffer.rateStatus === 'favorable'
                  ? 'bg-[#DCFCE7] dark:bg-[#123022] text-[#15803D] dark:text-[#56D382] border border-[#15803D]/35'
                  : evalOffer.rateStatus === 'high'
                    ? 'bg-[#FEE2E2] dark:bg-[#7F1D1D]/35 text-[#B91C1C] dark:text-[#FCA5A5] border border-[#EF4444]/40'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-inner)]';

              return (
                <article
                  key={bank.id}
                  className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-display text-2xl font-bold text-[var(--text-primary)] leading-tight">
                          {bank.name}
                        </h4>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {bank.profile} · Plazo {bank.installments} jor. · Estadio Niv.{' '}
                          {bank.minStadiumLevel}+
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold shrink-0 ${statusPillClass}`}
                      >
                        {evalOffer.interestRatePct}% · {evalOffer.rateStatusLabel}
                      </span>
                    </div>

                    {/* Amount Selector Pills */}
                    <div>
                      <div className="text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
                        Importe a solicitar
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {bank.amountPresets.map((amt) => {
                          const active = chosenPrincipal === amt;
                          return (
                            <button
                              key={amt}
                              type="button"
                              onClick={() =>
                                setSelectedAmounts((prev) => ({ ...prev, [bank.id]: amt }))
                              }
                              className={`py-1.5 px-2 rounded-lg text-xs font-mono font-semibold border transition-colors cursor-pointer tabular-nums ${
                                active
                                  ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                                  : 'bg-[var(--bg-elevated)] border-[var(--border-inner)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {formatExactMoney(amt)}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-inner)] grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                      <div>
                        <div className="text-[10px] font-sans text-[var(--text-muted)]">Recibes</div>
                        <div className="font-bold text-[var(--accent-bright)]">
                          +{formatExactMoney(evalOffer.principal)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-sans text-[var(--text-muted)]">
                          Total a devolver
                        </div>
                        <div className="font-bold text-[var(--text-primary)]">
                          {formatExactMoney(evalOffer.totalRepayable)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-sans text-[var(--text-muted)]">Cuota/jor.</div>
                        <div className="font-bold text-[var(--danger-text)]">
                          -{formatExactMoney(evalOffer.installmentAmount)}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div>
                    {!evalOffer.eligible && evalOffer.reason && (
                      <div className="mb-2 text-[11px] text-[var(--danger-text)] flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>{evalOffer.reason}</span>
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={!evalOffer.eligible || Boolean(busyAction)}
                      onClick={() => onTakeLoan(bank.id, chosenPrincipal)}
                      data-testid={`take-loan-${bank.id}`}
                      className={`w-full py-2.5 px-4 min-h-[42px] sm:min-h-0 rounded-lg text-xs font-semibold transition-colors ${
                        evalOffer.eligible && !busyAction
                          ? 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-inner)] cursor-not-allowed'
                      }`}
                    >
                      {evalOffer.eligible
                        ? `Solicitar crédito (${formatExactMoney(chosenPrincipal)})`
                        : 'Crédito no disponible'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Discreet Demo Testing Tools (strictly visible ONLY in Demo League) */}
      {isDemo && (onDemoTriggerDilemma || onDemoTriggerYouthTrial || onDemoTriggerPrivateScout) && (
        <section className="bg-[var(--bg-card)] border border-dashed border-[var(--border-strong)] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <FlaskConical className="w-4 h-4 text-[#CA8A04] dark:text-[#FDE047] shrink-0" />
            <span>
              <strong className="text-[var(--text-primary)]">Herramientas de prueba (Liga Demo):</strong>{' '}
              genera eventos al instante sin esperar varias jornadas.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {dilemmasEnabled && onDemoTriggerDilemma && (
              <button
                type="button"
                onClick={onDemoTriggerDilemma}
                className="px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
              >
                + Dilema aleatorio (Buzón)
              </button>
            )}
            {staffEnabled && onDemoTriggerYouthTrial && (
              <button
                type="button"
                onClick={onDemoTriggerYouthTrial}
                className="px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
              >
                + Prueba Equipo B
              </button>
            )}
            {staffEnabled && onDemoTriggerPrivateScout && (
              <button
                type="button"
                onClick={onDemoTriggerPrivateScout}
                className="px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
              >
                + Agenda Privada
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
