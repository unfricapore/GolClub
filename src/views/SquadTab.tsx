import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Sparkles } from 'lucide-react';
import type { Club, FormationId, LeagueState, Mentality, Player, Position } from '../types/game';
import {
  calculateProratedSalaryExpense,
  FORMATIONS,
  formatMoney,
  getTierLabel,
} from '../engine/calculations';
import { buildAutoLineup } from '../engine/generators';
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
  onUpdateTactics: (
    formation: FormationId,
    mentality: Mentality,
    starterIds: string[],
    benchIds: string[]
  ) => void;
  onToggleForSale: (playerId: string) => void;
}

const MENTALITIES: { id: Mentality; label: string; desc: string }[] = [
  { id: 'defensive', label: 'Defensiva', desc: '+9% Defensa · -9% Ataque' },
  { id: 'balanced', label: 'Equilibrada', desc: 'Balance estándar' },
  { id: 'offensive', label: 'Ofensiva', desc: '+9% Ataque · -8% Defensa' },
];

export const SquadTab: React.FC<SquadTabProps> = ({
  league,
  myClub,
  onUpdateTactics,
  onToggleForSale,
}) => {
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [posFilter, setPosFilter] = useState<'ALL' | Position>('ALL');

  const myPlayers = useMemo(
    () => league.players.filter((p) => p.ownerClubId === myClub.id),
    [league.players, myClub.id]
  );
  const playerMap = useMemo(() => new Map(myPlayers.map((p) => [p.id, p])), [myPlayers]);

  const starters = myClub.tactics.starterIds
    .map((id) => playerMap.get(id))
    .filter((p): p is Player => Boolean(p));
  const bench = myPlayers.filter((p) => !myClub.tactics.starterIds.includes(p.id));

  const teamOvr = useMemo(() => {
    if (starters.length === 0) return 0;
    return Math.round(starters.reduce((acc, p) => acc + p.ovr, 0) / starters.length);
  }, [starters]);

  const totalSeasonSalary = myPlayers.reduce((acc, p) => acc + p.seasonSalary, 0);
  const salaryPerRound = calculateProratedSalaryExpense(myPlayers, league.totalRounds || 18);

  const slots = FORMATIONS[myClub.tactics.formation].slots;

  const handleFormationChange = (formation: FormationId) => {
    const auto = buildAutoLineup(myPlayers, formation);
    onUpdateTactics(formation, myClub.tactics.mentality, auto.starterIds, auto.benchIds);
    setSelectedPlayerId(null);
  };

  const handleAutoPick = () => {
    const auto = buildAutoLineup(myPlayers, myClub.tactics.formation);
    onUpdateTactics(myClub.tactics.formation, myClub.tactics.mentality, auto.starterIds, auto.benchIds);
    setSelectedPlayerId(null);
  };

  const handleSelectForSwap = (playerId: string) => {
    if (!selectedPlayerId) {
      setSelectedPlayerId(playerId);
      return;
    }
    if (selectedPlayerId === playerId) {
      setSelectedPlayerId(null);
      return;
    }

    const sIds = [...myClub.tactics.starterIds];
    const bIds = bench.map((p) => p.id);

    const idxAStart = sIds.indexOf(selectedPlayerId);
    const idxBStart = sIds.indexOf(playerId);
    const idxABench = bIds.indexOf(selectedPlayerId);
    const idxBBench = bIds.indexOf(playerId);

    if (idxAStart >= 0 && idxBStart >= 0) {
      [sIds[idxAStart], sIds[idxBStart]] = [sIds[idxBStart], sIds[idxAStart]];
    } else if (idxAStart >= 0 && idxBBench >= 0) {
      sIds[idxAStart] = playerId;
      bIds[idxBBench] = selectedPlayerId;
    } else if (idxABench >= 0 && idxBStart >= 0) {
      sIds[idxBStart] = selectedPlayerId;
      bIds[idxABench] = playerId;
    }

    onUpdateTactics(myClub.tactics.formation, myClub.tactics.mentality, sIds, bIds);
    setSelectedPlayerId(null);
  };

  const filteredRoster = useMemo(() => {
    const list = posFilter === 'ALL' ? myPlayers : myPlayers.filter((p) => p.position === posFilter);
    return [...list].sort((a, b) => b.ovr - a.ovr);
  }, [myPlayers, posFilter]);

  return (
    <div className="space-y-6">
      {/* Top Row: Interactive Tactical Pitch + Bench & Mentality Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Tactical Pitch (7 cols) */}
        <section className="lg:col-span-7 bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                Pizarra Táctica · Once Titular
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Media del once: <strong className="font-mono text-[var(--text-primary)]">{teamOvr} OVR</strong> · Haz clic en dos futbolistas para intercambiar posiciones
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="formation-select" className="sr-only">
                Formación táctica
              </label>
              <select
                id="formation-select"
                value={myClub.tactics.formation}
                onChange={(e) => handleFormationChange(e.target.value as FormationId)}
                className="px-3 py-1.5 text-sm font-semibold bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg text-[var(--text-primary)] cursor-pointer"
              >
                {(Object.keys(FORMATIONS) as FormationId[]).map((f) => (
                  <option key={f} value={f}>
                    {FORMATIONS[f].label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAutoPick}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#14201A] hover:bg-[#15803D] dark:bg-[#3E8E52] dark:hover:bg-[#4DA864] text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Auto-11
              </button>
            </div>
          </div>

          {/* Interactive 2D Mowed-Grass Pitch */}
          <div className="relative w-full aspect-[4/3] sm:aspect-[16/11] pitch-stripes rounded-lg border-2 border-[#14532D] overflow-hidden select-none">
            {/* Pitch Chalk Lines */}
            <div className="absolute inset-3 border border-white/50 rounded-sm pointer-events-none" />
            <div className="absolute left-3 right-3 top-1/2 border-t border-white/50 pointer-events-none" />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full border border-white/50 pointer-events-none" />
            <div className="absolute left-1/2 top-3 -translate-x-1/2 w-40 h-14 border-b border-x border-white/50 pointer-events-none" />
            <div className="absolute left-1/2 bottom-3 -translate-x-1/2 w-40 h-14 border-t border-x border-white/50 pointer-events-none" />

            {slots.map((slot, idx) => {
              const player = starters[idx];
              if (!player) return null;
              const isSelected = selectedPlayerId === player.id;
              const outOfPos = player.position !== slot.position;
              return (
                <button
                  key={`${slot.position}_${idx}`}
                  type="button"
                  onClick={() => handleSelectForSwap(player.id)}
                  style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group cursor-pointer transition-transform ${
                    isSelected ? 'scale-110 z-20' : 'hover:scale-105 z-10'
                  }`}
                >
                  <div
                    className={`relative rounded-md p-0.5 ${
                      isSelected
                        ? 'ring-3 ring-[#FDE047] bg-[#FDE047]'
                        : 'bg-[#0B1410]/70'
                    }`}
                  >
                    <PlayerAvatar
                      seed={player.avatarSeed}
                      tier={player.tier}
                      primaryColor={myClub.primaryColor}
                      secondaryColor={myClub.secondaryColor}
                      size={36}
                    />
                    <span className="absolute -top-1.5 -right-1.5 px-1 bg-[#0B1410] text-white font-mono text-[10px] font-bold rounded tabular-nums">
                      {player.ovr}
                    </span>
                  </div>
                  <div className="mt-0.5 px-1.5 py-0.5 bg-[#0B1410]/85 rounded text-[10px] font-semibold text-white whitespace-nowrap max-w-[92px] truncate">
                    {player.name.split(' ')[1] || player.name}
                  </div>
                  <div className="text-[9px] font-mono text-[#D1FAE5] bg-[#0B1410]/70 px-1 rounded">
                    {slot.position}
                    {outOfPos ? '!' : ''} · {player.stamina}%
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Mentality + Bench + Wage Bill (5 cols) */}
        <section className="lg:col-span-5 space-y-5">
          {/* Mentality Selector */}
          <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-5">
            <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
              Mentalidad del Equipo
            </h3>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {MENTALITIES.map((m) => {
                const active = myClub.tactics.mentality === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      onUpdateTactics(
                        myClub.tactics.formation,
                        m.id,
                        myClub.tactics.starterIds,
                        bench.map((p) => p.id)
                      )
                    }
                    className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-inner)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)]/60 hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <div className="text-xs font-bold text-[var(--text-primary)]">{m.label}</div>
                    <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-tight">{m.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Substitutes Bench */}
          <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                Banquillo ({bench.length})
              </h3>
              {selectedPlayerId && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-bright)]">
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  Elige con quién cambiar
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Los suplentes recuperan +18% energía en cada partido para rotar.
            </p>

            <div className="mt-3 space-y-2 max-h-[250px] overflow-y-auto app-scrollbar pr-1">
              {bench.map((p) => {
                const isSelected = selectedPlayerId === p.id;
                const tier = getTierFromOvr(p.ovr);
                const tierTheme = TIER_STYLES[tier];
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectForSwap(p.id)}
                    className={`w-full p-2.5 rounded-lg border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#FEF9C3] dark:bg-[#EAB308]/25 border-[#CA8A04] dark:border-[#F5C542] ring-2 ring-[#CA8A04]/40'
                        : `${tierTheme.cardBg} hover:border-[var(--accent-primary)]`
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlayerAvatar
                        seed={p.avatarSeed}
                        tier={tier}
                        primaryColor={myClub.primaryColor}
                        secondaryColor={myClub.secondaryColor}
                        size={36}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--text-primary)] truncate">{p.name}</div>
                        <div className="text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                          {p.position} ·{' '}
                          <span className={`font-semibold ${tierTheme.badgeText}`}>
                            {getTierLabel(tier)}
                          </span>{' '}
                          · Energía {p.stamina}%
                        </div>
                      </div>
                    </div>
                    <div
                      className={`font-mono text-sm font-bold tabular-nums shrink-0 px-2 py-0.5 rounded-md ${getOvrBadgeClass(
                        p.ovr
                      )}`}
                    >
                      {p.ovr}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Wage Bill Summary */}
          <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-4 flex items-center justify-between text-xs font-mono tabular-nums">
            <div>
              <div className="text-[var(--text-secondary)] font-sans">Masa salarial temporada</div>
              <div className="text-base font-bold text-[var(--text-primary)]">{formatMoney(totalSeasonSalary)}</div>
            </div>
            <div className="text-right">
              <div className="text-[var(--text-secondary)] font-sans">Descuento por jornada</div>
              <div className="text-base font-bold text-[var(--danger-text)]">-{formatMoney(salaryPerRound)}</div>
            </div>
          </div>
        </section>
      </div>

      {/* Full Squad Roster Table with 5 Base Stats + Tier + Salary + Sell Toggle */}
      <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-inner)] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
              Plantilla Completa ({myPlayers.length} jugadores)
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Rangos: Bronce (0-59) · Plata (60-75) · Oro (76-90) · Diamante (91-99)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-[var(--bg-pill)] border border-[var(--border-inner)] rounded-lg max-w-full">
            {(['ALL', 'POR', 'DEF', 'MED', 'DEL'] as const).map((pos) => (
              <button
                key={pos}
                type="button"
                onClick={() => setPosFilter(pos)}
                className={`px-2.5 sm:px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  posFilter === pos
                    ? 'bg-[var(--bg-card)] dark:bg-[#1E3529] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {pos === 'ALL' ? 'Todos' : pos}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto app-scrollbar">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--border-inner)] bg-[var(--bg-elevated)] text-[11px] font-semibold text-[var(--text-muted)]">
                <th className="py-2.5 px-4">Jugador</th>
                <th className="py-2.5 px-2">Pos / Rango</th>
                <th className="py-2.5 px-2 text-right">OVR</th>
                <th className="py-2.5 px-2 text-right">ATK</th>
                <th className="py-2.5 px-2 text-right">DEF</th>
                <th className="py-2.5 px-2 text-right">POR</th>
                <th className="py-2.5 px-2 text-right">PAS</th>
                <th className="py-2.5 px-2 text-right">REG</th>
                <th className="py-2.5 px-2 text-right">Valor / Salario</th>
                <th className="py-2.5 px-4 text-right">Mercado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-inner)]">
              {filteredRoster.map((p) => {
                const isStarter = myClub.tactics.starterIds.includes(p.id);
                const tier = getTierFromOvr(p.ovr);
                const tierTheme = TIER_STYLES[tier];
                return (
                  <tr key={p.id} className={`${tierTheme.rowBg} transition-colors`}>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-3">
                        <PlayerAvatar
                          seed={p.avatarSeed}
                          tier={tier}
                          primaryColor={myClub.primaryColor}
                          secondaryColor={myClub.secondaryColor}
                          size={38}
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--text-primary)] whitespace-nowrap">
                            {p.name}
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)]">
                            {isStarter ? 'Titular' : 'Suplente'} · Energía {p.stamina}%
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap">
                      <span className="font-mono text-xs font-bold text-[var(--text-primary)]">{p.position}</span>
                      <span className="mx-1.5 text-[var(--text-muted)]">·</span>
                      <span className={`text-xs font-semibold ${tierTheme.badgeText}`}>
                        {getTierLabel(tier)}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-sm tabular-nums">
                      <span className={`inline-block px-2 py-0.5 rounded ${getOvrBadgeClass(p.ovr)}`}>
                        {p.ovr}
                      </span>
                    </td>
                    {(
                      [p.stats.atk, p.stats.def, p.stats.gk, p.stats.pas, p.stats.dri] as const
                    ).map((val, idx) => (
                      <td key={idx} className="py-2.5 px-1.5 text-right font-mono text-xs tabular-nums">
                        <span
                          className={`inline-block min-w-[28px] text-center px-1.5 py-0.5 rounded ${getStatBadgeClass(
                            val
                          )}`}
                        >
                          {val}
                        </span>
                      </td>
                    ))}
                    <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-[var(--text-primary)]">{formatMoney(p.marketValue)}</div>
                      <div className="text-[var(--text-muted)]">{formatMoney(p.seasonSalary)}/t</div>
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onToggleForSale(p.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          p.isForSale
                            ? 'tier-ovr-bronze hover:opacity-90'
                            : 'bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                        }`}
                      >
                        {p.isForSale ? 'En Venta' : 'Poner en Venta'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
