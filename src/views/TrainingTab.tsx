import React, { useMemo, useState } from 'react';
import { AlertTriangle, Clock, Info, Play, Trophy } from 'lucide-react';
import type { Club, LeagueState, MinigameType } from '../types/game';
import {
  calculateDailyTrainingRanking,
  getTrainingRoundKey,
  MINIGAME_META,
} from '../engine/calculations';
import { ClubCrest } from '../components/ClubCrest';

interface TrainingTabProps {
  league: LeagueState;
  myClub: Club;
  classicLiveLocked?: boolean;
  onLaunchMinigame: (type: MinigameType) => void;
}

const DISCIPLINES: MinigameType[] = ['regate', 'ataque', 'defensa', 'pases', 'porteria'];

export const TrainingTab: React.FC<TrainingTabProps> = ({
  league,
  myClub,
  classicLiveLocked = false,
  onLaunchMinigame,
}) => {
  const [selectedDiscipline, setSelectedDiscipline] = useState<MinigameType>('regate');

  const isActiveSeason = league.status === 'active';
  const isArcade = league.gameMode === 'arcade';
  const currentRound = Math.max(1, league.currentRound || 1);
  const totalRounds = league.totalRounds || 18;
  const roundCycleKey = getTrainingRoundKey(league.currentSeason, currentRound);

  const humanClubs = useMemo(
    () => league.clubs.filter((c) => !c.isBot && c.status === 'approved'),
    [league.clubs]
  );
  const humanClubIds = useMemo(() => humanClubs.map((c) => c.id), [humanClubs]);
  const clubMap = useMemo(() => new Map(humanClubs.map((c) => [c.id, c])), [humanClubs]);

  const ranking = useMemo(
    () =>
      calculateDailyTrainingRanking(
        humanClubIds,
        league.minigameScores,
        roundCycleKey,
        selectedDiscipline
      ),
    [humanClubIds, league.minigameScores, roundCycleKey, selectedDiscipline]
  );

  const selectedMeta = MINIGAME_META[selectedDiscipline];
  const rewardSlots =
    humanClubs.length === 1 ? 1 : Math.floor(humanClubs.length / 2);

  const formatDeltaText = (main: number) => {
    if (main > 0) return `+${main} base ${selectedMeta.mainPositions.join('/')} (según edad)`;
    return '0 cambios';
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header & Round Cycle Info (Synchronized 1:1 with Round Settlement) */}
      <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-3.5 sm:p-5 space-y-2.5 sm:space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
              {isActiveSeason
                ? `Entrenamiento · Jornada ${currentRound}/${totalRounds}`
                : 'Entrenamiento de Jornada'}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
              {isArcade
                ? '3 intentos por disciplina en cada jornada · Se aplica automáticamente con el Ready-Check / cierre de jornada'
                : `3 intentos por disciplina en cada jornada · Se aplica automáticamente al finalizar cada jornada (${league.matchesPerDay === 2 ? '2 partidos/día' : '1 partido/día'})`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isArcade ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/40 text-xs font-semibold text-[var(--accent-bright)]">
                ⚡ Se aplica con el Ready-Check
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]">
                <Clock className="w-3.5 h-3.5 text-[var(--accent-bright)]" />
                Aplicación automática tras cada jornada ({league.matchesPerDay}/día)
              </span>
            )}
          </div>
        </div>

        {/* Classic Live Match Lock Banner */}
        {classicLiveLocked && (
          <div
            data-testid="training-live-lock-banner"
            className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg bg-[#FEE2E2]/85 dark:bg-[#7F1D1D]/35 border border-[#EF4444]/60 text-xs font-semibold text-[#991B1B] dark:text-[#FECACA]"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Partido en curso · Cambios bloqueados hasta el final (entrenamientos pausados durante el partido).
            </span>
          </div>
        )}

        {/* Practice Mode Notice in Preseason (lobby) / Offseason */}
        {!isActiveSeason && (
          <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg bg-[#FEF3C7] dark:bg-[#B45309]/20 border border-[#F5C84B] dark:border-[#D97706]/50 text-xs text-[#92400E] dark:text-[#FDE68A]">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="font-medium leading-relaxed">
              Modo práctica · El ranking competitivo y las mejoras por jornada se activan al comenzar la temporada. Puedes probar los 5 minijuegos sin límite ni penalizaciones.
            </span>
          </div>
        )}
      </section>

      {/* 5 Arcade Minigames Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        {DISCIPLINES.map((type) => {
          const meta = MINIGAME_META[type];
          const myEntry = isActiveSeason
            ? league.minigameScores.find(
                (s) => s.clubId === myClub.id && s.date === roundCycleKey && s.type === type
              )
            : undefined;
          const attempts = myEntry?.attemptsUsed ?? 0;
          const best = myEntry?.bestScore ?? 0;
          const exhausted = isActiveSeason && attempts >= 3;
          const isSelected = selectedDiscipline === type;

          return (
            <div
              key={type}
              className={`bg-[var(--bg-card)] rounded-xl p-3.5 sm:p-4 border flex flex-col justify-between gap-3 sm:gap-4 transition-colors ${
                isSelected
                  ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/35'
                  : 'border-[var(--border-subtle)]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedDiscipline(type)}
                    className="font-display text-2xl font-bold text-[var(--text-primary)] hover:text-[var(--accent-bright)] text-left cursor-pointer"
                  >
                    {meta.name}
                  </button>
                  <span className="font-mono text-xs font-bold text-[var(--text-muted)]">
                    {meta.mainPositions.join('/')}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">{meta.shortDesc}</p>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-mono tabular-nums pt-2 border-t border-[var(--border-inner)]">
                  {isActiveSeason ? (
                    <>
                      <span className="text-[var(--text-secondary)]">
                        Intentos <strong className="text-[var(--text-primary)]">{attempts}/3</strong>
                      </span>
                      <span className="text-[var(--text-secondary)]">
                        Mejor <strong className="text-[var(--accent-bright)]">{best}</strong>
                      </span>
                    </>
                  ) : (
                    <span className="text-[var(--text-muted)]">Práctica libre</span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={exhausted || classicLiveLocked}
                    onClick={() => {
                      if (classicLiveLocked) return;
                      setSelectedDiscipline(type);
                      onLaunchMinigame(type);
                    }}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 sm:py-2 px-3 min-h-[40px] sm:min-h-0 rounded-lg text-xs font-semibold transition-colors ${
                      exhausted || classicLiveLocked
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-inner)] cursor-not-allowed'
                        : 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" />
                    {classicLiveLocked
                      ? 'En partido'
                      : !isActiveSeason
                        ? 'Practicar'
                        : exhausted
                          ? 'Completado'
                          : 'Jugar'}
                  </button>
                  {isActiveSeason && (
                    <button
                      type="button"
                      onClick={() => setSelectedDiscipline(type)}
                      className="px-3 sm:px-2.5 py-2.5 sm:py-2 min-h-[40px] sm:min-h-0 rounded-lg text-xs font-semibold bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-inner)] text-[var(--text-primary)] cursor-pointer"
                      aria-label={`Ver ranking de ${meta.name}`}
                    >
                      <Trophy className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Round Human-Only Leaderboard for Selected Discipline */}
      <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl overflow-hidden">
        <div className="px-3.5 sm:px-5 py-3.5 sm:py-4 border-b border-[var(--border-inner)] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
              {isActiveSeason
                ? `Ranking de la Jornada ${currentRound}: ${selectedMeta.name} (${selectedMeta.statLabel})`
                : `Ranking Competitivo: ${selectedMeta.name} (${selectedMeta.statLabel})`}
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              La mitad superior del ranking (Top {rewardSlots} de {humanClubs.length}, jugando al menos 1 intento) gana +1 base en {selectedMeta.mainPositions.join('/')} · Sin restas · Ponderado por edad (jóvenes &lt;23 pueden ganar +2)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[var(--bg-pill)] border border-[var(--border-inner)] rounded-lg max-w-full">
            {DISCIPLINES.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedDiscipline(d)}
                className={`px-3 py-1 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                  selectedDiscipline === d
                    ? 'bg-[var(--bg-card)] dark:bg-[#1E3529] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {MINIGAME_META[d].name}
              </button>
            ))}
          </div>
        </div>

        {!isActiveSeason ? (
          <div className="px-5 py-10 text-center text-xs sm:text-sm text-[var(--text-secondary)]">
            El ranking competitivo se abrirá automáticamente al comenzar la <strong className="text-[var(--text-primary)]">Jornada 1</strong>.
          </div>
        ) : (
          <div className="overflow-x-auto app-scrollbar">
            <table className="w-full table-fixed sm:table-auto text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[var(--border-inner)] bg-[var(--bg-elevated)] text-[11px] font-semibold text-[var(--text-muted)]">
                  <th className="py-2.5 pl-3 pr-1 sm:px-4 w-9 sm:w-12">Pos</th>
                  <th className="py-2.5 px-1.5 sm:px-2">Mánager / Club</th>
                  <th className="py-2.5 px-2 text-right hidden sm:table-cell">Intentos</th>
                  <th className="py-2.5 px-1.5 sm:px-2 w-16 sm:w-auto text-right">Marca</th>
                  <th className="py-2.5 pl-1.5 pr-3 sm:px-4 w-24 sm:w-auto text-right">Cambio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-inner)]">
                {ranking.map((entry) => {
                  const club = clubMap.get(entry.clubId);
                  if (!club) return null;
                  const isMine = club.id === myClub.id;
                  return (
                    <tr
                      key={entry.clubId}
                      className={
                        isMine
                          ? 'bg-[var(--bg-highlight)] font-semibold'
                          : 'hover:bg-[var(--bg-hover)]/50 transition-colors'
                      }
                    >
                      <td className="py-2.5 sm:py-3 pl-3 pr-1 sm:px-4 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                        {entry.rank}º
                      </td>
                      <td className="py-2.5 sm:py-3 px-1.5 sm:px-2 min-w-0">
                        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                          <ClubCrest
                            primaryColor={club.primaryColor}
                            secondaryColor={club.secondaryColor}
                            shortName={club.shortName}
                            crest={club.crest}
                            crestShape={club.crestShape}
                            crestPattern={club.crestPattern}
                            size={24}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[var(--text-primary)] truncate">{club.managerName}</div>
                            <div className="text-[10px] sm:text-[11px] font-normal text-[var(--text-muted)] truncate">
                              {club.clubName}
                              <span className="sm:hidden font-mono ml-1">· {entry.attemptsUsed}/3</span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 sm:py-3 px-2 text-right font-mono text-xs tabular-nums text-[var(--text-secondary)] hidden sm:table-cell">
                        {entry.attemptsUsed}/3
                      </td>
                      <td className="py-2.5 sm:py-3 px-1.5 sm:px-2 text-right font-mono font-bold tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                        {entry.score} pts
                      </td>
                      <td
                        className={`py-2.5 sm:py-3 pl-1.5 pr-3 sm:px-4 text-right font-mono text-[11px] sm:text-xs font-bold tabular-nums ${
                          entry.mainDelta > 0
                            ? 'text-[var(--accent-bright)]'
                            : entry.mainDelta < 0
                            ? 'text-[var(--danger-text)]'
                            : 'text-[var(--text-muted)]'
                        }`}
                      >
                        <span className="hidden sm:inline">{formatDeltaText(entry.mainDelta)}</span>
                        <span className="sm:hidden">
                          {entry.mainDelta > 0 ? `+${entry.mainDelta} ${selectedMeta.mainPositions.join('/')}` : '0'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
