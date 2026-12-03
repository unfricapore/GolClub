import React from 'react';
import { ArrowUpCircle, Check } from 'lucide-react';
import type { Club, LeagueState, TicketPriceLevel } from '../types/game';
import {
  calculateAttendanceAndGateReceipts,
  calculateMaxSponsorSlots,
  calculateProratedSalaryExpense,
  calculateProratedSponsorIncome,
  calculateStadiumCapacity,
  calculateStadiumUpgradeCost,
  formatExactMoney,
  SPONSOR_CATALOG,
  TICKET_PRICES,
} from '../engine/calculations';

interface StadiumTabProps {
  league: LeagueState;
  myClub: Club;
  onUpgradeStadium: () => void;
  onChangeTicketPrice: (level: TicketPriceLevel) => void;
  onSignSponsor: (sponsorId: string) => void;
}

export const StadiumTab: React.FC<StadiumTabProps> = ({
  league,
  myClub,
  onUpgradeStadium,
  onChangeTicketPrice,
  onSignSponsor,
}) => {
  const totalRounds = league.totalRounds || 18;
  const myPlayers = league.players.filter((p) => p.ownerClubId === myClub.id);

  const capacity = calculateStadiumCapacity(myClub.stadiumLevel);
  const nextCapacity =
    myClub.stadiumLevel < 10 ? calculateStadiumCapacity(myClub.stadiumLevel + 1) : capacity;
  const upgradeCost = calculateStadiumUpgradeCost(myClub.stadiumLevel);
  const canAffordUpgrade = myClub.stadiumLevel < 10 && myClub.budget >= upgradeCost;

  const gateEstimate = calculateAttendanceAndGateReceipts(
    myClub.stadiumLevel,
    myClub.ticketPrice,
    myClub.fanHappiness
  );
  const sponsorPerRound = calculateProratedSponsorIncome(myClub.sponsors, totalRounds);
  const salaryPerRound = calculateProratedSalaryExpense(myPlayers, totalRounds);
  const maxSponsorSlots = calculateMaxSponsorSlots(myClub.stadiumLevel);

  const standTiers = Math.min(4, Math.ceil(myClub.stadiumLevel / 2.5));

  return (
    <div className="space-y-6">
      {/* Top Row: Architectural Stadium Graphic & Capacity Upgrade + Fan Happiness / Ticket Pricing */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Stadium & Upgrade Card (7 cols) */}
        <section className="lg:col-span-7 bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-3xl font-bold text-[var(--text-primary)]">
                Estadio de {myClub.clubName}
              </h2>
              <p className="text-sm text-[var(--text-secondary)] mt-0.5">
                Nivel {myClub.stadiumLevel}/10 · Aforo máximo{' '}
                <strong className="font-mono text-[var(--text-primary)] tabular-nums">
                  {capacity.toLocaleString('es-ES')}
                </strong>{' '}
                espectadores
              </p>
            </div>
            <div className="text-right">
              <div className="text-xs text-[var(--text-muted)]">Taquilla estimada (local)</div>
              <div className="font-mono text-xl font-bold text-[var(--accent-bright)] tabular-nums">
                +{formatExactMoney(gateEstimate.gateReceipts)}
              </div>
              <div className="text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                ~{gateEstimate.attendance.toLocaleString('es-ES')} asistentes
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
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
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
        <section className="lg:col-span-5 bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-6 flex flex-col justify-between gap-5">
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
                {myClub.fanHappiness >= 75
                  ? 'Ambiente eléctrico: máximo impulso en casa y alta asistencia.'
                  : myClub.fanHappiness >= 45
                  ? 'Afición estable: sube con victorias y entradas asequibles.'
                  : 'Grada descontenta: reduce el precio de entradas para recuperar apoyo.'}
              </p>
            </div>

            {/* Ticket Price Selector */}
            <div className="mt-5">
              <div className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
                Precio de entradas por partido como local
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {(Object.keys(TICKET_PRICES) as TicketPriceLevel[]).map((lvl) => {
                  const item = TICKET_PRICES[lvl];
                  const active = myClub.ticketPrice === lvl;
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
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">{item.label}</span>
                        <span className="font-mono text-xs font-bold text-[var(--accent-bright)] tabular-nums">
                          €{item.euro}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] mt-1 leading-tight">{item.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Prorated Per-Round Cashflow Summary */}
          <div className="pt-4 border-t border-[var(--border-inner)] space-y-1.5 text-xs font-mono tabular-nums">
            <div className="flex justify-between text-[var(--text-secondary)]">
              <span>Patrocinadores / jornada ({totalRounds} jor.)</span>
              <span className="text-[var(--accent-bright)] font-bold">+{formatExactMoney(sponsorPerRound)}</span>
            </div>
            <div className="flex justify-between text-[var(--text-secondary)]">
              <span>Salarios plantilla / jornada</span>
              <span className="text-[var(--danger-text)] font-bold">-{formatExactMoney(salaryPerRound)}</span>
            </div>
            <div className="flex justify-between text-[var(--text-primary)] font-bold pt-1 border-t border-[var(--border-inner)]">
              <span>Balance base por jornada</span>
              <span>
                {sponsorPerRound - salaryPerRound >= 0 ? '+' : ''}
                {formatExactMoney(sponsorPerRound - salaryPerRound)}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Prorated Season Sponsors Section */}
      <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[var(--border-inner)]">
          <div>
            <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
              Patrocinadores de Temporada (Pago Prorrateado)
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Espacios activos: <strong className="font-mono text-[var(--text-primary)]">{myClub.sponsors.length}/{maxSponsorSlots}</strong> · El importe de temporada se divide entre las {totalRounds} jornadas y se abona en cada partido.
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
            const perRound = Math.round(sp.seasonPayout / totalRounds);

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
                    <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">{sp.name}</h3>
                    <span className="font-mono text-xs text-[var(--text-muted)] shrink-0">
                      Niv. {sp.minStadiumLevel}+
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">{sp.tagline}</p>

                  <div className="mt-3 font-mono tabular-nums">
                    <div className="text-lg font-bold text-[var(--accent-bright)]">
                      {formatExactMoney(sp.seasonPayout)}{' '}
                      <span className="text-xs font-normal text-[var(--text-secondary)]">/ temp.</span>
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
                    className={`w-full py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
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
    </div>
  );
};
