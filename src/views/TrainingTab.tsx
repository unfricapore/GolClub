import React, { useMemo, useState } from 'react';
import { CalendarCheck, Play, Trophy } from 'lucide-react';
import type { Club, LeagueState, MinigameType } from '../types/game';
import {
  calculateDailyTrainingRanking,
  MINIGAME_META,
} from '../engine/calculations';
import { ClubCrest } from '../components/ClubCrest';

interface TrainingTabProps {
  league: LeagueState;
  myClub: Club;
  onLaunchMinigame: (type: MinigameType) => void;
  onResolveDailyCutoff: () => void;
}

const DISCIPLINES: MinigameType[] = ['regate', 'ataque', 'defensa', 'pases', 'porteria'];

export const TrainingTab: React.FC<TrainingTabProps> = ({
  league,
  myClub,
  onLaunchMinigame,
  onResolveDailyCutoff,
}) => {
  const [selectedDiscipline, setSelectedDiscipline] = useState<MinigameType>('regate');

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
        league.activeDate,
        selectedDiscipline
      ),
    [humanClubIds, league.activeDate, league.minigameScores, selectedDiscipline]
  );

  const selectedMeta = MINIGAME_META[selectedDiscipline];

  const formatDeltaText = (main: number, other: number) => {
    if (main === 3) return `+3 ${selectedMeta.mainPositions.join('/')} · +1 resto`;
    if (main > 0) return `+${main} ${selectedMeta.mainPositions.join('/')}`;
    if (main < 0) return `${main} ${selectedMeta.mainPositions.join('/')}`;
    return '0 cambios';
  };

  return (
    <div className="space-y-6">
      {/* Header & Daily Cutoff Info */}
      <section className="bg-white border border-[#DCE3DC] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-bold text-[#14201A]">
            Centro de Entrenamiento · {league.activeDate}
          </h2>
          <p className="text-sm text-[#54665D] mt-0.5">
            3 intentos diarios por minijuego · Solo compiten mánagers humanos (Bots IA excluidos). Empates a 0 penalizan a todos con -1.
          </p>
        </div>
        <button
          type="button"
          onClick={onResolveDailyCutoff}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#14201A] hover:bg-[#15803D] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <CalendarCheck className="w-4 h-4" />
          Cerrar Día y Aplicar Stats
        </button>
      </section>

      {/* 5 Arcade Minigames Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {DISCIPLINES.map((type) => {
          const meta = MINIGAME_META[type];
          const myEntry = league.minigameScores.find(
            (s) => s.clubId === myClub.id && s.date === league.activeDate && s.type === type
          );
          const attempts = myEntry?.attemptsUsed ?? 0;
          const best = myEntry?.bestScore ?? 0;
          const exhausted = attempts >= 3;
          const isSelected = selectedDiscipline === type;

          return (
            <div
              key={type}
              className={`bg-white rounded-xl p-4 border flex flex-col justify-between gap-4 transition-colors ${
                isSelected ? 'border-[#15803D] ring-1 ring-[#15803D]/25' : 'border-[#DCE3DC]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedDiscipline(type)}
                    className="font-display text-2xl font-bold text-[#14201A] hover:text-[#15803D] text-left cursor-pointer"
                  >
                    {meta.name}
                  </button>
                  <span className="font-mono text-xs font-bold text-[#54665D]">
                    {meta.mainPositions.join('/')}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[#54665D] leading-relaxed">{meta.shortDesc}</p>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-mono tabular-nums pt-2 border-t border-[#EEF2ED]">
                  <span className="text-[#54665D]">
                    Intentos <strong className="text-[#14201A]">{attempts}/3</strong>
                  </span>
                  <span className="text-[#54665D]">
                    Mejor <strong className="text-[#15803D]">{best}</strong>
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={exhausted}
                    onClick={() => {
                      setSelectedDiscipline(type);
                      onLaunchMinigame(type);
                    }}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                      exhausted
                        ? 'bg-[#E5EAE4] text-[#7D8C84] cursor-not-allowed'
                        : 'bg-[#15803D] hover:bg-[#166534] text-white cursor-pointer'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" />
                    {exhausted ? 'Completado' : 'Jugar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDiscipline(type)}
                    className="px-2.5 py-2 rounded-lg text-xs font-semibold bg-[#F3F5F2] text-[#14201A] hover:bg-[#E5EAE4] cursor-pointer"
                    aria-label={`Ver ranking de ${meta.name}`}
                  >
                    <Trophy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Daily Human-Only Leaderboard for Selected Discipline */}
      <section className="bg-white border border-[#DCE3DC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E6EBE5] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-2xl font-bold text-[#14201A]">
              Ranking Diario: {selectedMeta.name} ({selectedMeta.statLabel})
            </h3>
            <p className="text-xs text-[#54665D]">
              1º: +3/+1 · 2º: +2 · 3º: +1 · 4º+: 0 · Último / empates a 0: -1 para todos los empatados
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F4F0] rounded-lg max-w-full">
            {DISCIPLINES.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedDiscipline(d)}
                className={`px-3 py-1 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                  selectedDiscipline === d
                    ? 'bg-white text-[#14201A] shadow-xs'
                    : 'text-[#54665D] hover:text-[#14201A]'
                }`}
              >
                {MINIGAME_META[d].name}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E6EBE5] bg-[#F8FAF7] text-[11px] font-semibold text-[#64756C]">
                <th className="py-2.5 px-4 w-12">Pos</th>
                <th className="py-2.5 px-2">Mánager / Club</th>
                <th className="py-2.5 px-2 text-right">Intentos</th>
                <th className="py-2.5 px-2 text-right">Mejor Marca</th>
                <th className="py-2.5 px-4 text-right">Cambio al Cierre</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2ED]">
              {ranking.map((entry) => {
                const club = clubMap.get(entry.clubId);
                if (!club) return null;
                const isMine = club.id === myClub.id;
                return (
                  <tr
                    key={entry.clubId}
                    className={isMine ? 'bg-[#EEF7F0] font-semibold' : 'hover:bg-[#FAFBF9]'}
                  >
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-[#54665D]">
                      {entry.rank}º
                    </td>
                    <td className="py-3 px-2">
                      <div className="flex items-center gap-2.5">
                        <ClubCrest
                          primaryColor={club.primaryColor}
                          secondaryColor={club.secondaryColor}
                          shortName={club.shortName}
                          size={24}
                        />
                        <div>
                          <div className="text-[#14201A]">{club.managerName}</div>
                          <div className="text-[11px] font-normal text-[#64756C]">
                            {club.clubName}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-2 text-right font-mono text-xs tabular-nums text-[#54665D]">
                      {entry.attemptsUsed}/3
                    </td>
                    <td className="py-3 px-2 text-right font-mono font-bold tabular-nums text-[#14201A]">
                      {entry.score} pts
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono text-xs font-bold tabular-nums ${
                        entry.mainDelta > 0
                          ? 'text-[#15803D]'
                          : entry.mainDelta < 0
                          ? 'text-[#B91C1C]'
                          : 'text-[#64756C]'
                      }`}
                    >
                      {formatDeltaText(entry.mainDelta, entry.otherDelta)}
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
