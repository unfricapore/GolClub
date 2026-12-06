import React, { useState } from 'react';
import { Check, Clock, Copy, Play, Plus, RotateCcw, Trash2, UserPlus, X, Zap } from 'lucide-react';
import type { LeagueGameMode, LeagueState, UserProfile } from '../types/game';
import { DEFAULT_INITIAL_BUDGET, formatExactMoney, INITIAL_BUDGET_PRESETS } from '../engine/calculations';
import { ClubCrest } from '../components/ClubCrest';
import { BrandLogo } from '../components/BrandLogo';

interface LeagueModalProps {
  user: UserProfile;
  leagues: LeagueState[];
  activeLeague: LeagueState | null;
  initialMode?: 'manage' | 'create' | 'join';
  onSelectLeague: (leagueId: string) => void;
  onCreateLeague: (params: {
    leagueName: string;
    gameMode: LeagueGameMode;
    maxTeams: number;
    matchesPerDay: 1 | 2;
    matchHours: string[];
    marketSize: number;
    initialBudget: number;
    clubName: string;
    primaryColor: string;
    secondaryColor: string;
  }) => void;
  onChangeGameMode?: (mode: LeagueGameMode) => void;
  onJoinByCode: (code: string, clubName: string, primaryColor: string, secondaryColor: string) => Promise<string>;
  onApproveMember: (clubId: string) => void;
  onRemoveMember: (clubId: string) => void;
  onStartSeason: () => void;
  onSimulateJoinRequestDemo?: () => void;
  onResetDemoLeague?: () => void;
  onClose: () => void;
}

const KIT_PALETTES = [
  { p: '#15803D', s: '#FDE047', label: 'Verde/Oro' },
  { p: '#B91C1C', s: '#FFFFFF', label: 'Rojo/Blanco' },
  { p: '#1D4ED8', s: '#FEF08A', label: 'Azul/Amarillo' },
  { p: '#0F172A', s: '#38BDF8', label: 'Noche/Celeste' },
  { p: '#EA580C', s: '#1E293B', label: 'Naranja/Grafito' },
  { p: '#0F766E', s: '#CCFBF1', label: 'Turquesa/Hielo' },
];

export const LeagueModal: React.FC<LeagueModalProps> = ({
  user,
  leagues,
  activeLeague,
  initialMode,
  onSelectLeague,
  onCreateLeague,
  onChangeGameMode,
  onJoinByCode,
  onApproveMember,
  onRemoveMember,
  onStartSeason,
  onSimulateJoinRequestDemo,
  onResetDemoLeague,
  onClose,
}) => {
  const [mode, setMode] = useState<'manage' | 'create' | 'join'>(
    initialMode && (initialMode !== 'manage' || activeLeague)
      ? initialMode
      : activeLeague
      ? 'manage'
      : 'create'
  );
  const [copied, setCopied] = useState(false);

  // Create form state
  const [leagueName, setLeagueName] = useState('');
  const [gameMode, setGameMode] = useState<LeagueGameMode>('classic');
  const [maxTeams, setMaxTeams] = useState(12);
  const [matchesPerDay, setMatchesPerDay] = useState<1 | 2>(1);
  const [matchHour1, setMatchHour1] = useState('20:00');
  const [matchHour2, setMatchHour2] = useState('13:00');
  const [marketSize, setMarketSize] = useState(20);
  const [initialBudget, setInitialBudget] = useState<number>(DEFAULT_INITIAL_BUDGET);
  const [clubName, setClubName] = useState('');
  const [kitIdx, setKitIdx] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);

  // Join form state
  const [inviteCode, setInviteCode] = useState('');
  const [joinClubName, setJoinClubName] = useState('');
  const [joinFeedback, setJoinFeedback] = useState<string | null>(null);

  const isAdmin = activeLeague ? user.isDemo || activeLeague.adminId === user.uid : false;
  const pendingClubs = activeLeague
    ? activeLeague.clubs.filter((c) => c.status === 'pending')
    : [];
  const approvedClubs = activeLeague
    ? activeLeague.clubs.filter((c) => c.status === 'approved')
    : [];

  const handleCopyCode = () => {
    if (!activeLeague) return;
    void navigator.clipboard?.writeText(activeLeague.inviteCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (leagueName.trim().length < 3 || clubName.trim().length < 2) {
      setFormError('Indica un nombre de liga (mín. 3 letras) y el nombre de tu club.');
      return;
    }
    const kit = KIT_PALETTES[kitIdx];
    const matchHours =
      matchesPerDay === 2
        ? [matchHour2 || '13:00', matchHour1 || '20:00'].sort()
        : [matchHour1 || '20:00'];
    onCreateLeague({
      leagueName: leagueName.trim(),
      gameMode,
      maxTeams,
      matchesPerDay: gameMode === 'arcade' ? 1 : matchesPerDay,
      matchHours: gameMode === 'arcade' ? ['20:00'] : matchHours,
      marketSize,
      initialBudget,
      clubName: clubName.trim(),
      primaryColor: kit.p,
      secondaryColor: kit.s,
    });
    setMode('manage');
    setFormError(null);
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim() || joinClubName.trim().length < 2) {
      setJoinFeedback('Introduce el código de invitación y el nombre de tu club.');
      return;
    }
    const kit = KIT_PALETTES[kitIdx];
    const msg = await onJoinByCode(inviteCode.trim().toUpperCase(), joinClubName.trim(), kit.p, kit.s);
    setJoinFeedback(msg);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 dark:bg-black/80 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Gestión de Ligas Privadas"
    >
      <div className="w-full max-w-2xl max-h-[90vh] bg-[var(--bg-card)] border border-[var(--border-strong)] rounded-xl overflow-hidden shadow-2xl flex flex-col">
        <div className="shrink-0 px-5 py-4 border-b border-[var(--border-inner)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo variant="mark" size={32} />
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-bold text-[var(--text-primary)] leading-tight">
                Ligas Privadas y Lobby
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Crea tu liga entre amigos (10-20 equipos), aprueba solicitudes y lanza temporadas
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar gestión de ligas"
            className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="shrink-0 px-4 sm:px-5 pt-4 flex flex-wrap items-center gap-2 border-b border-[var(--border-inner)] pb-3">
          {activeLeague && (
            <button
              type="button"
              onClick={() => setMode('manage')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                mode === 'manage'
                  ? 'bg-[#14201A] dark:bg-[#1E3529] text-white'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Liga Actual ({activeLeague.name})
            </button>
          )}
          <button
            type="button"
            onClick={() => setMode('create')}
            className={`inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
              mode === 'create'
                ? 'bg-[var(--accent-primary)] text-white'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            Crear Nueva Liga
          </button>
          <button
            type="button"
            onClick={() => setMode('join')}
            className={`inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
              mode === 'join'
                ? 'bg-[var(--accent-primary)] text-white'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            Unirse con Código
          </button>
        </div>

        <div className="flex-1 min-h-0 p-5 overflow-y-auto app-scrollbar space-y-5">
          {/* MANAGE CURRENT LEAGUE */}
          {mode === 'manage' && activeLeague && (
            <>
              {leagues.length > 1 && (
                <div>
                  <label htmlFor="switch-league" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    Cambiar de liga activa
                  </label>
                  <select
                    id="switch-league"
                    value={activeLeague.id}
                    onChange={(e) => onSelectLeague(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-semibold bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg text-[var(--text-primary)]"
                  >
                    {leagues.map((lg) => (
                      <option key={lg.id} value={lg.id}>
                        {lg.name} · T{lg.currentSeason} ({lg.status})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Invite Code Box */}
              <div className="p-4 bg-[var(--bg-elevated)] border border-[var(--border-inner)] rounded-lg flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-[var(--text-secondary)]">Código de invitación de la liga</div>
                  <div className="font-mono text-xl font-bold text-[var(--text-primary)] tracking-wider">
                    {activeLeague.inviteCode}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {activeLeague.gameMode === 'arcade' ? (
                      <>
                        <span className="font-semibold text-[var(--accent-bright)]">⚡ Modo Arcade</span> ·
                        Ready-Check · Partidos 1 min · Máx. {activeLeague.maxTeams} clubes · Mercado{' '}
                        {activeLeague.marketSize} jug.
                      </>
                    ) : (
                      <>
                        Modo Clásico · Máx. {activeLeague.maxTeams} clubes · {activeLeague.matchesPerDay}{' '}
                        partido(s)/día ({activeLeague.matchHours?.join(' y ') || '20:00'}) · Mercado{' '}
                        {activeLeague.marketSize} jug.
                      </>
                    )}
                  </div>
                  {isAdmin && onChangeGameMode && (() => {
                    const isSeasonActive = activeLeague.status === 'active';
                    const lockReason =
                      'Solo se puede cambiar de modo antes de iniciar la temporada o entre temporadas';
                    return (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                          Modo de liga:
                        </span>
                        <div
                          className={`inline-flex p-0.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] ${
                            isSeasonActive ? 'opacity-65' : ''
                          }`}
                          title={isSeasonActive ? lockReason : undefined}
                        >
                          <button
                            type="button"
                            disabled={isSeasonActive}
                            onClick={() => onChangeGameMode('classic')}
                            title={isSeasonActive ? lockReason : undefined}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                              isSeasonActive ? 'cursor-not-allowed' : 'cursor-pointer'
                            } ${
                              (activeLeague.gameMode ?? 'classic') === 'classic'
                                ? 'bg-[#14201A] dark:bg-[#1E3529] text-white'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <Clock className="w-3 h-3" />
                            Clásico
                          </button>
                          <button
                            type="button"
                            disabled={isSeasonActive}
                            onClick={() => onChangeGameMode('arcade')}
                            title={isSeasonActive ? lockReason : undefined}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                              isSeasonActive ? 'cursor-not-allowed' : 'cursor-pointer'
                            } ${
                              activeLeague.gameMode === 'arcade'
                                ? 'bg-[var(--accent-primary)] text-white'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <Zap className="w-3 h-3" />
                            Arcade
                          </button>
                        </div>
                        {isSeasonActive && (
                          <span className="text-[10px] text-[var(--text-muted)]">
                            Editable en pretemporada
                          </span>
                        )}
                      </div>
                    );
                  })()}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold text-[var(--text-primary)] rounded-lg cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-[var(--accent-bright)]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copiado' : 'Copiar Código'}
                  </button>
                  {onResetDemoLeague && (
                    <button
                      type="button"
                      onClick={() => {
                        onResetDemoLeague();
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[#CA8A04] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg cursor-pointer"
                      title="Genera una nueva Liga Demo con plantilla aleatoria"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reiniciar Demo
                    </button>
                  )}
                  {isAdmin && activeLeague.status !== 'active' && (
                    <button
                      type="button"
                      onClick={() => {
                        onStartSeason();
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Iniciar Temporada {activeLeague.currentSeason}
                    </button>
                  )}
                </div>
              </div>

              {/* Pending Requests (Admin Panel) */}
              {isAdmin && activeLeague.status !== 'active' && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                      Solicitudes Pendientes ({pendingClubs.length})
                    </h3>
                    {onSimulateJoinRequestDemo && (
                      <button
                        type="button"
                        onClick={onSimulateJoinRequestDemo}
                        className="text-xs font-semibold text-[var(--accent-bright)] hover:underline cursor-pointer"
                      >
                        + Simular solicitud de amigo
                      </button>
                    )}
                  </div>
                  {pendingClubs.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      No hay solicitudes pendientes. Comparte el código para que entren amigos antes de iniciar.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {pendingClubs.map((c) => (
                        <div
                          key={c.id}
                          className="p-3 tier-card-gold border rounded-lg flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5">
                            <ClubCrest
                              primaryColor={c.primaryColor}
                              secondaryColor={c.secondaryColor}
                              shortName={c.shortName}
                              size={28}
                            />
                            <div className="text-xs">
                              <div className="font-semibold text-[var(--text-primary)]">{c.clubName}</div>
                              <div className="text-[var(--text-secondary)]">Mánager: {c.managerName}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onApproveMember(c.id)}
                              className="px-3 py-1.5 bg-[var(--accent-primary)] text-white text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              Aceptar
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveMember(c.id)}
                              className="px-3 py-1.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              Rechazar
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Approved Members List */}
              <div>
                <h3 className="font-display text-xl font-bold text-[var(--text-primary)] mb-2">
                  Clubes Participantes ({approvedClubs.length}/{activeLeague.maxTeams})
                </h3>
                <div className="divide-y divide-[var(--border-inner)] border border-[var(--border-inner)] rounded-lg">
                  {approvedClubs.map((c) => (
                    <div
                      key={c.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <ClubCrest
                          primaryColor={c.primaryColor}
                          secondaryColor={c.secondaryColor}
                          shortName={c.shortName}
                          size={24}
                        />
                        <div>
                          <div className="font-semibold text-[var(--text-primary)]">{c.clubName}</div>
                          <div className="text-[var(--text-secondary)]">
                            {c.isBot ? 'Bot IA' : c.managerName}
                            {c.userId === activeLeague.adminId ? ' · Admin' : ''}
                          </div>
                        </div>
                      </div>
                      {isAdmin && activeLeague.status !== 'active' && c.userId !== activeLeague.adminId && (
                        <button
                          type="button"
                          onClick={() => onRemoveMember(c.id)}
                          aria-label={`Expulsar a ${c.clubName}`}
                          className="p-1.5 text-[var(--danger-text)] hover:bg-[#FEE2E2] dark:hover:bg-[#EF4444]/15 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* CREATE NEW LEAGUE */}
          {mode === 'create' && (
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              {formError && (
                <div className="p-3 bg-[#FEE2E2] dark:bg-[#7F1D1D]/40 text-[#991B1B] dark:text-[#FECACA] text-xs rounded-lg">
                  {formError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="new-league-name" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Nombre de la Liga
                  </label>
                  <input
                    id="new-league-name"
                    type="text"
                    required
                    value={leagueName}
                    onChange={(e) => setLeagueName(e.target.value)}
                    placeholder="Ej. Liga de los Viernes"
                    className="w-full px-3 py-2 text-sm bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                  />
                </div>
                <div>
                  <label htmlFor="new-club-name" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Nombre de tu Club
                  </label>
                  <input
                    id="new-club-name"
                    type="text"
                    required
                    value={clubName}
                    onChange={(e) => setClubName(e.target.value)}
                    placeholder="Ej. Real Café CF"
                    className="w-full px-3 py-2 text-sm bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                  />
                </div>
              </div>

              {/* Game Mode Selector: Classic vs Arcade */}
              <div>
                <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Modo de juego
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setGameMode('classic')}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      gameMode === 'classic'
                        ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)]'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/50'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                      <Clock className="w-3.5 h-3.5 text-[var(--accent-bright)]" />
                      Modo Clásico (Diario)
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-snug">
                      Horario fijo diario, partidos de 6 min reales y 5 minijuegos de entrenamiento.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGameMode('arcade')}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      gameMode === 'arcade'
                        ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)]'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/50'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                      <Zap className="w-3.5 h-3.5 text-[#CA8A04] dark:text-[#FDE047]" />
                      Modo Arcade (Entre Amigos)
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-snug">
                      Ready-Check para rotar mercado y jugar (1 min · eventos clave). Sin minijuegos: los stats suben o bajan según rendimiento.
                    </p>
                  </button>
                </div>
              </div>

              <div className={`grid grid-cols-1 ${gameMode === 'classic' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-4`}>
                <div>
                  <label htmlFor="max-teams" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Equipos ({maxTeams}) · Mín 10 / Máx 20
                  </label>
                  <input
                    id="max-teams"
                    type="range"
                    min={10}
                    max={20}
                    step={2}
                    value={maxTeams}
                    onChange={(e) => setMaxTeams(Number(e.target.value))}
                    className="w-full accent-[#3E8E52]"
                  />
                </div>
                <div>
                  <label htmlFor="market-size" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Mercado por jornada ({marketSize} jug.)
                  </label>
                  <input
                    id="market-size"
                    type="range"
                    min={10}
                    max={50}
                    step={2}
                    value={marketSize}
                    onChange={(e) => setMarketSize(Number(e.target.value))}
                    className="w-full accent-[#3E8E52]"
                  />
                </div>
                {gameMode === 'classic' && (
                  <div>
                    <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                      Partidos al día
                    </span>
                    <div className="flex gap-2">
                      {([1, 2] as const).map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setMatchesPerDay(n)}
                          className={`flex-1 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                            matchesPerDay === n
                              ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)] text-[var(--accent-bright)]'
                              : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {n} / día
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Initial Budget Presets */}
              <div>
                <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Presupuesto inicial por club ({formatExactMoney(initialBudget)})
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {INITIAL_BUDGET_PRESETS.map((preset) => {
                    const active = initialBudget === preset.amount;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setInitialBudget(preset.amount)}
                        className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                            : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <div className="text-xs font-bold text-[var(--text-primary)]">
                          {preset.label}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-[var(--accent-bright)] mt-0.5">
                          {formatExactMoney(preset.amount)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Match Hours Configuration (Classic Mode only) */}
              {gameMode === 'classic' && (
                <div className="p-3.5 bg-[var(--bg-elevated)] border border-[var(--border-inner)] rounded-lg space-y-2.5">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Horario diario de partidos (hora local)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {matchesPerDay === 2 && (
                      <div>
                        <label htmlFor="match-hour-2" className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                          Primer partido del día
                        </label>
                        <input
                          id="match-hour-2"
                          type="time"
                          value={matchHour2}
                          onChange={(e) => setMatchHour2(e.target.value)}
                          className="w-full px-3 py-1.5 text-sm font-mono bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-lg text-[var(--text-primary)]"
                        />
                      </div>
                    )}
                    <div>
                      <label htmlFor="match-hour-1" className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                        {matchesPerDay === 2 ? 'Segundo partido del día' : 'Hora del partido diario'}
                      </label>
                      <input
                        id="match-hour-1"
                        type="time"
                        value={matchHour1}
                        onChange={(e) => setMatchHour1(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm font-mono bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-lg text-[var(--text-primary)]"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Colores de equipación
                </span>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {KIT_PALETTES.map((kit, idx) => (
                    <button
                      key={kit.label}
                      type="button"
                      onClick={() => setKitIdx(idx)}
                      className={`p-2 rounded-lg border flex flex-col items-center gap-1 cursor-pointer ${
                        kitIdx === idx
                          ? 'border-[var(--accent-primary)] bg-[var(--bg-highlight)]'
                          : 'border-[var(--border-inner)] bg-[var(--bg-elevated)]'
                      }`}
                    >
                      <ClubCrest primaryColor={kit.p} secondaryColor={kit.s} shortName="GOL" size={24} />
                      <span className="text-[10px] text-[var(--text-secondary)]">{kit.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                Crear Liga en Pretemporada (Lobby)
              </button>
            </form>
          )}

          {/* JOIN BY CODE */}
          {mode === 'join' && (
            <form onSubmit={handleJoinSubmit} className="space-y-4">
              {joinFeedback && (
                <div className="p-3 bg-[var(--bg-highlight)] text-[var(--text-primary)] text-xs rounded-lg border border-[var(--accent-primary)]/40">
                  {joinFeedback}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="invite-code" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Código de Invitación
                  </label>
                  <input
                    id="invite-code"
                    type="text"
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    placeholder="GOL-OFI26"
                    className="w-full px-3 py-2 text-sm font-mono uppercase bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                  />
                </div>
                <div>
                  <label htmlFor="join-club-name" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Nombre de tu Club
                  </label>
                  <input
                    id="join-club-name"
                    type="text"
                    required
                    value={joinClubName}
                    onChange={(e) => setJoinClubName(e.target.value)}
                    placeholder="Ej. Deportivo Tarde"
                    className="w-full px-3 py-2 text-sm bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                Enviar Solicitud de Ingreso
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
