import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  Building2,
  Dumbbell,
  Home,
  LogOut,
  Moon,
  ShoppingBag,
  Sun,
  Trophy,
  Users,
} from 'lucide-react';
import { useTheme } from './context/ThemeContext';
import type {
  FormationId,
  LeagueState,
  MatchRecord,
  Mentality,
  MinigameType,
  TabId,
  TicketPriceLevel,
  UserProfile,
} from './types/game';
import {
  calculateProratedSalaryExpense,
  calculateProratedSponsorIncome,
  formatExactMoney,
  sortStandings,
} from './engine/calculations';
import { createDemoLeagueState } from './engine/generators';
import {
  approvePendingMember,
  cancelMarketBid,
  completeCurrentRound,
  createNewLeagueLobby,
  placeBlindMarketBid,
  recordMinigameAttempt,
  rejectOrRemoveMember,
  requestJoinLeague,
  resolveDailyMarketAndRotate,
  resolveDailyTrainingCutoff,
  respondCpuOffer,
  respondDirectTransferOffer,
  sendDirectTransferOffer,
  setClubTicketPrice,
  signClubSponsor,
  startCurrentRoundMatches,
  startLeagueSeason,
  togglePlayerForSale,
  updateClubTactics,
  upgradeClubStadium,
} from './engine/leagueActions';
import { auth, googleProvider } from './services/firebase';
import {
  cleanupPendingMemberDoc,
  createCloudLeague,
  loadDemoLeagues,
  lookupAndJoinCloudLeague,
  saveCloudLeagueState,
  saveDemoLeagues,
  subscribeUserCloudLeagues,
  syncUserProfileToFirestore,
} from './services/leagueStore';
import { AuthLanding } from './views/AuthLanding';
import { DashboardTab } from './views/DashboardTab';
import { LeagueTab } from './views/LeagueTab';
import { StadiumTab } from './views/StadiumTab';
import { SquadTab } from './views/SquadTab';
import { TrainingTab } from './views/TrainingTab';
import { MarketTab } from './views/MarketTab';
import { LeagueModal } from './views/LeagueModal';
import { MatchSimulatorModal } from './views/MatchSimulatorModal';
import { MinigameCanvasModal } from './minigames/MinigameCanvasModal';
import { ClubCrest } from './components/ClubCrest';

const TABS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Inicio', icon: Home },
  { id: 'league', label: 'Liga', icon: Trophy },
  { id: 'stadium', label: 'Estadio', icon: Building2 },
  { id: 'squad', label: 'Plantilla', icon: Users },
  { id: 'training', label: 'Entreno', icon: Dumbbell },
  { id: 'market', label: 'Mercado', icon: ShoppingBag },
];

export default function App() {
  const { isDark, toggleTheme } = useTheme();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [leagues, setLeagues] = useState<LeagueState[]>([]);
  const [activeLeagueId, setActiveLeagueId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');

  const [showLeagueModal, setShowLeagueModal] = useState(false);
  const [activeMinigame, setActiveMinigame] = useState<MinigameType | null>(null);
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  // Tick clock for persistent header countdown
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const enterDemoMode = useCallback((managerName: string) => {
    const demoUser: UserProfile = {
      uid: 'demo_manager_1',
      username: managerName,
      email: null,
      avatarSeed: 'demo_seed_1',
      isDemo: true,
    };
    const stored = loadDemoLeagues();
    const initialLeagues =
      stored.length > 0 ? stored : [createDemoLeagueState(demoUser.uid, demoUser.username)];
    if (stored.length === 0) {
      saveDemoLeagues(initialLeagues);
    }
    setUser(demoUser);
    setLeagues(initialLeagues);
    setActiveLeagueId(initialLeagues[0].id);
  }, []);

  // Support ?autostart=1 for instant demo entry
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      enterDemoMode('Míster Rubén');
    }
  }, [enterDemoMode]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        const profile: UserProfile = {
          uid: fbUser.uid,
          username: fbUser.displayName || fbUser.email?.split('@')[0] || 'Mánager',
          email: fbUser.email,
          avatarSeed: fbUser.uid.slice(0, 12),
          isDemo: false,
        };
        setUser(profile);
        try {
          await syncUserProfileToFirestore(profile);
        } catch {
          // Non-fatal profile sync warning
        }
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const userNameRef = useRef('Mánager');
  if (user?.username) {
    userNameRef.current = user.username;
  }
  const bootstrappedUidRef = useRef<string | null>(null);

  // Subscribe to cloud leagues when logged into Google (keyed strictly by uid + isDemo)
  useEffect(() => {
    if (!user?.uid || user.isDemo) return;
    const uid = user.uid;
    const unsub = subscribeUserCloudLeagues(uid, (cloudList) => {
      if (cloudList.length === 0) {
        // Guard: bootstrap at most ONCE per signed-in user to prevent any rollback loop
        if (bootstrappedUidRef.current === uid) return;
        bootstrappedUidRef.current = uid;

        const cleanManager =
          userNameRef.current.trim().length >= 2 ? userNameRef.current.trim().slice(0, 30) : 'Mánager';
        // Must create with status: 'lobby' and a unique inviteCode to satisfy firestore.rules allow create
        const starter = createNewLeagueLobby({
          leagueName: `Liga de ${cleanManager}`.slice(0, 56),
          maxTeams: 10,
          matchesPerDay: 1,
          matchHours: ['20:00'],
          marketSize: 20,
          adminId: uid,
          managerName: cleanManager,
          clubName: `FC ${cleanManager}`.slice(0, 36),
          primaryColor: '#15803D',
          secondaryColor: '#FDE047',
        });
        setLeagues([starter]);
        setActiveLeagueId(starter.id);
        void createCloudLeague(starter).catch((err) => {
          console.error('Error creating starter cloud league:', err);
        });
      } else {
        setLeagues(cloudList);
        setActiveLeagueId((prev) =>
          cloudList.some((l) => l.id === prev) ? prev : cloudList[0].id
        );
      }
    });
    return () => unsub();
  }, [user?.uid, user?.isDemo]);

  // Mirror state on body for testability
  useEffect(() => {
    document.body.dataset.state = user ? 'playing' : 'title';
  }, [user]);

  const handleGoogleLogin = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.';
      setAuthError(
        msg.includes('popup-closed')
          ? 'Ventana de Google cerrada. Puedes reintentar o usar la Liga Demo.'
          : 'Error al autenticar con Google. Puedes probar inmediatamente en la Liga Demo.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (user && !user.isDemo) {
      await signOut(auth).catch(() => {});
    }
    bootstrappedUidRef.current = null;
    setUser(null);
    setLeagues([]);
    setActiveLeagueId('');
    setActiveTab('dashboard');
  };

  const activeLeague = useMemo(
    () => leagues.find((l) => l.id === activeLeagueId) ?? leagues[0] ?? null,
    [activeLeagueId, leagues]
  );

  const myClub = useMemo(() => {
    if (!activeLeague || !user) return null;
    return (
      activeLeague.clubs.find((c) => c.userId === user.uid) ??
      activeLeague.clubs.find((c) => !c.isBot) ??
      activeLeague.clubs[0] ??
      null
    );
  }, [activeLeague, user]);

  // Centralized league state mutator (syncs to localStorage in Demo or Firestore in Cloud)
  const mutateActiveLeague = useCallback(
    (updater: (prev: LeagueState) => LeagueState) => {
      if (!activeLeague || !user) return;
      const next = updater(activeLeague);
      setLeagues((prevList) => {
        const updatedList = prevList.map((l) => (l.id === next.id ? next : l));
        if (user.isDemo) {
          saveDemoLeagues(updatedList);
        } else {
          void saveCloudLeagueState(next, user.uid).catch(() => {});
        }
        return updatedList;
      });
    },
    [activeLeague, user]
  );

  // League modal handlers
  const handleCreateLeague = (params: {
    leagueName: string;
    maxTeams: number;
    matchesPerDay: 1 | 2;
    matchHours: string[];
    marketSize: number;
    initialBudget: number;
    clubName: string;
    primaryColor: string;
    secondaryColor: string;
  }) => {
    if (!user) return;
    const created = createNewLeagueLobby({
      ...params,
      adminId: user.uid,
      managerName: user.username,
    });
    setLeagues((prev) => {
      const next = [created, ...prev];
      if (user.isDemo) saveDemoLeagues(next);
      else void createCloudLeague(created).catch(() => {});
      return next;
    });
    setActiveLeagueId(created.id);
  };

  const handleResetDemoLeague = () => {
    if (!user || !user.isDemo) return;
    const fresh = createDemoLeagueState(user.uid, user.username);
    saveDemoLeagues([fresh]);
    setLeagues([fresh]);
    setActiveLeagueId(fresh.id);
  };

  const handleJoinByCode = async (
    code: string,
    clubName: string,
    primaryColor: string,
    secondaryColor: string
  ): Promise<string> => {
    if (!user) return 'Inicia sesión primero.';
    if (user.isDemo) {
      const found = leagues.find((l) => l.inviteCode.toUpperCase() === code.toUpperCase());
      if (!found) {
        return 'No se encontró una liga local con ese código. Crea una nueva o inicia sesión con Google para ligas online.';
      }
      if (found.status === 'active') {
        return `La liga "${found.name}" ya inició su temporada.`;
      }
      const updated = requestJoinLeague(
        found,
        `guest_${Date.now()}`,
        'Invitado',
        clubName,
        primaryColor,
        secondaryColor
      );
      setLeagues((prev) => {
        const next = prev.map((l) => (l.id === updated.id ? updated : l));
        saveDemoLeagues(next);
        return next;
      });
      return `Solicitud enviada a "${found.name}".`;
    }
    const res = await lookupAndJoinCloudLeague(code, user, {
      clubName,
      primaryColor,
      secondaryColor,
    });
    return res.message;
  };

  // Opens the Match Center modal in the appropriate phase (Previa if scheduled, Live if live, Resumen if finished).
  // Only starts the round immediately when explicitly requested (forceStart=true from Admin Test button).
  const handleOpenMatch = (match: MatchRecord, forceStart = false) => {
    if (forceStart && match.status === 'scheduled') {
      const canForce =
        Boolean(user?.isDemo) ||
        Date.now() >= match.scheduledAt ||
        activeLeague?.adminId === user?.uid;
      if (canForce) {
        mutateActiveLeague((lg) => startCurrentRoundMatches(lg, Date.now()));
      }
    }
    setActiveMatchId(match.id);
  };

  // Explicit match start triggered from inside the Previa modal
  const handleStartActiveMatch = (forceStart = false) => {
    if (!activeMatchObj || activeMatchObj.status !== 'scheduled') return;
    const canStart =
      Boolean(user?.isDemo) ||
      Date.now() >= activeMatchObj.scheduledAt ||
      (forceStart && activeLeague?.adminId === user?.uid);
    if (!canStart) return;
    mutateActiveLeague((lg) => startCurrentRoundMatches(lg, Date.now()));
  };

  // Header derived metrics
  const standings = useMemo(
    () => (activeLeague ? sortStandings(activeLeague.clubs) : []),
    [activeLeague]
  );
  const myRank = myClub ? standings.findIndex((c) => c.id === myClub.id) + 1 : 0;
  const myPlayers = useMemo(
    () => (activeLeague && myClub ? activeLeague.players.filter((p) => p.ownerClubId === myClub.id) : []),
    [activeLeague, myClub]
  );
  const perRoundNet = useMemo(() => {
    if (!activeLeague || !myClub) return 0;
    const rounds = activeLeague.totalRounds || 18;
    return (
      calculateProratedSponsorIncome(myClub.sponsors, rounds) -
      calculateProratedSalaryExpense(myPlayers, rounds)
    );
  }, [activeLeague, myClub, myPlayers]);

  const nextMatchForBar = useMemo(() => {
    if (!activeLeague || !myClub) return null;
    return (
      activeLeague.matches.find(
        (m) =>
          m.season === activeLeague.currentSeason &&
          m.status !== 'finished' &&
          (m.homeClubId === myClub.id || m.awayClubId === myClub.id)
      ) ?? null
    );
  }, [activeLeague, myClub]);

  const countdownLabel = useMemo(() => {
    if (!nextMatchForBar) return 'Sin partido';
    if (nextMatchForBar.status === 'live') return 'En juego';
    if (nextMatchForBar.status === 'finished') return 'Finalizado';
    const diff = Math.max(0, nextMatchForBar.scheduledAt - nowMs);
    if (diff === 0) return 'Próximo · Listo';
    const totalSec = Math.floor(diff / 1000);
    const hrs = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (hrs > 0) return `Próximo · ${hrs}h ${String(m).padStart(2, '0')}m`;
    return `Próximo · ${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }, [nextMatchForBar, nowMs]);

  const activeMatchObj = useMemo(
    () => activeLeague?.matches.find((m) => m.id === activeMatchId) ?? null,
    [activeLeague, activeMatchId]
  );

  // Loading state while auth initializes
  if (!authReady && !user) {
    return (
      <div className="min-h-screen bg-[#0D1A14] flex items-center justify-center text-[#9BB0A4] text-sm">
        Cargando GolClub...
      </div>
    );
  }

  // Landing / Auth screen
  if (!user || !activeLeague || !myClub) {
    return (
      <AuthLanding
        onGoogleLogin={handleGoogleLogin}
        onStartDemo={enterDemoMode}
        authLoading={authLoading}
        authError={authError}
      />
    );
  }

  const activeMinigameRecord = activeMinigame
    ? activeLeague.minigameScores.find(
        (s) =>
          s.clubId === myClub.id && s.date === activeLeague.activeDate && s.type === activeMinigame
      )
    : undefined;

  const homeClubForModal = activeMatchObj
    ? activeLeague.clubs.find((c) => c.id === activeMatchObj.homeClubId)
    : undefined;
  const awayClubForModal = activeMatchObj
    ? activeLeague.clubs.find((c) => c.id === activeMatchObj.awayClubId)
    : undefined;

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] flex flex-col pb-16 md:pb-0 overflow-x-hidden transition-colors duration-200">
      {/* Top Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-30 bg-[var(--bg-card)] border-b border-[var(--border-subtle)] transition-colors duration-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className="font-display text-2xl font-extrabold tracking-wide text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            GolClub
          </button>

          {/* Zone 2: 6 Clean Single-Line Nav Tabs */}
          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-6 h-full"
          >
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`h-full inline-flex items-center text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[var(--accent-bright)] text-[var(--accent-bright)]'
                      : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Theme Toggle + Ligas Action + Sign Out */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              title={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="p-2 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all duration-200 cursor-pointer"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-[#FDE047] transition-transform duration-200" />
              ) : (
                <Moon className="w-4 h-4 text-[#54665D] transition-transform duration-200" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowLeagueModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5" />
              {leagues.length > 1 ? `Ligas (${leagues.length})` : 'Ligas'}
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label="Cerrar sesión"
              title="Salir a inicio"
              className="p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 space-y-6">
        {/* Persistent Club Status & Economy Strip */}
        <section
          aria-label="Resumen persistente del club"
          className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-4 transition-colors duration-200"
        >
          <div className="flex items-center gap-3 min-w-0">
            <ClubCrest
              primaryColor={myClub.primaryColor}
              secondaryColor={myClub.secondaryColor}
              shortName={myClub.shortName}
              size={34}
            />
            <div className="min-w-0">
              <div className="font-display text-xl font-bold leading-none text-[var(--text-primary)] truncate">
                {myClub.clubName}
              </div>
              <div className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
                {activeLeague.name} · Posición{' '}
                <strong className="font-mono text-[var(--text-primary)]">{myRank || '-'}º</strong>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-mono tabular-nums">
            <div>
              <span className="text-[var(--text-muted)] font-sans mr-1.5">Presupuesto</span>
              <strong className="text-sm text-[var(--text-primary)]" data-testid="club-budget">
                {formatExactMoney(myClub.budget)}
              </strong>
            </div>
            <div>
              <span className="text-[var(--text-muted)] font-sans mr-1.5">Balance/Jor</span>
              <strong className={perRoundNet >= 0 ? 'text-[var(--accent-bright)]' : 'text-[var(--danger-text)]'}>
                {perRoundNet >= 0 ? '+' : ''}
                {formatExactMoney(perRoundNet)}
              </strong>
            </div>
            <div>
              <span className="text-[var(--text-muted)] font-sans mr-1.5">Próx. Partido</span>
              <strong className="text-[var(--accent-bright)]">{countdownLabel}</strong>
            </div>
          </div>
        </section>

        {/* Active Tab View */}
        {activeTab === 'dashboard' && (
          <DashboardTab
            league={activeLeague}
            myClub={myClub}
            isDemo={user.isDemo}
            isAdmin={activeLeague.adminId === user.uid}
            onNavigate={setActiveTab}
            onOpenMatch={handleOpenMatch}
            onOpenLeagueAdmin={() => setShowLeagueModal(true)}
          />
        )}

        {activeTab === 'league' && (
          <LeagueTab
            league={activeLeague}
            myClub={myClub}
            isDemo={user.isDemo}
            isAdmin={activeLeague.adminId === user.uid}
            nowMs={nowMs}
            onOpenMatch={handleOpenMatch}
          />
        )}

        {activeTab === 'stadium' && (
          <StadiumTab
            league={activeLeague}
            myClub={myClub}
            onUpgradeStadium={() => mutateActiveLeague((lg) => upgradeClubStadium(lg, myClub.id))}
            onChangeTicketPrice={(lvl: TicketPriceLevel) =>
              mutateActiveLeague((lg) => setClubTicketPrice(lg, myClub.id, lvl))
            }
            onSignSponsor={(spId: string) =>
              mutateActiveLeague((lg) => signClubSponsor(lg, myClub.id, spId))
            }
          />
        )}

        {activeTab === 'squad' && (
          <SquadTab
            league={activeLeague}
            myClub={myClub}
            onUpdateTactics={(
              formation: FormationId,
              mentality: Mentality,
              starterIds: string[],
              benchIds: string[]
            ) =>
              mutateActiveLeague((lg) =>
                updateClubTactics(lg, myClub.id, formation, mentality, starterIds, benchIds)
              )
            }
            onToggleForSale={(playerId: string) =>
              mutateActiveLeague((lg) => togglePlayerForSale(lg, myClub.id, playerId))
            }
          />
        )}

        {activeTab === 'training' && (
          <TrainingTab
            league={activeLeague}
            myClub={myClub}
            onLaunchMinigame={(type) => setActiveMinigame(type)}
            onResolveDailyCutoff={() => mutateActiveLeague((lg) => resolveDailyTrainingCutoff(lg))}
          />
        )}

        {activeTab === 'market' && (
          <MarketTab
            league={activeLeague}
            myClub={myClub}
            onPlaceBid={(playerId, amount) =>
              mutateActiveLeague((lg) => placeBlindMarketBid(lg, myClub.id, playerId, amount))
            }
            onCancelBid={(bidId) =>
              mutateActiveLeague((lg) => cancelMarketBid(lg, bidId, myClub.id))
            }
            onResolveMarket={() => mutateActiveLeague((lg) => resolveDailyMarketAndRotate(lg))}
            onToggleForSale={(playerId) =>
              mutateActiveLeague((lg) => togglePlayerForSale(lg, myClub.id, playerId))
            }
            onRespondCpuOffer={(playerId, accept) =>
              mutateActiveLeague((lg) => respondCpuOffer(lg, myClub.id, playerId, accept))
            }
            onSendDirectOffer={(toClubId, playerId, amount) =>
              mutateActiveLeague((lg) =>
                sendDirectTransferOffer(lg, myClub.id, toClubId, playerId, amount)
              )
            }
            onRespondDirectOffer={(offerId, accept) =>
              mutateActiveLeague((lg) => respondDirectTransferOffer(lg, offerId, accept))
            }
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (height 56px, well under 15% mobile sticky cap) */}
      <nav
        aria-label="Navegación móvil"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--bg-card)] border-t border-[var(--border-subtle)] h-14 grid grid-cols-6 transition-colors duration-200"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer min-w-0 px-0.5 ${
                active ? 'text-[var(--accent-bright)]' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-full">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* League Management / Lobby / Creation Modal */}
      {showLeagueModal && (
        <LeagueModal
          user={user}
          leagues={leagues}
          activeLeague={activeLeague}
          onSelectLeague={(id) => setActiveLeagueId(id)}
          onCreateLeague={handleCreateLeague}
          onJoinByCode={handleJoinByCode}
          onApproveMember={(clubId) => {
            const pendingClub = activeLeague.clubs.find((c) => c.id === clubId);
            if (!user.isDemo && pendingClub?.userId) {
              void cleanupPendingMemberDoc(activeLeague.id, pendingClub.userId);
            }
            mutateActiveLeague((lg) => approvePendingMember(lg, clubId));
          }}
          onRemoveMember={(clubId) => {
            const targetClub = activeLeague.clubs.find((c) => c.id === clubId);
            if (!user.isDemo && targetClub?.userId && targetClub.status === 'pending') {
              void cleanupPendingMemberDoc(activeLeague.id, targetClub.userId);
            }
            mutateActiveLeague((lg) => rejectOrRemoveMember(lg, clubId));
          }}
          onStartSeason={() => mutateActiveLeague((lg) => startLeagueSeason(lg))}
          onSimulateJoinRequestDemo={
            user.isDemo
              ? () =>
                  mutateActiveLeague((lg) =>
                    requestJoinLeague(
                      lg,
                      `friend_${Date.now()}`,
                      'Marta',
                      'Atlético Patio FC',
                      '#B91C1C',
                      '#FEF08A'
                    )
                  )
              : undefined
          }
          onResetDemoLeague={user.isDemo ? handleResetDemoLeague : undefined}
          onClose={() => setShowLeagueModal(false)}
        />
      )}

      {/* 5 Arcade Minigames Modal */}
      {activeMinigame && (
        <MinigameCanvasModal
          type={activeMinigame}
          attemptsUsed={activeMinigameRecord?.attemptsUsed ?? 0}
          bestToday={activeMinigameRecord?.bestScore ?? 0}
          clubPrimaryColor={myClub.primaryColor}
          clubSecondaryColor={myClub.secondaryColor}
          onComplete={(score) =>
            mutateActiveLeague((lg) => recordMinigameAttempt(lg, myClub.id, activeMinigame, score))
          }
          onClose={() => setActiveMinigame(null)}
        />
      )}

      {/* Match Center Modal (Previa -> Live 2D Broadcast -> Post-Match Summary & MVP) */}
      {activeMatchObj && homeClubForModal && awayClubForModal && (
        <MatchSimulatorModal
          match={activeMatchObj}
          homeClub={homeClubForModal}
          awayClub={awayClubForModal}
          homePlayers={activeLeague.players.filter((p) => p.ownerClubId === homeClubForModal.id)}
          awayPlayers={activeLeague.players.filter((p) => p.ownerClubId === awayClubForModal.id)}
          homeRank={standings.findIndex((c) => c.id === homeClubForModal.id) + 1}
          awayRank={standings.findIndex((c) => c.id === awayClubForModal.id) + 1}
          currentRound={activeLeague.currentRound}
          myClubId={myClub.id}
          isDemo={user.isDemo}
          isAdmin={activeLeague.adminId === user.uid}
          nowMs={nowMs}
          onStartMatch={handleStartActiveMatch}
          onAdjustLineup={() => {
            setActiveMatchId(null);
            setActiveTab('squad');
          }}
          onSettleRound={() => mutateActiveLeague((lg) => completeCurrentRound(lg))}
          onClose={() => setActiveMatchId(null)}
        />
      )}
    </div>
  );
}
