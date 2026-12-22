import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  AlertTriangle,
  Briefcase,
  Building2,
  Check,
  Dumbbell,
  FastForward,
  Home,
  Info,
  LogOut,
  Moon,
  ShoppingBag,
  Sun,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useTheme } from './context/ThemeContext';
import type {
  BankId,
  ClubCrestConfig,
  DivisionSize,
  DraftAutoPickStrategy,
  DraftFormat,
  DraftTurnDurationHours,
  FormationId,
  HumanStartDivision,
  LeagueEconomyModules,
  LeagueGameMode,
  LeagueState,
  LeagueStructure,
  MatchRecord,
  MatchVisualMode,
  Mentality,
  MinigameType,
  PackRewardItem,
  PackType,
  PendingPack,
  Player,
  Position,
  PostDraftMarketRotations,
  StaffRole,
  TabId,
  TicketPriceLevel,
  UserProfile,
} from './types/game';
import {
  compactLeagueForStorage,
  formatExactMoney,
  getClubRecurringPerRoundBreakdown,
  getTrainingRoundKey,
  isPlayerProtectedRookie,
  shouldShowClubTab,
  sortStandings,
  sortStandingsByDivision,
} from './engine/calculations';
import { getClubDivision, isDivisionsLeague } from './engine/calendarSlots';
import { buildSeasonArchive } from './engine/seasonArchive';
import {
  clearAllDemoSeasonArchives,
  clearLeagueSeasonArchiveCache,
  saveDemoSeasonArchive,
} from './services/seasonArchiveStore';
import { createDemoLeagueState, generatePackRewardPlayer } from './engine/generators';
import {
  advanceArcadePhase,
  advanceExpiredDraftTurn,
  applyClubConsumable,
  approvePendingMember,
  cancelDirectTransferOffer,
  cancelMarketBid,
  catchUpClassicLeagueRounds,
  chooseYouthTrialPlayer,
  claimConsumablePackChoice,
  closePostDraftMarketRotation,
  completeCurrentRound,
  createNewLeagueLobby,
  discardClubConsumable,
  forceAdminDraftAutoPick,
  getArcadeRequiredReadyClubs,
  getArcadeRoundPhase,
  getClassicRoundWindow,
  isArcadeLeague,
  isClassicLiveLocked,
  leaveLeague,
  openPendingClubPack,
  placeBlindMarketBid,
  prepareClassicLiveMatchForView,
  recordMinigameAttempt,
  rejectOrRemoveMember,
  repayBankLoanEarly,
  requestJoinLeague,
  resolveClubDilemma,
  resolveManualMarketAndRotate,
  respondCpuOffer,
  respondDirectTransferOffer,
  revealPendingConsumablePack,
  saveDraftPriorityQueue,
  sendDirectTransferOffer,
  setClubTicketPrice,
  setLeagueDraftSettings,
  setLeagueEconomyModules,
  setLeagueFranchisePlayerEnabled,
  setLeagueGameMode,
  setLeagueMatchVisualMode,
  setLeagueStructureSettings,
  signClubSponsor,
  signDynamicSponsor,
  signPrivateScoutPlayer,
  simulateRemainingDemoSeason,
  startCurrentRoundMatches,
  startDemoDraftNow,
  startLeagueSeason,
  submitDraftTurn,
  takeBankLoan,
  terminateDynamicSponsor,
  toggleArcadeReady,
  togglePlayerForSale,
  togglePostDraftMarketReady,
  transferLeagueAdmin,
  triggerDemoDilemma,
  triggerDemoScoutPrivateOffer,
  triggerDemoYouthTrial,
  updateClubIdentity,
  updateClubTactics,
  upgradeClubStadium,
  upgradeClubStaff,
} from './engine/leagueActions';
import { auth, googleProvider } from './services/firebase';
import {
  cancelPendingCloudJoinRequest,
  cleanupPendingMemberDoc,
  commitCloudLeagueMutation,
  createCloudLeague,
  deleteCloudLeague,
  fetchCloudLeagueIfChanged,
  loadDemoLeagues,
  lookupAndJoinCloudLeague,
  saveDemoLeagues,
  subscribeUserCloudLeagues,
  syncUserProfileToFirestore,
  type MutationConflictMode,
} from './services/leagueStore';
import { AuthLanding } from './views/AuthLanding';
import { DashboardTab } from './views/DashboardTab';
import { LeagueTab } from './views/LeagueTab';
import { StadiumTab } from './views/StadiumTab';
import { ClubTab } from './views/ClubTab';
import { SquadTab } from './views/SquadTab';
import {
  getMatchDurationMinutesLabel,
  getMatchVisualMode,
  resolveMatchParticipantsForClub,
} from './engine/matchSimulator';
import { TrainingTab } from './views/TrainingTab';
import { MarketTab } from './views/MarketTab';
import { LeagueModal, type LeagueModalMode } from './views/LeagueModal';
import { MatchSimulatorModal } from './views/MatchSimulatorModal';
import type { ArcadeReadyControlProps } from './views/MatchPreviewView';
import { MinigameCanvasModal } from './minigames/MinigameCanvasModal';
import { ClubCrest } from './components/ClubCrest';
import { BrandLogo } from './components/BrandLogo';
import { StadiumBackground } from './components/StadiumBackground';
import {
  ClosedEnvelopeSprite,
  UnreadEnvelopeSprite,
} from './components/mailbox/MailboxSprites';
import {
  ClubMailboxModal,
  loadReadMailIds,
  saveReadMailIds,
} from './components/ClubMailboxModal';
import { RetirementStayModal } from './components/RetirementStayModal';
import { FranchiseStayModal } from './components/FranchiseStayModal';
import { RookieStayModal } from './components/draft/RookieStayModal';
import { DraftRoomView } from './components/draft/DraftRoomView';
import { PackOpeningModal } from './components/packs/PackOpeningModal';
import { ConsumablePackModal } from './components/consumables/ConsumablePackModal';
import { warmupPackAudio } from './utils/packAudio';
import { preloadMatchVisualAssets } from './utils/matchSpritePalette';
import { getTrustedNow, startTrustedClockMonitor } from './utils/trustedClock';
import {
  getSpoilerProtectedRounds,
  getUnseenFinishedClubMatches,
  loadSeenMatchIds,
  loadSpoilerFreePreference,
  saveSeenMatchIds,
  saveSpoilerFreePreference,
} from './utils/spoilerShield';
import { sfx } from './components/AudioFx';

const TABS: {
  id: TabId;
  label: string;
  mobileLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Inicio', icon: Home },
  { id: 'league', label: 'Liga', icon: Trophy },
  { id: 'stadium', label: 'Estadio', icon: Building2 },
  { id: 'club', label: 'Club', icon: Briefcase },
  { id: 'squad', label: 'Plantilla', mobileLabel: 'Plant.', icon: Users },
  { id: 'training', label: 'Entreno', icon: Dumbbell },
  { id: 'market', label: 'Mercado', icon: ShoppingBag },
];

interface SyncToast {
  id: number;
  kind: 'error' | 'info';
  message: string;
}

interface MutateOptions {
  conflictMode?: MutationConflictMode;
  optimistic?: boolean;
  requireAdmin?: boolean;
  allowMemberInPreseason?: boolean;
  isSelfLeave?: boolean;
  actionKey?: string;
  actionName?: string;
}

const FOCUS_RESYNC_COOLDOWN_MS = 120_000; // 2 minutes minimum cooldown while onSnapshot is healthy

export default function App() {
  const { isDark, toggleTheme } = useTheme();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [leagues, setLeagues] = useState<LeagueState[]>([]);
  const [cloudLeaguesLoaded, setCloudLeaguesLoaded] = useState(false);
  const [activeLeagueId, setActiveLeagueId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [marketNavTarget, setMarketNavTarget] = useState<{
    subTab: 'daily' | 'rivals';
    rivalClubId?: string;
    nonce: number;
  } | null>(null);

  const [showLeagueModal, setShowLeagueModal] = useState(false);
  const [leagueModalInitialMode, setLeagueModalInitialMode] = useState<LeagueModalMode>('manage');
  const [showMailboxModal, setShowMailboxModal] = useState(false);
  const [readMailIds, setReadMailIds] = useState<Set<string>>(() => new Set());
  const [retirementStayPlayer, setRetirementStayPlayer] = useState<Player | null>(null);
  const [franchiseStayPlayer, setFranchiseStayPlayer] = useState<Player | null>(null);
  const [rookieStayPlayer, setRookieStayPlayer] = useState<Player | null>(null);
  const [showDraftRoom, setShowDraftRoom] = useState(false);
  const draftExpiryTriggeredRef = useRef<string | null>(null);
  const draftExpiryInFlightRef = useRef(false);
  const [activePackOpening, setActivePackOpening] = useState<{
    pack: PendingPack;
    rewards: PackRewardItem[];
  } | null>(null);
  const [activeConsumablePackOpening, setActiveConsumablePackOpening] = useState<{
    packId: string;
    skipAnimation: boolean;
  } | null>(null);
  const [activeMinigame, setActiveMinigame] = useState<MinigameType | null>(null);
  const [activeMatchModal, setActiveMatchModal] = useState<{
    matchId: string;
    mode: 'default' | 'replay' | 'broadcast';
  } | null>(null);
  const [launchingMatch, setLaunchingMatch] = useState(false);
  const activeMatchModalRef = useRef(activeMatchModal);
  activeMatchModalRef.current = activeMatchModal;
  const pendingSeasonEndToastRef = useRef<string | null>(null);
  const [nowMs, setNowMs] = useState(() => getTrustedNow());
  const [spoilerFreeEnabled, setSpoilerFreeEnabled] = useState(false);
  const [seenMatchIds, setSeenMatchIds] = useState<Set<string>>(() => new Set());

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [syncToast, setSyncToast] = useState<SyncToast | null>(null);

  const confirmedLeaguesRef = useRef<Map<string, LeagueState>>(new Map());
  const busyActionRef = useRef<string | null>(null);
  const lastSyncCheckRef = useRef<number>(0);
  const listenerDisconnectedRef = useRef<boolean>(false);
  const classicCatchUpInFlightRef = useRef<boolean>(false);
  const classicCatchUpLastAttemptRef = useRef<{ key: string; at: number } | null>(null);

  const showToast = useCallback((kind: 'error' | 'info', message: string) => {
    setSyncToast({ id: Date.now(), kind, message });
  }, []);

  // Auto-dismiss sync toasts cleanly
  useEffect(() => {
    if (!syncToast) return;
    const ms = syncToast.kind === 'error' ? 8500 : 5000;
    const t = window.setTimeout(() => {
      setSyncToast((cur) => (cur?.id === syncToast.id ? null : cur));
    }, ms);
    return () => window.clearTimeout(t);
  }, [syncToast]);

  // Trusted anti-cheat server-synced clock monitor + 1s UI tick
  useEffect(() => {
    const stopMonitor = startTrustedClockMonitor();
    const id = window.setInterval(() => setNowMs(getTrustedNow()), 1000);
    return () => {
      window.clearInterval(id);
      stopMonitor();
    };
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

  // Subscribe to cloud leagues when logged into Google (Firestore is the ONLY source of truth)
  // Strict zero-auto-write rule: never trigger Firestore writes from onSnapshot callbacks.
  useEffect(() => {
    if (!user?.uid || user.isDemo) return;
    const uid = user.uid;
    setCloudLeaguesLoaded(false);
    listenerDisconnectedRef.current = false;

    const unsub = subscribeUserCloudLeagues(
      uid,
      (cloudList) => {
        listenerDisconnectedRef.current = false;
        setCloudLeaguesLoaded(true);
        for (const lg of cloudList) {
          confirmedLeaguesRef.current.set(lg.id, lg);
        }
        setLeagues(cloudList);
        setActiveLeagueId((prev) => {
          if (cloudList.length === 0) return '';
          return cloudList.some((l) => l.id === prev) ? prev : cloudList[0].id;
        });
      },
      (msg) => showToast('info', msg),
      () => {
        listenerDisconnectedRef.current = true;
      }
    );
    return () => unsub();
  }, [user?.uid, user?.isDemo, showToast]);

  // Mirror state on body for testability
  useEffect(() => {
    document.body.dataset.state = user ? 'playing' : 'title';
  }, [user]);

  const activeLeague = useMemo(
    () => leagues.find((l) => l.id === activeLeagueId) ?? leagues[0] ?? null,
    [activeLeagueId, leagues]
  );

  const activeLeagueRef = useRef<LeagueState | null>(null);
  activeLeagueRef.current = activeLeague;

  const isLeagueAdmin = Boolean(
    activeLeague && user && (user.isDemo || activeLeague.adminId === user.uid)
  );

  // Re-sync ONLY on disconnect/online or after >= 2 min cooldown on focus/visibilitychange (no polling)
  const syncActiveLeagueFromServer = useCallback(async (force = false) => {
    if (!user || user.isDemo) return;
    const lg = activeLeagueRef.current;
    if (!lg) return;
    const now = Date.now();
    const listenerWasDisconnected = listenerDisconnectedRef.current;
    if (!force && !listenerWasDisconnected && now - lastSyncCheckRef.current < FOCUS_RESYNC_COOLDOWN_MS) {
      return;
    }
    lastSyncCheckRef.current = now;

    const pendingCount = lg.clubs.filter((c) => c.status === 'pending').length;
    const res = await fetchCloudLeagueIfChanged(
      lg.id,
      lg.stateVersion || 1,
      pendingCount,
      force
    );
    if (res.changed && res.league) {
      const fresh = res.league;
      confirmedLeaguesRef.current.set(fresh.id, fresh);
      setLeagues((prev) => prev.map((item) => (item.id === fresh.id ? fresh : item)));
    }
  }, [user]);

  useEffect(() => {
    if (!user || user.isDemo || !activeLeagueId) return;

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncActiveLeagueFromServer(false);
      }
    };
    const onFocus = () => {
      void syncActiveLeagueFromServer(false);
    };
    const onOnline = () => {
      void syncActiveLeagueFromServer(true);
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
    };
  }, [user, activeLeagueId, syncActiveLeagueFromServer]);

  const clearMarketNavTarget = useCallback(() => {
    setMarketNavTarget(null);
  }, []);

  const handleTabChange = useCallback((nextTab: TabId) => {
    if (nextTab === 'market') {
      setMarketNavTarget({ subTab: 'daily', nonce: Date.now() });
    } else {
      setMarketNavTarget(null);
    }
    setActiveTab(nextTab);
  }, []);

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
    confirmedLeaguesRef.current.clear();
    listenerDisconnectedRef.current = false;
    setCloudLeaguesLoaded(false);
    setUser(null);
    setLeagues([]);
    setActiveLeagueId('');
    setActiveTab('dashboard');
    setSyncToast(null);
  };

  const myClub = useMemo(() => {
    if (!activeLeague || !user) return null;
    return (
      activeLeague.clubs.find((c) => c.userId === user.uid) ??
      activeLeague.clubs.find((c) => !c.isBot) ??
      activeLeague.clubs[0] ??
      null
    );
  }, [activeLeague, user]);

  // Sync local read-state of Club Mailbox from localStorage (0 Firestore writes)
  useEffect(() => {
    if (!activeLeague?.id || !myClub?.id) {
      setReadMailIds(new Set());
      return;
    }
    setReadMailIds(loadReadMailIds(activeLeague.id, myClub.id));
  }, [activeLeague?.id, myClub?.id]);

  const handleMarkMailRead = useCallback(
    (ids: string[]) => {
      if (!activeLeague?.id || !myClub?.id || ids.length === 0) return;
      setReadMailIds((prev) => {
        let changed = false;
        const next = new Set(prev);
        for (const id of ids) {
          if (!next.has(id)) {
            next.add(id);
            changed = true;
          }
        }
        if (!changed) return prev;
        saveReadMailIds(activeLeague.id, myClub.id, next);
        return next;
      });
    },
    [activeLeague?.id, myClub?.id]
  );

  const unreadMailCount = useMemo(() => {
    const mail = myClub?.mailbox ?? [];
    if (mail.length === 0) return 0;
    return mail.filter((m) => !readMailIds.has(m.id)).length;
  }, [myClub?.mailbox, readMailIds]);

  // Anti-Spoiler preference & seen match IDs (100% localStorage, 0 Firestore writes)
  useEffect(() => {
    if (!user?.uid) {
      setSpoilerFreeEnabled(false);
      return;
    }
    setSpoilerFreeEnabled(loadSpoilerFreePreference(user.uid));
  }, [user?.uid]);

  useEffect(() => {
    if (!activeLeague?.id || !user?.uid) {
      setSeenMatchIds(new Set());
      return;
    }
    setSeenMatchIds(loadSeenMatchIds(activeLeague.id, user.uid, activeLeague.currentSeason));
  }, [activeLeague?.id, activeLeague?.currentSeason, user?.uid]);

  const handleMarkMatchesSeen = useCallback(
    (matchIds: string[]) => {
      const lg = activeLeagueRef.current;
      const uid = user?.uid;
      if (!lg || !uid || matchIds.length === 0) return;
      setSeenMatchIds((prev) => {
        let changed = false;
        const next = new Set(prev);
        for (const id of matchIds) {
          if (!next.has(id)) {
            next.add(id);
            changed = true;
          }
        }
        if (!changed) return prev;
        saveSeenMatchIds(lg.id, uid, lg.currentSeason, next);
        return next;
      });
    },
    [user?.uid]
  );

  const unseenFinishedMatches = useMemo(() => {
    if (!spoilerFreeEnabled || !activeLeague || !myClub) return [];
    return getUnseenFinishedClubMatches(activeLeague, myClub.id, seenMatchIds);
  }, [activeLeague, myClub, seenMatchIds, spoilerFreeEnabled]);

  const spoilerProtectedRounds = useMemo(
    () =>
      activeLeague && myClub
        ? getSpoilerProtectedRounds(activeLeague, myClub.id, spoilerFreeEnabled, seenMatchIds)
        : new Set<number>(),
    [activeLeague, myClub, seenMatchIds, spoilerFreeEnabled]
  );

  const handleToggleSpoilerFree = useCallback(() => {
    const uid = user?.uid;
    const lg = activeLeagueRef.current;
    if (!uid) return;
    setSpoilerFreeEnabled((prev) => {
      const next = !prev;
      saveSpoilerFreePreference(uid, next);
      // When enabling Anti-Spoiler, mark already-finished club matches in the current season as seen
      // so old results are not retroactively hidden.
      if (next && lg) {
        const club = lg.clubs.find((c) => c.userId === uid && !c.isBot);
        if (club) {
          const alreadyFinishedIds = lg.matches
            .filter(
              (m) =>
                m.season === lg.currentSeason &&
                m.status === 'finished' &&
                (m.homeClubId === club.id || m.awayClubId === club.id)
            )
            .map((m) => m.id);
          if (alreadyFinishedIds.length > 0) {
            setSeenMatchIds((prevSeen) => {
              const merged = new Set(prevSeen);
              for (const id of alreadyFinishedIds) merged.add(id);
              saveSeenMatchIds(lg.id, uid, lg.currentSeason, merged);
              return merged;
            });
          }
        }
      }
      return next;
    });
  }, [user?.uid]);

  const handleRevealAllSpoilers = useCallback(() => {
    if (unseenFinishedMatches.length === 0) return;
    handleMarkMatchesSeen(unseenFinishedMatches.map((m) => m.id));
  }, [handleMarkMatchesSeen, unseenFinishedMatches]);

  /**
   * Authoritative league state mutator:
   * - Demo mode: updates local state + localStorage.
   * - Cloud mode: runs an atomic Firestore transaction (`stateVersion` optimistic concurrency).
   *   - `strict_conflict` (global/admin actions): waits for server confirmation with button loading lock;
   *     aborts & syncs on conflict instead of overwriting.
   *   - `merge_retry` (concurrent individual actions): merges cleanly onto latest server state inside
   *     the transaction, rolling back immediately + showing an error toast if the DB write fails.
   */
  const mutateActiveLeague = useCallback(
    async (
      updater: (prev: LeagueState) => LeagueState,
      options?: MutateOptions
    ): Promise<boolean> => {
      const currentLeague = activeLeagueRef.current;
      if (!currentLeague || !user) return false;

      const conflictMode: MutationConflictMode = options?.conflictMode ?? 'merge_retry';
      const requireAdmin = options?.requireAdmin ?? false;
      const allowMemberInPreseason = options?.allowMemberInPreseason ?? false;
      const isSelfLeave = options?.isSelfLeave ?? false;
      const actionKey = options?.actionKey;
      const actionName = options?.actionName ?? actionKey ?? 'mutate_league';

      if (user.isDemo) {
        const rawNext = updater(currentLeague);
        const next = compactLeagueForStorage(rawNext);
        const versioned: LeagueState = {
          ...next,
          stateVersion: (currentLeague.stateVersion || 1) + 1,
        };
        if (currentLeague.status === 'active' && versioned.status === 'offseason') {
          const archive = buildSeasonArchive(rawNext, getTrustedNow(), currentLeague.players);
          saveDemoSeasonArchive(versioned.id, archive);
        }
        setLeagues((prevList) => {
          const updatedList = prevList.map((l) => (l.id === versioned.id ? versioned : l));
          saveDemoLeagues(updatedList);
          return updatedList;
        });
        return true;
      }

      if (requireAdmin && currentLeague.adminId !== user.uid) {
        showToast('error', 'Solo el administrador de la liga puede realizar esta acción.');
        return false;
      }

      if (actionKey && busyActionRef.current) {
        return false;
      }

      const expectedVersion = currentLeague.stateVersion || 1;
      const rollbackSnapshot =
        confirmedLeaguesRef.current.get(currentLeague.id) ?? currentLeague;

      if (actionKey) {
        busyActionRef.current = actionKey;
        setBusyAction(actionKey);
      }

      // Only apply optimistic UI preview for individual mergeable actions unless explicitly disabled
      // (e.g. Arcade Ready-Check can trigger a global market rotation / kickoff / settlement transition).
      const useOptimistic = options?.optimistic ?? conflictMode === 'merge_retry';
      if (useOptimistic) {
        const preview = updater(currentLeague);
        setLeagues((prevList) =>
          prevList.map((l) => (l.id === preview.id ? preview : l))
        );
      }

      try {
        const result = await commitCloudLeagueMutation({
          leagueId: currentLeague.id,
          currentUid: user.uid,
          expectedVersion,
          knownLocalClubs: currentLeague.clubs,
          conflictMode,
          requireAdmin,
          allowMemberInPreseason,
          isSelfLeave,
          actionName,
          updater,
        });

        if (result.ok && result.league) {
          const committed = result.league;
          confirmedLeaguesRef.current.set(committed.id, committed);
          setLeagues((prevList) =>
            prevList.map((l) => (l.id === committed.id ? committed : l))
          );
          return true;
        }

        if (result.conflict && result.league) {
          const fresh = result.league;
          confirmedLeaguesRef.current.set(fresh.id, fresh);
          setLeagues((prevList) =>
            prevList.map((l) => (l.id === fresh.id ? fresh : l))
          );
          showToast(
            'info',
            result.errorMessage ??
              'La liga se actualizó por otro mánager, estado sincronizado. Vuelve a intentarlo si es necesario.'
          );
          return false;
        }

        // Write failed: roll back immediately to last server-confirmed state & trigger fresh sync
        setLeagues((prevList) =>
          prevList.map((l) => (l.id === rollbackSnapshot.id ? rollbackSnapshot : l))
        );
        showToast(
          'error',
          result.errorMessage ??
            'Error al guardar en la base de datos. Se restauró el último estado confirmado.'
        );
        void syncActiveLeagueFromServer(true);
        return false;
      } finally {
        if (actionKey) {
          busyActionRef.current = null;
          setBusyAction(null);
        }
      }
    },
    [showToast, syncActiveLeagueFromServer, user]
  );

  // League modal handlers
  const handleCreateLeague = async (params: {
    leagueName: string;
    gameMode: LeagueGameMode;
    matchVisualMode: MatchVisualMode;
    leagueStructure: LeagueStructure;
    divisionSize: DivisionSize;
    humanStartDivision: HumanStartDivision;
    maxTeams: number;
    matchesPerDay: 1 | 2;
    matchHours: string[];
    marketSize: number;
    initialBudget: number;
    franchisePlayerEnabled: boolean;
    draftEnabled: boolean;
    draftFormat: DraftFormat;
    draftTurnDurationHours: DraftTurnDurationHours;
    postDraftMarketRotations: PostDraftMarketRotations;
    economyModules: LeagueEconomyModules;
    clubName: string;
    shortName: string;
    primaryColor: string;
    secondaryColor: string;
    crest: ClubCrestConfig;
  }) => {
    if (!user) return;
    const created = createNewLeagueLobby({
      ...params,
      adminId: user.uid,
      managerName: user.username,
    });
    if (user.isDemo) {
      setLeagues((prev) => {
        const next = [created, ...prev];
        saveDemoLeagues(next);
        return next;
      });
      setActiveLeagueId(created.id);
      return;
    }

    busyActionRef.current = 'create_league';
    setBusyAction('create_league');
    try {
      await createCloudLeague(created);
      confirmedLeaguesRef.current.set(created.id, created);
      setLeagues((prev) => [created, ...prev.filter((l) => l.id !== created.id)]);
      setActiveLeagueId(created.id);
      setShowLeagueModal(false);
    } catch (err) {
      console.error('Error creating cloud league:', err);
      showToast('error', 'No se pudo crear la liga en Firestore. Inténtalo de nuevo.');
    } finally {
      busyActionRef.current = null;
      setBusyAction(null);
    }
  };

  const handleChangeFranchisePlayerEnabled = useCallback(
    (enabled: boolean) => {
      const lg = activeLeagueRef.current;
      if (!lg || lg.status !== 'lobby' || lg.currentSeason !== 1) return;
      void mutateActiveLeague((cur) => setLeagueFranchisePlayerEnabled(cur, enabled), {
        conflictMode: 'strict_conflict',
        requireAdmin: true,
        actionKey: 'toggle_franchise_option',
        actionName: 'toggle_franchise_option',
      });
    },
    [mutateActiveLeague]
  );

  const handleChangeDraftSettings = useCallback(
    (patch: {
      draftEnabled?: boolean;
      draftFormat?: DraftFormat;
      draftTurnDurationHours?: DraftTurnDurationHours;
      postDraftMarketRotations?: PostDraftMarketRotations;
    }) => {
      const lg = activeLeagueRef.current;
      if (!lg || lg.status === 'active' || lg.draftState || lg.preseasonMarketState) return;
      void mutateActiveLeague((cur) => setLeagueDraftSettings(cur, patch), {
        conflictMode: 'strict_conflict',
        requireAdmin: true,
        actionKey: 'update_draft_settings',
        actionName: 'update_draft_settings',
      });
    },
    [mutateActiveLeague]
  );

  const handleSubmitDraftTurn = useCallback(
    (prospectIds: string[], passAndTakeCash = false) => {
      const lg = activeLeagueRef.current;
      const uid = user?.uid;
      if (!lg || !uid || !lg.draftState) return;
      const myClubObj = lg.clubs.find((c) => c.userId === uid && !c.isBot);
      if (!myClubObj) return;
      void (async () => {
        const ok = await mutateActiveLeague(
          (cur) =>
            submitDraftTurn(cur, myClubObj.id, prospectIds, {
              passAndTakeCash,
              nowMs: getTrustedNow(),
            }),
          {
            conflictMode: 'strict_conflict',
            allowMemberInPreseason: true,
            optimistic: false,
            actionKey: 'submit_draft_turn',
            actionName: 'submit_draft_turn',
          }
        );
        if (ok) {
          const latest = activeLeagueRef.current;
          if (!latest?.draftState) {
            setShowDraftRoom(false);
            showToast('info', '¡Draft completado! Revisa el Acta del Draft en tu Correo del Club.');
          } else {
            showToast('info', 'Pick confirmado en la Sala del Draft.');
          }
        }
      })();
    },
    [mutateActiveLeague, showToast, user?.uid]
  );

  const handleSaveDraftQueue = useCallback(
    (prospectIds: string[], strategy: DraftAutoPickStrategy) => {
      const lg = activeLeagueRef.current;
      const uid = user?.uid;
      if (!lg || !uid || !lg.draftState) return;
      const myClubObj = lg.clubs.find((c) => c.userId === uid && !c.isBot);
      if (!myClubObj) return;
      void mutateActiveLeague(
        (cur) => saveDraftPriorityQueue(cur, myClubObj.id, prospectIds, strategy),
        {
          conflictMode: 'merge_retry',
          allowMemberInPreseason: true,
          actionName: 'save_draft_queue',
        }
      );
    },
    [mutateActiveLeague, user?.uid]
  );

  const handleForceDraftAutoPick = useCallback(() => {
    const lg = activeLeagueRef.current;
    const uid = user?.uid;
    if (!lg || !uid || !lg.draftState) return;
    void (async () => {
      const ok = await mutateActiveLeague(
        (cur) => forceAdminDraftAutoPick(cur, user.isDemo ? cur.adminId : uid, getTrustedNow()),
        {
          conflictMode: 'strict_conflict',
          requireAdmin: true,
          optimistic: false,
          actionKey: 'force_draft_autopick',
          actionName: 'force_draft_autopick',
        }
      );
      if (ok && !activeLeagueRef.current?.draftState) {
        setShowDraftRoom(false);
        showToast('info', 'Auto-pick aplicado y Draft finalizado.');
      }
    })();
  }, [mutateActiveLeague, showToast, user?.isDemo, user?.uid]);

  const handleTogglePostDraftReady = useCallback(() => {
    const lg = activeLeagueRef.current;
    const uid = user?.uid;
    if (!lg || !uid || !lg.preseasonMarketState) return;
    const myClubObj = lg.clubs.find((c) => c.userId === uid && !c.isBot);
    if (!myClubObj) return;
    void mutateActiveLeague(
      (cur) => togglePostDraftMarketReady(cur, myClubObj.id),
      {
        conflictMode: 'merge_retry',
        allowMemberInPreseason: true,
        actionKey: 'toggle_postdraft_ready',
        actionName: 'toggle_postdraft_ready',
      }
    );
  }, [mutateActiveLeague, user?.uid]);

  const handleAdminClosePostDraftRotation = useCallback(() => {
    const lg = activeLeagueRef.current;
    if (!lg || !lg.preseasonMarketState) return;
    void (async () => {
      const ok = await mutateActiveLeague(
        (cur) => closePostDraftMarketRotation(cur, true),
        {
          conflictMode: 'strict_conflict',
          requireAdmin: true,
          actionKey: 'close_postdraft_rotation',
          actionName: 'close_postdraft_rotation',
        }
      );
      if (ok) {
        showToast('info', 'Rotación de Mercado Post-Draft cerrada.');
      }
    })();
  }, [mutateActiveLeague, showToast]);

  const handleStartDemoDraft = useCallback(() => {
    if (!user?.isDemo) return;
    void (async () => {
      const ok = await mutateActiveLeague((cur) => startDemoDraftNow(cur), {
        actionKey: 'start_demo_draft',
        actionName: 'start_demo_draft',
      });
      if (ok) {
        setShowDraftRoom(true);
      }
    })();
  }, [mutateActiveLeague, user?.isDemo]);

  const handleSimulateDemoSeason = useCallback(() => {
    if (!user?.isDemo) return;
    void (async () => {
      let simulatedChamp = '';
      let openedDraft = false;
      const ok = await mutateActiveLeague(
        (cur) => {
          const next = simulateRemainingDemoSeason(cur);
          simulatedChamp = next.champions[0]?.clubName ?? '';
          openedDraft = Boolean(next.draftState?.status === 'active');
          return next;
        },
        {
          actionKey: 'simulate_demo_season',
          actionName: 'simulate_demo_season',
        }
      );
      if (ok) {
        if (openedDraft) {
          setShowDraftRoom(true);
          showToast(
            'info',
            simulatedChamp
              ? `Temporada simulada (Campeón: ${simulatedChamp}). ¡Sala del Draft abierta!`
              : 'Temporada simulada. ¡Sala del Draft abierta!'
          );
        } else {
          showToast('info', 'Temporada simulada hasta pretemporada.');
        }
      }
    })();
  }, [mutateActiveLeague, showToast, user?.isDemo]);

  // Staggered, idempotent expiration check using trusted server-offset clock (anti-cheat & anti-write-storm)
  const activeDraftId = activeLeague?.id ?? null;
  const activeDraftStatus = activeLeague?.draftState?.status ?? null;
  const activeDraftClubId = activeLeague?.draftState?.activeClubId ?? null;
  const activeDraftDeadline = activeLeague?.draftState?.turnDeadline ?? null;
  const isDraftExpiredNow = Boolean(
    activeDraftStatus === 'active' &&
      activeDraftDeadline !== null &&
      nowMs >= activeDraftDeadline
  );

  useEffect(() => {
    if (
      !activeDraftId ||
      !isDraftExpiredNow ||
      !activeDraftClubId ||
      activeDraftDeadline === null ||
      !user
    ) {
      if (!isDraftExpiredNow) {
        draftExpiryTriggeredRef.current = null;
      }
      return;
    }

    const key = `${activeDraftId}_${activeDraftClubId}_${activeDraftDeadline}`;
    if (draftExpiryTriggeredRef.current === key || draftExpiryInFlightRef.current) return;

    const currentLg = activeLeagueRef.current;
    const activeClubObj = currentLg?.clubs.find((c) => c.id === activeDraftClubId);
    const isOwnerOrAdmin =
      Boolean(currentLg && currentLg.adminId === user.uid) ||
      activeClubObj?.userId === user.uid;

    // Staggered jitter: ~500 ms for turn owner / admin, 1.8s–4.5s for spectators (cancelled on onSnapshot update)
    const delayMs = user.isDemo
      ? 150
      : isOwnerOrAdmin
        ? 500
        : 1800 + Math.floor(Math.random() * 2700);

    const timerId = window.setTimeout(() => {
      const latest = activeLeagueRef.current;
      const latestDraft = latest?.draftState;
      if (
        !latest ||
        latest.id !== activeDraftId ||
        !latestDraft ||
        latestDraft.status !== 'active' ||
        latestDraft.activeClubId !== activeDraftClubId ||
        latestDraft.turnDeadline !== activeDraftDeadline
      ) {
        return;
      }
      const trustedNow = getTrustedNow();
      if (trustedNow < latestDraft.turnDeadline) return;
      if (draftExpiryTriggeredRef.current === key || draftExpiryInFlightRef.current) return;

      draftExpiryTriggeredRef.current = key;
      draftExpiryInFlightRef.current = true;
      void mutateActiveLeague(
        (cur) => advanceExpiredDraftTurn(cur, getTrustedNow(), activeDraftClubId),
        {
          conflictMode: 'merge_retry',
          allowMemberInPreseason: true,
          optimistic: false,
          actionName: 'advance_expired_draft_turn',
        }
      ).finally(() => {
        draftExpiryInFlightRef.current = false;
      });
    }, delayMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [
    activeDraftClubId,
    activeDraftDeadline,
    activeDraftId,
    isDraftExpiredNow,
    mutateActiveLeague,
    user,
  ]);

  // Close Draft Room automatically if Draft finishes on server
  useEffect(() => {
    if (showDraftRoom && !activeLeague?.draftState) {
      setShowDraftRoom(false);
    }
  }, [activeLeague?.draftState, showDraftRoom]);

  // Silently preload 2.5D stadium & pre-indexed sprite masks on idle when inside a 2.5D league
  // so opening Match Center after clicking "Listo" paints frame 0 immediately (< 15 ms, zero black void)
  const activeVisualMode = activeLeague ? getMatchVisualMode(activeLeague) : null;
  useEffect(() => {
    if (activeVisualMode !== '25d') return;
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const idleId = w.requestIdleCallback(() => preloadMatchVisualAssets(), { timeout: 2500 });
      return () => {
        w.cancelIdleCallback?.(idleId);
      };
    }
    const timerId = window.setTimeout(() => preloadMatchVisualAssets(), 1000);
    return () => window.clearTimeout(timerId);
  }, [activeVisualMode]);

  const handleChangeEconomyModules = useCallback(
    (patch: Partial<LeagueEconomyModules>) => {
      const lg = activeLeagueRef.current;
      if (!lg || lg.status !== 'lobby' || lg.currentSeason !== 1) return;
      void mutateActiveLeague((cur) => setLeagueEconomyModules(cur, patch), {
        conflictMode: 'strict_conflict',
        requireAdmin: true,
        actionKey: 'toggle_economy_modules',
        actionName: 'toggle_economy_modules',
      });
    },
    [mutateActiveLeague]
  );

  const handleSignDynamicSponsor = useCallback(
    (sponsorId: string) => {
      const lg = activeLeagueRef.current;
      const uid = user?.uid;
      if (!lg || !uid) return;
      const myClubObj = lg.clubs.find((c) => c.userId === uid && !c.isBot);
      if (!myClubObj) return;
      void (async () => {
        let changed = false;
        const committed = await mutateActiveLeague(
          (cur) => {
            const next = signDynamicSponsor(cur, myClubObj.id, sponsorId);
            changed = next !== cur;
            return next;
          },
          { conflictMode: 'merge_retry', actionKey: 'sign_dynamic_sponsor', actionName: 'sign_dynamic_sponsor' }
        );
        if (committed && changed) {
          showToast('info', 'Contrato de patrocinador firmado.');
        }
      })();
    },
    [mutateActiveLeague, showToast, user?.uid]
  );

  const handleTerminateDynamicSponsor = useCallback(
    (sponsorId: string) => {
      const lg = activeLeagueRef.current;
      const uid = user?.uid;
      if (!lg || !uid) return;
      const myClubObj = lg.clubs.find((c) => c.userId === uid && !c.isBot);
      if (!myClubObj) return;
      void (async () => {
        let changed = false;
        const committed = await mutateActiveLeague(
          (cur) => {
            const next = terminateDynamicSponsor(cur, myClubObj.id, sponsorId);
            changed = next !== cur;
            return next;
          },
          { conflictMode: 'merge_retry', actionKey: 'terminate_sponsor', actionName: 'terminate_sponsor' }
        );
        if (committed && changed) {
          showToast('info', 'Patrocinador rescindido (cláusula abonada).');
        }
      })();
    },
    [mutateActiveLeague, showToast, user?.uid]
  );

  const handleUpgradeStaff = useCallback(
    (role: StaffRole) => {
      const lg = activeLeagueRef.current;
      const uid = user?.uid;
      if (!lg || !uid) return;
      const myClubObj = lg.clubs.find((c) => c.userId === uid && !c.isBot);
      if (!myClubObj) return;
      void (async () => {
        let changed = false;
        const committed = await mutateActiveLeague(
          (cur) => {
            const next = upgradeClubStaff(cur, myClubObj.id, role);
            changed = next !== cur;
            return next;
          },
          { conflictMode: 'merge_retry', actionKey: 'upgrade_staff', actionName: 'upgrade_staff' }
        );
        if (committed && changed) {
          showToast('info', 'Mejora de cuerpo técnico completada.');
        }
      })();
    },
    [mutateActiveLeague, showToast, user?.uid]
  );

  const handleChooseYouthTrial = useCallback(
    (candidateId: string) => {
      const lg = activeLeagueRef.current;
      const uid = user?.uid;
      if (!lg || !uid) return;
      const myClubObj = lg.clubs.find((c) => c.userId === uid && !c.isBot);
      if (!myClubObj) return;
      const chosenCand = myClubObj.youthTrial?.candidates.find((c) => c.id === candidateId);
      void (async () => {
        let changed = false;
        const committed = await mutateActiveLeague(
          (cur) => {
            const next = chooseYouthTrialPlayer(cur, myClubObj.id, candidateId);
            changed = next !== cur;
            return next;
          },
          { conflictMode: 'merge_retry', actionKey: 'choose_youth_trial', actionName: 'choose_youth_trial' }
        );
        if (committed && changed) {
          showToast('info', `${chosenCand?.name ?? 'Juvenil'} asciende al primer equipo.`);
        }
      })();
    },
    [mutateActiveLeague, showToast, user?.uid]
  );

  const handleSignPrivateScout = useCallback(() => {
    const lg = activeLeagueRef.current;
    const uid = user?.uid;
    if (!lg || !uid) return;
    const myClubObj = lg.clubs.find((c) => c.userId === uid && !c.isBot);
    if (!myClubObj) return;
    const targetName = myClubObj.scoutPrivateOffer?.player.name;
    void (async () => {
      let changed = false;
      const committed = await mutateActiveLeague(
        (cur) => {
          const next = signPrivateScoutPlayer(cur, myClubObj.id);
          changed = next !== cur;
          return next;
        },
        { conflictMode: 'merge_retry', actionKey: 'sign_private_scout', actionName: 'sign_private_scout' }
      );
      if (committed && changed) {
        showToast('info', `Fichaje exclusivo cerrado: ${targetName ?? 'Jugador'} se une a tu club.`);
      }
    })();
  }, [mutateActiveLeague, showToast, user?.uid]);

  const handleTakeLoan = useCallback(
    (bankId: BankId, principal: number) => {
      const lg = activeLeagueRef.current;
      const uid = user?.uid;
      if (!lg || !uid) return;
      const myClubObj = lg.clubs.find((c) => c.userId === uid && !c.isBot);
      if (!myClubObj) return;
      void (async () => {
        let changed = false;
        const committed = await mutateActiveLeague(
          (cur) => {
            const next = takeBankLoan(cur, myClubObj.id, bankId, principal);
            changed = next !== cur;
            return next;
          },
          { conflictMode: 'merge_retry', actionKey: 'take_loan', actionName: 'take_loan' }
        );
        if (committed && changed) {
          showToast('info', `Crédito de ${formatExactMoney(principal)} ingresado en tu caja.`);
        }
      })();
    },
    [mutateActiveLeague, showToast, user?.uid]
  );

  const handleRepayLoanEarly = useCallback(() => {
    const lg = activeLeagueRef.current;
    const uid = user?.uid;
    if (!lg || !uid) return;
    const myClubObj = lg.clubs.find((c) => c.userId === uid && !c.isBot);
    if (!myClubObj) return;
    void (async () => {
      let changed = false;
      const committed = await mutateActiveLeague(
        (cur) => {
          const next = repayBankLoanEarly(cur, myClubObj.id);
          changed = next !== cur;
          return next;
        },
        { conflictMode: 'merge_retry', actionKey: 'repay_loan', actionName: 'repay_loan' }
      );
      if (committed && changed) {
        showToast('info', 'Crédito bancario amortizado anticipadamente.');
      }
    })();
  }, [mutateActiveLeague, showToast, user?.uid]);

  const handleResolveDilemma = useCallback(
    (mailId: string, optionId: string) => {
      const lg = activeLeagueRef.current;
      const uid = user?.uid;
      if (!lg || !uid) return;
      const myClubObj = lg.clubs.find((c) => c.userId === uid && !c.isBot);
      if (!myClubObj) return;
      void (async () => {
        let errorMsg: string | undefined;
        let summaryMsg: string | undefined;
        let okRes = false;
        const committed = await mutateActiveLeague(
          (cur) => {
            const res = resolveClubDilemma(cur, myClubObj.id, mailId, optionId);
            okRes = res.ok;
            errorMsg = res.errorMessage;
            summaryMsg = res.summary;
            return res.ok ? res.league : cur;
          },
          { conflictMode: 'merge_retry', actionKey: 'resolve_dilemma', actionName: 'resolve_dilemma' }
        );
        if (committed && okRes) {
          showToast('info', summaryMsg ?? 'Decisión registrada.');
        } else if (errorMsg) {
          showToast('error', errorMsg);
        }
      })();
    },
    [mutateActiveLeague, showToast, user?.uid]
  );

  // Demo-only testing triggers for the new Economy / Club / Dilemma systems
  const handleDemoTriggerDilemma = useCallback(() => {
    if (!user?.isDemo) return;
    const lg = activeLeagueRef.current;
    if (!lg) return;
    const myClubObj = lg.clubs.find((c) => c.userId === user.uid && !c.isBot);
    if (!myClubObj) return;
    void (async () => {
      let changed = false;
      await mutateActiveLeague((cur) => {
        const next = triggerDemoDilemma(cur, myClubObj.id);
        changed = next !== cur;
        return next;
      });
      if (changed) {
        showToast('info', '¡Nuevo dilema recibido en el Correo del Club!');
        setShowMailboxModal(true);
      } else {
        showToast('info', 'No había dilemas elegibles disponibles para las condiciones actuales.');
      }
    })();
  }, [mutateActiveLeague, showToast, user?.isDemo, user?.uid]);

  const handleDemoTriggerYouthTrial = useCallback(() => {
    if (!user?.isDemo) return;
    const lg = activeLeagueRef.current;
    if (!lg) return;
    const myClubObj = lg.clubs.find((c) => c.userId === user.uid && !c.isBot);
    if (!myClubObj) return;
    void (async () => {
      await mutateActiveLeague((cur) => triggerDemoYouthTrial(cur, myClubObj.id));
      showToast('info', 'Prueba del Equipo B generada (elige 1 de 3 juveniles).');
    })();
  }, [mutateActiveLeague, showToast, user?.isDemo, user?.uid]);

  const handleDemoTriggerPrivateScout = useCallback(() => {
    if (!user?.isDemo) return;
    const lg = activeLeagueRef.current;
    if (!lg) return;
    const myClubObj = lg.clubs.find((c) => c.userId === user.uid && !c.isBot);
    if (!myClubObj) return;
    void (async () => {
      await mutateActiveLeague((cur) => triggerDemoScoutPrivateOffer(cur, myClubObj.id));
      showToast('info', 'Agenda Privada del Ojeador Jefe activada.');
    })();
  }, [mutateActiveLeague, showToast, user?.isDemo, user?.uid]);

  const handleOpenPendingPack = useCallback(
    (packId: string) => {
      const lg = activeLeagueRef.current;
      const uid = user?.uid;
      if (!lg || !uid) return;
      const myClubObj = lg.clubs.find((c) => c.userId === uid && !c.isBot);
      if (!myClubObj) return;
      warmupPackAudio();

      void (async () => {
        let openedResult: { pack: PendingPack; rewards: PackRewardItem[] } | null = null;
        const ok = await mutateActiveLeague(
          (cur) => {
            const res = openPendingClubPack(cur, myClubObj.id, packId);
            if (res.pack && res.rewards.length > 0) {
              openedResult = { pack: res.pack, rewards: res.rewards };
            } else {
              openedResult = null;
            }
            return res.league;
          },
          {
            conflictMode: 'merge_retry',
            allowMemberInPreseason: true,
            actionKey: 'open_pack',
            actionName: 'open_pack',
          }
        );
        if (ok && openedResult) {
          setShowMailboxModal(false);
          setActivePackOpening(openedResult);
        }
      })();
    },
    [mutateActiveLeague, user?.uid]
  );

  // Post-Match 1-of-3 Consumable Pack opening (strict anti-reroll):
  // - If revealedChoices already persisted -> 0 Firestore writes, open choice screen immediately.
  // - Otherwise -> 1 atomic write persisting the 3 distinct cards, then play agile ~1.0s opening.
  const handleOpenConsumablePack = useCallback(
    (packId: string) => {
      const lg = activeLeagueRef.current;
      const uid = user?.uid;
      if (!lg || !uid) return;
      const myClubObj = lg.clubs.find((c) => c.userId === uid && !c.isBot);
      if (!myClubObj) return;
      const existingPack = (myClubObj.pendingConsumablePacks ?? []).find((pk) => pk.id === packId);
      if (!existingPack) return;

      warmupPackAudio();

      if (
        Array.isArray(existingPack.revealedChoices) &&
        existingPack.revealedChoices.length === 3
      ) {
        setShowMailboxModal(false);
        setActiveConsumablePackOpening({ packId, skipAnimation: true });
        return;
      }

      void (async () => {
        let revealedOk = false;
        const ok = await mutateActiveLeague(
          (cur) => {
            const res = revealPendingConsumablePack(cur, myClubObj.id, packId);
            revealedOk = Boolean(res.pack && res.pack.revealedChoices?.length === 3);
            return res.league;
          },
          {
            conflictMode: 'merge_retry',
            allowMemberInPreseason: true,
            actionKey: 'open_consumable_pack',
            actionName: 'open_consumable_pack',
          }
        );
        if (ok && revealedOk) {
          setShowMailboxModal(false);
          setActiveConsumablePackOpening({ packId, skipAnimation: false });
        }
      })();
    },
    [mutateActiveLeague, user?.uid]
  );

  const handleConfirmConsumablePackChoice = useCallback(
    async (choiceId: string | null, replaceConsumableId?: string): Promise<boolean> => {
      const lg = activeLeagueRef.current;
      const uid = user?.uid;
      const openState = activeConsumablePackOpening;
      if (!lg || !uid || !openState) return false;
      const myClubObj = lg.clubs.find((c) => c.userId === uid && !c.isBot);
      if (!myClubObj) return false;

      let errorMsg: string | undefined;
      let claimOk = false;
      const ok = await mutateActiveLeague(
        (cur) => {
          const res = claimConsumablePackChoice(
            cur,
            myClubObj.id,
            openState.packId,
            choiceId,
            replaceConsumableId
          );
          claimOk = res.ok;
          errorMsg = res.errorMessage;
          return res.ok ? res.league : cur;
        },
        {
          conflictMode: 'merge_retry',
          allowMemberInPreseason: true,
          actionKey: 'claim_consumable_pack',
          actionName: 'claim_consumable_pack',
        }
      );

      if (ok && claimOk) {
        setActiveConsumablePackOpening(null);
        showToast(
          'info',
          choiceId === null
            ? 'Has descartado las 3 cartas del sobre.'
            : replaceConsumableId
              ? 'Consumible sustituido y guardado en tu Taquilla.'
              : 'Consumible guardado en tu Taquilla.'
        );
        return true;
      }
      if (errorMsg) {
        showToast('error', errorMsg);
      }
      return false;
    },
    [activeConsumablePackOpening, mutateActiveLeague, showToast, user?.uid]
  );

  const handleApplyConsumable = useCallback(
    async (
      consumableId: string,
      target?: { playerId?: string; targetPosition?: Position }
    ): Promise<boolean> => {
      const lg = activeLeagueRef.current;
      const uid = user?.uid;
      if (!lg || !uid) return false;
      if (isClassicLiveLocked(lg, getTrustedNow(), Boolean(user?.isDemo))) {
        showToast('info', 'Partido en curso · Cambios bloqueados hasta el final.');
        return false;
      }
      const myClubObj = lg.clubs.find((c) => c.userId === uid && !c.isBot);
      if (!myClubObj) return false;

      let summaryMsg: string | undefined;
      let errorMsg: string | undefined;
      let appliedOk = false;
      const ok = await mutateActiveLeague(
        (cur) => {
          const res = applyClubConsumable(cur, myClubObj.id, consumableId, target);
          appliedOk = res.ok;
          summaryMsg = res.summary;
          errorMsg = res.errorMessage;
          return res.ok ? res.league : cur;
        },
        {
          conflictMode: 'merge_retry',
          allowMemberInPreseason: true,
          actionKey: 'apply_consumable',
          actionName: 'apply_consumable',
        }
      );

      if (ok && appliedOk) {
        showToast('info', summaryMsg ?? 'Consumible aplicado correctamente.');
        return true;
      }
      if (errorMsg) {
        showToast('error', errorMsg);
      }
      return false;
    },
    [mutateActiveLeague, showToast, user?.uid]
  );

  const handleDiscardConsumable = useCallback(
    async (consumableId: string): Promise<boolean> => {
      const lg = activeLeagueRef.current;
      const uid = user?.uid;
      if (!lg || !uid) return false;
      if (isClassicLiveLocked(lg, getTrustedNow(), Boolean(user?.isDemo))) {
        showToast('info', 'Partido en curso · Cambios bloqueados hasta el final.');
        return false;
      }
      const myClubObj = lg.clubs.find((c) => c.userId === uid && !c.isBot);
      if (!myClubObj) return false;

      const ok = await mutateActiveLeague(
        (cur) => discardClubConsumable(cur, myClubObj.id, consumableId).league,
        {
          conflictMode: 'merge_retry',
          allowMemberInPreseason: true,
          actionKey: 'discard_consumable',
          actionName: 'discard_consumable',
        }
      );
      if (ok) {
        showToast('info', 'Consumible descartado de tu Taquilla.');
      }
      return ok;
    },
    [mutateActiveLeague, showToast, user?.uid]
  );

  // TODO: Quitar handler temporal de pruebas de sobres en Modo Demo cuando termine la QA
  const handleDemoOpenPack = useCallback(
    (packType: PackType, forceDiamond = false) => {
      if (!user?.isDemo) return;
      const lg = activeLeagueRef.current;
      const uid = user.uid;
      if (!lg || !uid) return;
      const myClubObj = lg.clubs.find((c) => c.userId === uid && !c.isBot);
      if (!myClubObj) return;
      warmupPackAudio();

      const stamp = Date.now();
      let packId = `demo_pk_${packType}_${stamp}_${Math.floor(Math.random() * 9999)}`;
      if (forceDiamond) {
        for (let attempt = 0; attempt < 80; attempt++) {
          const candidateId = `demo_pk_dia_${stamp}_${attempt}`;
          const preview = generatePackRewardPlayer(
            myClubObj.id,
            packType,
            `${lg.id}_${myClubObj.id}_${candidateId}`
          );
          if (preview.tier === 'diamond') {
            packId = candidateId;
            break;
          }
        }
      }

      const demoPack: PendingPack = {
        id: packId,
        type: packType,
        source:
          packType === 'franchise'
            ? 'franchise_start'
            : packType === 'legendary'
            ? 'season_champion'
            : 'season_podium',
        season: lg.currentSeason,
        label: forceDiamond
          ? 'Prueba Demo · Walkout Diamante'
          : packType === 'franchise'
          ? 'Prueba Demo · Jugador Insignia'
          : 'Prueba Demo · Apertura de Sobre',
        createdAt: stamp,
      };

      void (async () => {
        let openedResult: { pack: PendingPack; rewards: PackRewardItem[] } | null = null;
        const ok = await mutateActiveLeague(
          (cur) => {
            const withDemoPack: LeagueState = {
              ...cur,
              clubs: cur.clubs.map((c) =>
                c.id === myClubObj.id
                  ? { ...c, pendingPacks: [demoPack, ...(c.pendingPacks ?? [])] }
                  : c
              ),
            };
            const res = openPendingClubPack(withDemoPack, myClubObj.id, demoPack.id);
            if (res.pack && res.rewards.length > 0) {
              openedResult = { pack: res.pack, rewards: res.rewards };
            } else {
              openedResult = null;
            }
            return res.league;
          },
          {
            conflictMode: 'merge_retry',
            allowMemberInPreseason: true,
            actionKey: 'open_pack',
            actionName: 'demo_open_pack',
          }
        );
        if (ok && openedResult) {
          setShowMailboxModal(false);
          setActivePackOpening(openedResult);
        }
      })();
    },
    [mutateActiveLeague, user?.isDemo, user?.uid]
  );

  const handleResetDemoLeague = () => {
    if (!user || !user.isDemo) return;
    clearAllDemoSeasonArchives();
    const fresh = createDemoLeagueState(user.uid, user.username);
    saveDemoLeagues([fresh]);
    setLeagues([fresh]);
    setActiveLeagueId(fresh.id);
  };

  const removeLeagueFromLocalState = useCallback(
    (leagueId: string) => {
      confirmedLeaguesRef.current.delete(leagueId);
      setLeagues((prev) => {
        const remaining = prev.filter((l) => l.id !== leagueId);
        if (user?.isDemo) {
          saveDemoLeagues(remaining);
        }
        setActiveLeagueId((curId) => (curId === leagueId ? remaining[0]?.id ?? '' : curId));
        return remaining;
      });
    },
    [user?.isDemo]
  );

  const handleUpdateClubIdentity = async (updates: {
    clubName: string;
    shortName: string;
    primaryColor: string;
    secondaryColor: string;
    crest: ClubCrestConfig;
  }): Promise<boolean> => {
    const lg = activeLeagueRef.current;
    if (!user || !lg) return false;
    if (lg.status === 'active') {
      showToast('error', 'Solo puedes personalizar tu club en pretemporada o entre temporadas.');
      return false;
    }
    const ok = await mutateActiveLeague((cur) => updateClubIdentity(cur, user.uid, updates), {
      conflictMode: 'merge_retry',
      allowMemberInPreseason: true,
      actionKey: 'update_club_identity',
      actionName: 'update_club_identity',
    });
    if (ok) {
      showToast('info', `Identidad de "${updates.clubName}" actualizada.`);
    }
    return ok;
  };

  const handleTransferAdmin = async (targetClubId: string): Promise<boolean> => {
    const lg = activeLeagueRef.current;
    if (!user || !lg) return false;
    const targetClub = lg.clubs.find((c) => c.id === targetClubId);
    const ok = await mutateActiveLeague((cur) => transferLeagueAdmin(cur, user.uid, targetClubId), {
      conflictMode: 'strict_conflict',
      requireAdmin: true,
      actionKey: 'transfer_admin',
      actionName: 'transfer_admin',
    });
    if (ok && targetClub) {
      showToast(
        'info',
        `Administración transferida a ${targetClub.managerName} (${targetClub.clubName}).`
      );
    }
    return ok;
  };

  const handleDeleteLeague = async (): Promise<boolean> => {
    const lg = activeLeagueRef.current;
    if (!user || !lg) return false;

    if (user.isDemo) {
      clearLeagueSeasonArchiveCache(lg.id, true);
      removeLeagueFromLocalState(lg.id);
      showToast('info', `Liga "${lg.name}" eliminada.`);
      return true;
    }

    if (lg.adminId !== user.uid) {
      showToast('error', 'Solo el administrador de la liga puede eliminarla.');
      return false;
    }

    if (busyActionRef.current) return false;
    busyActionRef.current = 'delete_league';
    setBusyAction('delete_league');
    try {
      const pendingUids = lg.clubs
        .filter((c) => c.status === 'pending' && c.userId)
        .map((c) => c.userId!);
      const res = await deleteCloudLeague(lg.id, lg.inviteCode, pendingUids, lg.currentSeason);
      if (!res.ok) {
        showToast('error', res.errorMessage ?? 'No se pudo eliminar la liga.');
        return false;
      }
      removeLeagueFromLocalState(lg.id);
      showToast('info', `Liga "${lg.name}" eliminada de forma permanente.`);
      return true;
    } finally {
      busyActionRef.current = null;
      setBusyAction(null);
    }
  };

  const handleLeaveLeague = async (transferAdminToClubId?: string): Promise<boolean> => {
    const lg = activeLeagueRef.current;
    if (!user || !lg) return false;

    const preview = leaveLeague(lg, user.uid, transferAdminToClubId);
    if (!preview.changed) {
      showToast('error', 'No se pudo completar la salida de la liga.');
      return false;
    }

    // 0-human safeguard: permanently delete league when last human leaves
    if (preview.shouldDeleteLeague) {
      return handleDeleteLeague();
    }

    if (user.isDemo) {
      removeLeagueFromLocalState(lg.id);
      showToast('info', `Has salido de "${lg.name}".`);
      return true;
    }

    // Pending request cancellation
    if (preview.wasPending) {
      if (busyActionRef.current) return false;
      busyActionRef.current = 'leave_league';
      setBusyAction('leave_league');
      try {
        const res = await cancelPendingCloudJoinRequest(lg.id, user.uid);
        if (!res.ok) {
          showToast('error', res.errorMessage ?? 'No se pudo cancelar tu solicitud.');
          return false;
        }
        removeLeagueFromLocalState(lg.id);
        showToast('info', `Solicitud cancelada en "${lg.name}".`);
        return true;
      } finally {
        busyActionRef.current = null;
        setBusyAction(null);
      }
    }

    const isCurrentAdmin = lg.adminId === user.uid;
    const ok = await mutateActiveLeague(
      (cur) => leaveLeague(cur, user.uid, transferAdminToClubId).league,
      {
        conflictMode: isCurrentAdmin ? 'strict_conflict' : 'merge_retry',
        requireAdmin: isCurrentAdmin,
        isSelfLeave: !isCurrentAdmin,
        actionKey: 'leave_league',
        actionName: isCurrentAdmin ? 'admin_transfer_and_leave' : 'member_leave_league',
      }
    );
    if (ok) {
      removeLeagueFromLocalState(lg.id);
      showToast(
        'info',
        preview.convertedToBot
          ? `Has salido de "${lg.name}". Tu club pasó a ser controlado por un Bot IA.`
          : `Has salido de "${lg.name}".`
      );
    }
    return ok;
  };

  const handleJoinByCode = async (
    code: string,
    clubName: string,
    primaryColor: string,
    secondaryColor: string,
    options?: {
      shortName?: string;
      crest?: ClubCrestConfig;
    }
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
        secondaryColor,
        options
      );
      setLeagues((prev) => {
        const next = prev.map((l) => (l.id === updated.id ? updated : l));
        saveDemoLeagues(next);
        return next;
      });
      return `Solicitud enviada a "${found.name}".`;
    }
    try {
      const res = await lookupAndJoinCloudLeague(code, user, {
        clubName,
        shortName: options?.shortName,
        primaryColor,
        secondaryColor,
        crest: options?.crest,
      });
      return res.message;
    } catch (err) {
      console.error('Error joining cloud league by code:', err);
      return 'No se pudo enviar la solicitud a la liga. Comprueba el código e inténtalo de nuevo.';
    }
  };

  // Arcade Mode, Classic Real-Clock Window & Dynamic Club Tab visibility
  const isArcade = Boolean(activeLeague && isArcadeLeague(activeLeague));
  const classicWindow = useMemo(
    () => (activeLeague ? getClassicRoundWindow(activeLeague, nowMs) : null),
    [activeLeague, nowMs]
  );
  const classicLiveLocked = useMemo(
    () =>
      Boolean(
        activeLeague && isClassicLiveLocked(activeLeague, nowMs, Boolean(user?.isDemo))
      ),
    [activeLeague, nowMs, user?.isDemo]
  );

  // Close active training minigame immediately if Classic live kickoff locks edits
  useEffect(() => {
    if (classicLiveLocked && activeMinigame) {
      setActiveMinigame(null);
      showToast('info', 'Partido en curso · Entrenamientos bloqueados hasta el final.');
    }
  }, [activeMinigame, classicLiveLocked, showToast]);

  // Silent atomic Classic auto-settlement & multi-round catch-up (online Classic only; 0 banners, 0 toasts)
  useEffect(() => {
    if (!user || user.isDemo) return;
    if (!activeLeague || activeLeague.status !== 'active' || isArcade) return;
    if (!classicWindow || classicWindow.window !== 'due_settle') return;
    if (classicCatchUpInFlightRef.current) return;

    const attemptKey = `${activeLeague.id}_${activeLeague.stateVersion || 1}_${activeLeague.currentRound}`;
    const lastAttempt = classicCatchUpLastAttemptRef.current;
    const nowWall = Date.now();
    if (lastAttempt && lastAttempt.key === attemptKey && nowWall - lastAttempt.at < 5000) {
      return;
    }

    classicCatchUpInFlightRef.current = true;
    classicCatchUpLastAttemptRef.current = { key: attemptKey, at: nowWall };

    const targetLeagueId = activeLeague.id;
    const expectedVersion = activeLeague.stateVersion || 1;
    const knownLocalClubs = activeLeague.clubs;
    const currentUid = user.uid;

    void (async () => {
      try {
        const result = await commitCloudLeagueMutation({
          leagueId: targetLeagueId,
          currentUid,
          expectedVersion,
          knownLocalClubs,
          conflictMode: 'merge_retry',
          actionName: 'classic_auto_catchup',
          updater: (cur) => catchUpClassicLeagueRounds(cur, getTrustedNow()).league,
        });
        if (result.ok && result.league) {
          const committed = result.league;
          confirmedLeaguesRef.current.set(committed.id, committed);
          setLeagues((prevList) =>
            prevList.map((l) => (l.id === committed.id ? committed : l))
          );
        }
      } catch (err) {
        console.warn('Silent Classic catch-up deferred:', err);
      } finally {
        classicCatchUpInFlightRef.current = false;
      }
    })();
  }, [activeLeague, classicWindow, isArcade, user]);

  const activeMatchObj = useMemo(() => {
    if (!activeLeague || !activeMatchModal) return null;
    const raw = activeLeague.matches.find((m) => m.id === activeMatchModal.matchId) ?? null;
    if (!raw) return null;
    if (
      activeMatchModal.mode === 'default' &&
      !user?.isDemo &&
      !isArcade &&
      raw.status === 'scheduled' &&
      raw.season === activeLeague.currentSeason &&
      raw.round === activeLeague.currentRound &&
      classicWindow?.window === 'live'
    ) {
      return prepareClassicLiveMatchForView(activeLeague, raw.id) ?? raw;
    }
    return raw;
  }, [activeLeague, activeMatchModal, classicWindow?.window, isArcade, nowMs, user?.isDemo]);

  // Opens Match Center modal; supports Replay mode (0 Firestore writes) and Admin force-start
  const handleOpenMatch = useCallback(
    (match: MatchRecord, forceStart = false, mode: 'default' | 'replay' = 'default') => {
      if (mode === 'replay') {
        setActiveMatchModal({ matchId: match.id, mode: 'replay' });
        return;
      }
      if (forceStart && match.status === 'scheduled') {
        const lg = activeLeagueRef.current;
        const isAdminCheck = Boolean(user?.isDemo) || lg?.adminId === user?.uid;
        if (!isAdminCheck) {
          showToast('error', 'Solo el administrador de la liga puede adelantar la jornada.');
          return;
        }
        void (async () => {
          const ok = await mutateActiveLeague(
            (cur) => startCurrentRoundMatches(cur, getTrustedNow()),
            {
              conflictMode: 'strict_conflict',
              requireAdmin: true,
              actionKey: 'advance_round',
            }
          );
          if (ok) {
            setActiveMatchModal({ matchId: match.id, mode: 'default' });
          }
        })();
        return;
      }
      if (match.status === 'finished') {
        handleMarkMatchesSeen([match.id]);
      }
      setActiveMatchModal({ matchId: match.id, mode: 'default' });
    },
    [handleMarkMatchesSeen, mutateActiveLeague, showToast, user?.isDemo, user?.uid]
  );

  // Explicit match start triggered from inside the Previa modal
  const handleStartActiveMatch = (forceStart = false) => {
    if (!activeMatchObj || activeMatchObj.status !== 'scheduled') return;
    const isAdminCheck = Boolean(user?.isDemo) || activeLeague?.adminId === user?.uid;
    const timeReached = getTrustedNow() >= activeMatchObj.scheduledAt;
    if (forceStart && !isAdminCheck) {
      showToast('error', 'Solo el administrador de la liga puede adelantar la jornada.');
      return;
    }
    if (!user?.isDemo && !timeReached && !forceStart) return;

    setLaunchingMatch(true);
    void mutateActiveLeague((lg) => startCurrentRoundMatches(lg, getTrustedNow()), {
      conflictMode: 'strict_conflict',
      requireAdmin: forceStart,
      actionKey: 'advance_round',
    }).finally(() => {
      setLaunchingMatch(false);
    });
  };

  const showClubTab = Boolean(activeLeague && shouldShowClubTab(activeLeague));
  const visibleTabs = useMemo(
    () =>
      TABS.filter((t) => {
        if (isArcade && t.id === 'training') return false;
        if (!showClubTab && t.id === 'club') return false;
        return true;
      }),
    [isArcade, showClubTab]
  );

  // Redirect away from hidden Training or Club tab when switching league/mode
  useEffect(() => {
    if (isArcade && activeTab === 'training') {
      setActiveTab('dashboard');
    } else if (!showClubTab && activeTab === 'club') {
      setActiveTab('dashboard');
    }
  }, [activeTab, isArcade, showClubTab]);

  const arcadePhase = useMemo(
    () => (activeLeague && isArcade ? getArcadeRoundPhase(activeLeague) : 'idle'),
    [activeLeague, isArcade]
  );
  const arcadeRequiredClubs = useMemo(
    () => (activeLeague && isArcade ? getArcadeRequiredReadyClubs(activeLeague) : []),
    [activeLeague, isArcade]
  );
  const arcadeReadyClubIds = useMemo(() => {
    if (!activeLeague || !isArcade) return [];
    const reqSet = new Set(arcadeRequiredClubs.map((c) => c.id));
    return (activeLeague.arcadeReadyClubIds ?? []).filter((id) => reqSet.has(id));
  }, [activeLeague, arcadeRequiredClubs, isArcade]);

  const prevArcadeSnapRef = useRef<{
    leagueId: string;
    season: number;
    round: number;
    status: LeagueState['status'];
    readyCount: number;
  } | null>(null);

  useEffect(() => {
    if (!activeLeague || !isArcade) {
      prevArcadeSnapRef.current = null;
      return;
    }
    const prev = prevArcadeSnapRef.current;
    const cur = {
      leagueId: activeLeague.id,
      season: activeLeague.currentSeason,
      round: activeLeague.currentRound,
      status: activeLeague.status,
      readyCount: arcadeReadyClubIds.length,
    };
    prevArcadeSnapRef.current = cur;

    if (!prev || prev.leagueId !== cur.leagueId) return;

    const roundAdvanced =
      prev.status === 'active' &&
      (cur.round > prev.round || cur.status === 'offseason');

    if (roundAdvanced) {
      const finishedMatch = myClub
        ? activeLeague.matches.find(
            (m) =>
              m.season === prev.season &&
              m.round === prev.round &&
              m.status === 'finished' &&
              (m.homeClubId === myClub.id || m.awayClubId === myClub.id)
          )
        : undefined;

      const curModal = activeMatchModalRef.current;
      const shouldAutoOpen =
        Boolean(finishedMatch) &&
        (curModal === null ||
          (curModal.matchId === finishedMatch!.id && curModal.mode === 'default'));

      if (shouldAutoOpen && finishedMatch) {
        sfx.whistle();
        setLaunchingMatch(false);
        setActiveMatchModal({ matchId: finishedMatch.id, mode: 'broadcast' });
        if (cur.status === 'offseason') {
          pendingSeasonEndToastRef.current = `¡Fin de la Temporada ${prev.season}! Premios repartidos y pretemporada abierta.`;
        }
      } else if (cur.status === 'offseason') {
        setLaunchingMatch(false);
        sfx.score();
        showToast(
          'info',
          `¡Fin de la Temporada ${prev.season}! Premios repartidos y pretemporada abierta.`
        );
      } else {
        setLaunchingMatch(false);
      }
    } else if (cur.readyCount > prev.readyCount) {
      sfx.uiClick();
    }
  }, [activeLeague, arcadeReadyClubIds.length, isArcade, myClub, showToast]);

  const arcadeReadySet = useMemo(
    () => new Set(arcadeReadyClubIds),
    [arcadeReadyClubIds]
  );
  const isArcadeFinalRound = Boolean(
    activeLeague &&
      activeLeague.totalRounds > 0 &&
      activeLeague.currentRound >= activeLeague.totalRounds
  );

  const handleToggleArcadeReady = useCallback(
    (phase: 'prep' | 'live') => {
      const lg = activeLeagueRef.current;
      if (!lg || !myClub || lg.gameMode !== 'arcade') return;
      const expectedRound = lg.currentRound;
      const reqClubs = getArcadeRequiredReadyClubs(lg);
      const alreadyReady = new Set((lg.arcadeReadyClubIds ?? []).filter((id) => reqClubs.some((c) => c.id === id)));
      const amIReadyNow = alreadyReady.has(myClub.id);
      const isFinalWithMultiple = lg.totalRounds > 0 && expectedRound >= lg.totalRounds && reqClubs.length > 1;
      const willTriggerMatchNow =
        !amIReadyNow && !isFinalWithMultiple && alreadyReady.size + 1 >= reqClubs.length;

      if (willTriggerMatchNow) {
        setLaunchingMatch(true);
      }

      void mutateActiveLeague(
        (cur) => toggleArcadeReady(cur, myClub.id, phase, expectedRound, getTrustedNow()),
        {
          conflictMode: 'merge_retry',
          optimistic: false,
          actionKey: 'arcade_ready',
          actionName: `arcade_ready_${phase}`,
        }
      ).then((ok) => {
        if (!ok) setLaunchingMatch(false);
      });
    },
    [mutateActiveLeague, myClub]
  );

  const handleAdminForceArcadePhase = useCallback(
    (phase: 'prep' | 'live') => {
      const lg = activeLeagueRef.current;
      if (!lg || !myClub || lg.gameMode !== 'arcade') return;
      const expectedRound = lg.currentRound;
      setLaunchingMatch(true);
      void mutateActiveLeague(
        (cur) => advanceArcadePhase(cur, phase, expectedRound, getTrustedNow(), true),
        {
          conflictMode: 'strict_conflict',
          requireAdmin: true,
          actionKey: 'arcade_force',
          actionName: `arcade_force_${phase}`,
        }
      ).then((ok) => {
        if (!ok) setLaunchingMatch(false);
      });
    },
    [mutateActiveLeague, myClub]
  );

  const arcadeReadyProps: ArcadeReadyControlProps | undefined = useMemo(() => {
    if (!isArcade || !activeLeague) return undefined;
    return {
      phase: arcadePhase,
      isFinalRound: isArcadeFinalRound,
      currentSeason: activeLeague.currentSeason,
      requiredClubs: arcadeRequiredClubs,
      readyClubIds: arcadeReadyClubIds,
      onToggleReady: handleToggleArcadeReady,
      onAdminForce: handleAdminForceArcadePhase,
    };
  }, [
    activeLeague,
    arcadePhase,
    arcadeReadyClubIds,
    arcadeRequiredClubs,
    handleAdminForceArcadePhase,
    handleToggleArcadeReady,
    isArcade,
    isArcadeFinalRound,
  ]);

  const handleChangeGameMode = useCallback(
    (mode: LeagueGameMode) => {
      void mutateActiveLeague((lg) => setLeagueGameMode(lg, mode), {
        conflictMode: 'strict_conflict',
        requireAdmin: true,
        actionKey: 'change_game_mode',
        actionName: 'change_game_mode',
      });
    },
    [mutateActiveLeague]
  );

  const handleChangeMatchVisualMode = useCallback(
    (visualMode: MatchVisualMode) => {
      void mutateActiveLeague((lg) => setLeagueMatchVisualMode(lg, visualMode), {
        conflictMode: 'strict_conflict',
        requireAdmin: true,
        actionKey: 'change_match_visual_mode',
        actionName: 'change_match_visual_mode',
      });
    },
    [mutateActiveLeague]
  );

  const handleChangeLeagueStructure = useCallback(
    (patch: {
      leagueStructure?: LeagueStructure;
      divisionSize?: DivisionSize;
      humanStartDivision?: HumanStartDivision;
    }) => {
      const lg = activeLeagueRef.current;
      if (!lg || lg.status !== 'lobby' || lg.currentSeason !== 1) return;
      void mutateActiveLeague((cur) => setLeagueStructureSettings(cur, patch), {
        conflictMode: 'strict_conflict',
        requireAdmin: true,
        actionKey: 'change_league_structure',
        actionName: 'change_league_structure',
      });
    },
    [mutateActiveLeague]
  );

  const handleInspectClub = useCallback(
    (clubId: string) => {
      if (!clubId) return;
      if (myClub && clubId === myClub.id) {
        setActiveTab('squad');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      setMarketNavTarget({ subTab: 'rivals', rivalClubId: clubId, nonce: Date.now() });
      setActiveTab('market');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [myClub]
  );

  // Header derived metrics
  const standings = useMemo(() => {
    if (!activeLeague) return [];
    if (isDivisionsLeague(activeLeague) && myClub) {
      return sortStandingsByDivision(activeLeague.clubs, getClubDivision(myClub));
    }
    return sortStandings(activeLeague.clubs);
  }, [activeLeague, myClub]);
  const myRank = myClub ? standings.findIndex((c) => c.id === myClub.id) + 1 : 0;
  const myPlayers = useMemo(
    () =>
      activeLeague && myClub ? activeLeague.players.filter((p) => p.ownerClubId === myClub.id) : [],
    [activeLeague, myClub]
  );
  const perRoundNet = useMemo(() => {
    if (!activeLeague || !myClub) return 0;
    return getClubRecurringPerRoundBreakdown(activeLeague, myClub, myPlayers).netBase;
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
    if (isArcade) {
      if (arcadePhase === 'prep') {
        return `Listo · ${arcadeReadyClubIds.length}/${arcadeRequiredClubs.length}`;
      }
      return 'Pretemporada';
    }
    if (!nextMatchForBar) return 'Sin partido';
    if (!user?.isDemo && classicWindow?.window === 'live') {
      const m = classicWindow.liveMinute;
      const minText = m > 90 ? `90+${m - 90}'` : `${m}'`;
      return `● EN DIRECTO · ${minText}`;
    }
    if (nextMatchForBar.status === 'live') return '● EN DIRECTO';
    if (nextMatchForBar.status === 'finished') return 'Finalizado';
    const diff = Math.max(0, nextMatchForBar.scheduledAt - nowMs);
    if (diff === 0) return user?.isDemo ? 'Próximo · Listo' : '● EN DIRECTO';
    const totalSec = Math.floor(diff / 1000);
    const hrs = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (hrs > 0) return `Próximo · ${hrs}h ${String(m).padStart(2, '0')}m`;
    return `Próximo · ${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }, [
    arcadePhase,
    arcadeReadyClubIds.length,
    arcadeRequiredClubs.length,
    activeLeague,
    classicWindow,
    isArcade,
    nextMatchForBar,
    nowMs,
    user?.isDemo,
  ]);

  const homeClubForModal = useMemo(
    () =>
      activeLeague && activeMatchObj
        ? activeLeague.clubs.find((c) => c.id === activeMatchObj.homeClubId)
        : undefined,
    [activeLeague, activeMatchObj]
  );
  const awayClubForModal = useMemo(
    () =>
      activeLeague && activeMatchObj
        ? activeLeague.clubs.find((c) => c.id === activeMatchObj.awayClubId)
        : undefined,
    [activeLeague, activeMatchObj]
  );
  const homePlayersForModal = useMemo(
    () =>
      activeLeague && activeMatchObj && homeClubForModal
        ? resolveMatchParticipantsForClub(
            activeMatchObj,
            'home',
            homeClubForModal,
            activeLeague.players
          )
        : [],
    [activeLeague, activeMatchObj, homeClubForModal]
  );
  const awayPlayersForModal = useMemo(
    () =>
      activeLeague && activeMatchObj && awayClubForModal
        ? resolveMatchParticipantsForClub(
            activeMatchObj,
            'away',
            awayClubForModal,
            activeLeague.players
          )
        : [],
    [activeLeague, activeMatchObj, awayClubForModal]
  );

  // Loading state while auth initializes
  if (!authReady && !user) {
    return (
      <div className="min-h-screen bg-[#0B140F] flex flex-col items-center justify-center gap-3 text-[#9AB3A3] text-sm">
        <BrandLogo variant="mark" size={56} forceDark className="animate-pulse" />
        <span>Cargando Footbito...</span>
      </div>
    );
  }

  // Landing / Auth screen
  if (!user) {
    return (
      <AuthLanding
        onGoogleLogin={handleGoogleLogin}
        onStartDemo={enterDemoMode}
        authLoading={authLoading}
        authError={authError}
      />
    );
  }

  // Waiting for first cloud snapshot after Google sign-in
  if (!user.isDemo && !cloudLeaguesLoaded && leagues.length === 0) {
    return (
      <div className="min-h-screen bg-[#0B140F] flex flex-col items-center justify-center gap-3 text-[#9AB3A3] text-sm">
        <BrandLogo variant="mark" size={56} forceDark className="animate-pulse" />
        <span>Cargando tus ligas desde Firestore...</span>
      </div>
    );
  }

  // Signed-in Google user with no approved leagues yet (zero automatic writes!)
  if (!activeLeague || !myClub) {
    return (
      <div className="relative min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] flex flex-col overflow-x-hidden">
        <StadiumBackground variant="app" />
        <header className="sticky top-0 z-30 bg-[var(--bg-card)]/95 backdrop-blur-md border-b border-[var(--border-subtle)]">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
            <BrandLogo variant="lockup" />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                title={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                className="p-2 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all duration-200 cursor-pointer"
              >
                {isDark ? (
                  <Sun className="w-4 h-4 text-[#FDE047]" />
                ) : (
                  <Moon className="w-4 h-4 text-[#54665D]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Salir
              </button>
            </div>
          </div>
        </header>

        <main className="relative z-10 flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl p-6 sm:p-8 text-center space-y-5 shadow-xl">
            <BrandLogo variant="horizontal" className="justify-center" />
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
                Bienvenido, {user.username}
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                Todavía no estás en ninguna liga activa. Crea una liga privada para tus amigos o
                únete con un código de invitación.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 justify-center pt-1">
              <button
                type="button"
                onClick={() => {
                  setLeagueModalInitialMode('create');
                  setShowLeagueModal(true);
                }}
                className="px-5 py-2.5 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Crear Nueva Liga
              </button>
              <button
                type="button"
                onClick={() => {
                  setLeagueModalInitialMode('join');
                  setShowLeagueModal(true);
                }}
                className="px-5 py-2.5 bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-sm font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Unirse con Código
              </button>
            </div>
          </div>
        </main>

        {showLeagueModal && (
          <LeagueModal
            user={user}
            leagues={leagues}
            activeLeague={null}
            initialMode={leagueModalInitialMode}
            onSelectLeague={(id) => setActiveLeagueId(id)}
            onCreateLeague={(params) => void handleCreateLeague(params)}
            onJoinByCode={handleJoinByCode}
            onApproveMember={() => {}}
            onRemoveMember={() => {}}
            onStartSeason={() => {}}
            onClose={() => setShowLeagueModal(false)}
          />
        )}

        {syncToast && (
          <div
            role="alert"
            className={`fixed right-4 bottom-5 z-50 max-w-md w-[calc(100%-2rem)] px-4 py-3 rounded-xl border shadow-2xl flex items-start gap-3 text-xs sm:text-sm ${
              syncToast.kind === 'error'
                ? 'bg-[#7F1D1D]/95 border-[#EF4444] text-[#FEE2E2]'
                : 'bg-[#10261B]/95 border-[#3E8E52] text-[#E6F4EC]'
            }`}
          >
            <span className="flex-1 leading-snug">{syncToast.message}</span>
            <button
              type="button"
              onClick={() => setSyncToast(null)}
              aria-label="Cerrar notificación"
              className="p-0.5 rounded hover:bg-white/10 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    );
  }

  const activeTrainingRoundKey = getTrainingRoundKey(
    activeLeague.currentSeason,
    activeLeague.currentRound || 1
  );
  const activeMinigameRecord =
    activeMinigame && activeLeague.status === 'active'
      ? activeLeague.minigameScores.find(
          (s) =>
            s.clubId === myClub.id && s.date === activeTrainingRoundKey && s.type === activeMinigame
        )
      : undefined;

  return (
    <div className="relative min-h-[100dvh] bg-[var(--bg-app)] text-[var(--text-primary)] flex flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0 overflow-x-hidden transition-colors duration-200">
      {/* Persistent Stadium Background (never unmounts or resets when switching tabs) */}
      <StadiumBackground variant="app" />

      {/* Top Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-30 bg-[var(--bg-card)]/95 backdrop-blur-md border-b border-[var(--border-subtle)] pt-[env(safe-area-inset-top)] transition-colors duration-200">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-12 sm:h-14 flex items-center justify-between gap-2 sm:gap-8">
          {/* Zone 1: Brand Lockup (Pixel-Art Shield Mark + FOOTBITO Wordmark) */}
          <button
            type="button"
            onClick={() => handleTabChange('dashboard')}
            aria-label="Footbito — Ir a Inicio"
            className="inline-flex items-center whitespace-nowrap shrink-0 cursor-pointer rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-bright)]"
          >
            <BrandLogo variant="lockup" />
          </button>

          {/* Zone 2: Clean Single-Line Nav Tabs (Training hidden in Arcade Mode, Club hidden if Staff & Bank are OFF) */}
          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-4 lg:gap-6 h-full"
          >
            {visibleTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleTabChange(tab.id)}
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
              onClick={() => {
                setLeagueModalInitialMode('manage');
                setShowLeagueModal(true);
              }}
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
      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 py-3 sm:py-5 space-y-3.5 sm:space-y-6">
        {/* Persistent Club Status & Economy Strip */}
        <section
          aria-label="Resumen persistente del club"
          className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl px-3 py-2 sm:px-4 sm:py-3 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 sm:gap-4 transition-colors duration-200"
        >
          <div className="flex items-center justify-between sm:justify-start gap-2.5 sm:gap-3 min-w-0">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <span className="sm:hidden shrink-0">
                <ClubCrest
                  primaryColor={myClub.primaryColor}
                  secondaryColor={myClub.secondaryColor}
                  shortName={myClub.shortName}
                  crest={myClub.crest}
                  crestShape={myClub.crestShape}
                  crestPattern={myClub.crestPattern}
                  size={30}
                />
              </span>
              <span className="hidden sm:inline-flex shrink-0">
                <ClubCrest
                  primaryColor={myClub.primaryColor}
                  secondaryColor={myClub.secondaryColor}
                  shortName={myClub.shortName}
                  crest={myClub.crest}
                  crestShape={myClub.crestShape}
                  crestPattern={myClub.crestPattern}
                  size={38}
                />
              </span>
              <div className="min-w-0">
                <div className="font-display text-lg sm:text-xl font-bold leading-none text-[var(--text-primary)] truncate">
                  {myClub.clubName}
                </div>
                <div className="text-[11px] sm:text-xs text-[var(--text-secondary)] mt-0.5 truncate flex items-center gap-1.5">
                  <span className="truncate">{activeLeague.name}</span>
                  {isDivisionsLeague(activeLeague) && (
                    <span
                      data-testid="header-division-badge"
                      className="inline-flex items-center px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] font-mono text-[10px] font-bold text-[var(--text-primary)] shrink-0 leading-none"
                    >
                      {getClubDivision(myClub)}ª Div.
                    </span>
                  )}
                  <span className="shrink-0">
                    · <span className="hidden sm:inline">Posición </span>
                    <strong className="font-mono text-[var(--text-primary)]">
                      {spoilerProtectedRounds.size > 0 ? '?' : `${myRank || '-'}º`}
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            {/* Pixel Art 32-bit Club Mailbox Button (localStorage read state, 0 Firestore writes) */}
            <button
              type="button"
              onClick={() => setShowMailboxModal(true)}
              data-testid="club-mailbox-btn"
              title={
                unreadMailCount > 0
                  ? `Correo del Club (${unreadMailCount} sin leer)`
                  : 'Correo del Club'
              }
              aria-label={
                unreadMailCount > 0
                  ? `Abrir Correo del Club (${unreadMailCount} sin leer)`
                  : 'Abrir Correo del Club'
              }
              className={`relative sm:ml-1.5 inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-lg border transition-all cursor-pointer shrink-0 ${
                unreadMailCount > 0
                  ? 'bg-[#EEF7F0] dark:bg-[#183024] border-[#15803D] dark:border-[#56D382] hover:brightness-95 dark:hover:brightness-110 shadow-[0_1px_4px_rgba(21,128,61,0.16)] dark:shadow-[0_1px_6px_rgba(86,211,130,0.18)]'
                  : 'bg-[#F7F9F6] dark:bg-[#17281F] border-[#CBD6CD] dark:border-[#1F382B] hover:bg-[#EEF7F0] dark:hover:bg-[#183024] hover:border-[#15803D]/60 dark:hover:border-[#56D382]/60'
              }`}
            >
              <span className="sm:hidden flex items-center justify-center">
                {unreadMailCount > 0 ? (
                  <UnreadEnvelopeSprite size={24} />
                ) : (
                  <ClosedEnvelopeSprite size={24} />
                )}
              </span>
              <span className="hidden sm:flex items-center justify-center">
                {unreadMailCount > 0 ? (
                  <UnreadEnvelopeSprite size={28} />
                ) : (
                  <ClosedEnvelopeSprite size={28} />
                )}
              </span>
              {unreadMailCount > 0 && (
                <span
                  data-testid="club-mailbox-badge"
                  className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] sm:min-w-[20px] sm:h-[20px] px-1 inline-flex items-center justify-center rounded-[4px] border-2 border-[#14201A] bg-[#15803D] dark:bg-[#56D382] text-[#FFFFFF] dark:text-[#0B140F] font-mono text-[10px] sm:text-[11px] font-extrabold leading-none tabular-nums shadow-[1px_1px_0px_#14201A]"
                >
                  {unreadMailCount > 9 ? '9+' : unreadMailCount}
                </span>
              )}
            </button>
          </div>

          <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-x-2 sm:gap-x-6 gap-y-1 sm:gap-y-2 pt-1.5 sm:pt-0 border-t sm:border-t-0 border-[var(--border-inner)] text-[11px] sm:text-xs font-mono tabular-nums">
            <div className="min-w-0">
              <span className="block sm:inline text-[10px] sm:text-xs text-[var(--text-muted)] font-sans sm:mr-1.5 leading-tight">
                Presupuesto
              </span>
              <strong
                className={`block sm:inline text-xs sm:text-sm truncate ${
                  myClub.budget < 0 ? 'text-[var(--danger-text)]' : 'text-[var(--text-primary)]'
                }`}
                data-testid="club-budget"
              >
                {formatExactMoney(myClub.budget)}
              </strong>
            </div>
            <div className="min-w-0 text-center sm:text-left">
              <span className="block sm:inline text-[10px] sm:text-xs text-[var(--text-muted)] font-sans sm:mr-1.5 leading-tight">
                Balance/Jor
              </span>
              <strong
                className={`block sm:inline text-xs sm:text-xs truncate ${
                  perRoundNet >= 0 ? 'text-[var(--accent-bright)]' : 'text-[var(--danger-text)]'
                }`}
              >
                {perRoundNet >= 0 ? '+' : ''}
                {formatExactMoney(perRoundNet)}
              </strong>
            </div>
            <div className="min-w-0 text-right sm:text-left">
              <span className="block sm:inline text-[10px] sm:text-xs text-[var(--text-muted)] font-sans sm:mr-1.5 leading-tight">
                Próx. Partido
              </span>
              <strong
                className={`block sm:inline text-xs truncate ${
                  countdownLabel.startsWith('● EN DIRECTO')
                    ? 'text-[#DC2626] dark:text-[#F87171]'
                    : 'text-[var(--accent-bright)]'
                }`}
              >
                {countdownLabel}
              </strong>
            </div>
          </div>
        </section>

        {/* Persistent Arcade Ready-Check Bar (1 single Ready per round, visible on every tab while league is active) */}
        {isArcade &&
          activeLeague.status === 'active' &&
          arcadePhase === 'prep' && (() => {
            const amIReady = arcadeReadySet.has(myClub.id);
            const readyCount = arcadeReadyClubIds.length;
            const totalRequired = arcadeRequiredClubs.length;
            const isFinalClosePhase = isArcadeFinalRound && totalRequired > 1;
            const allReadyForSeasonClose =
              isFinalClosePhase && readyCount >= totalRequired;
            return (
              <section
                aria-label="Ready-Check Modo Arcade"
                data-testid="arcade-ready-bar"
                className="bg-[var(--bg-card)] border border-[var(--accent-primary)]/45 rounded-xl px-3 py-2 sm:px-4 sm:py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2 sm:gap-3 shadow-sm"
              >
                <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-3 gap-y-1.5 sm:gap-y-2 min-w-0">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/40 text-[10px] sm:text-[11px] font-mono font-bold text-[var(--accent-bright)] shrink-0">
                    <Zap className="w-3 h-3 text-[#CA8A04] dark:text-[#FDE047]" />
                    ARCADE · J{activeLeague.currentRound}
                  </span>
                  <span className="text-[11px] sm:text-xs text-[var(--text-secondary)]">
                    {allReadyForSeasonClose
                      ? isLeagueAdmin
                        ? `¡Todos listos! Cierra la Temporada ${activeLeague.currentSeason} para jugar la última jornada y repartir premios:`
                        : `¡Todos listos! Esperando a que el administrador cierre la Temporada ${activeLeague.currentSeason}:`
                      : isFinalClosePhase
                        ? `Última jornada (${getMatchDurationMinutesLabel(activeLeague)}) · Confirmad para cerrar la Temporada ${activeLeague.currentSeason}:`
                        : `Listos para jugar la Jornada ${activeLeague.currentRound} (${getMatchDurationMinutesLabel(activeLeague)}) y rotar mercado:`}
                  </span>
                  <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
                    {arcadeRequiredClubs.map((club) => {
                      const ready = arcadeReadySet.has(club.id);
                      return (
                        <span
                          key={club.id}
                          className={`inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-full border text-[10px] sm:text-[11px] font-medium ${
                            ready
                              ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)]/50 text-[var(--accent-bright)]'
                              : 'bg-[var(--bg-elevated)] border-[var(--border-inner)] text-[var(--text-secondary)]'
                          }`}
                        >
                          <span>{ready ? '✓' : '⏳'}</span>
                          <span className="truncate max-w-[78px] sm:max-w-[90px]">{club.managerName}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => handleToggleArcadeReady('prep')}
                    data-testid="arcade-ready-btn"
                    className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      busyAction
                        ? 'opacity-65 cursor-not-allowed bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                        : amIReady
                          ? 'bg-[#14532D] hover:bg-[#166534] border border-[#4ADE80]/60 text-[#DCFCE7] cursor-pointer'
                          : 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    {amIReady
                      ? `Listo (${readyCount}/${totalRequired}) · Cancelar`
                      : isFinalClosePhase
                        ? `Confirmar cierre (${readyCount}/${totalRequired})`
                        : `Estoy Listo (${readyCount}/${totalRequired})`}
                  </button>
                  {isLeagueAdmin && allReadyForSeasonClose && (
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => handleAdminForceArcadePhase('prep')}
                      data-testid="arcade-close-season-btn"
                      className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 rounded-lg text-xs font-semibold whitespace-nowrap ${
                        busyAction
                          ? 'opacity-65 cursor-not-allowed bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                          : 'bg-[#CA8A04] hover:bg-[#A16207] dark:bg-[#EAB308] dark:hover:bg-[#FACC15] text-white dark:text-[#14201A] cursor-pointer'
                      }`}
                    >
                      <Trophy className="w-3.5 h-3.5" />
                      Cerrar Temporada {activeLeague.currentSeason}
                    </button>
                  )}
                  {isLeagueAdmin && !allReadyForSeasonClose && totalRequired > 1 && (
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => handleAdminForceArcadePhase('prep')}
                      className={`inline-flex items-center justify-center gap-1 px-2.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 rounded-lg text-[11px] font-semibold border border-[#F5C84B] dark:border-[#F5C542]/55 text-[#854D0E] dark:text-[#FDE047] whitespace-nowrap ${
                        busyAction
                          ? 'opacity-60 cursor-not-allowed bg-[#FEF3C7]/50'
                          : 'bg-[#FEF3C7] hover:bg-[#FDE68A] dark:bg-[#EAB308]/20 dark:hover:bg-[#EAB308]/30 cursor-pointer'
                      }`}
                      title="Forzar avance de jornada sin esperar al resto de mánagers (Admin)"
                    >
                      <FastForward className="w-3 h-3" />
                      Forzar
                    </button>
                  )}
                </div>
              </section>
            );
          })()}

        {/* Active Tab View */}
        {activeTab === 'dashboard' && (
          <DashboardTab
            league={activeLeague}
            myClub={myClub}
            isDemo={user.isDemo}
            isAdmin={isLeagueAdmin}
            nowMs={nowMs}
            classicWindow={classicWindow}
            spoilerFreeEnabled={spoilerFreeEnabled}
            unseenMatches={unseenFinishedMatches}
            spoilerProtectedRounds={spoilerProtectedRounds}
            onToggleSpoilerFree={handleToggleSpoilerFree}
            onRevealAllSpoilers={handleRevealAllSpoilers}
            arcadeReady={arcadeReadyProps}
            busyAction={busyAction}
            onNavigate={handleTabChange}
            onOpenMatch={handleOpenMatch}
            onOpenLeagueAdmin={() => {
              setLeagueModalInitialMode('manage');
              setShowLeagueModal(true);
            }}
            onCustomizeClub={() => {
              setLeagueModalInitialMode('edit-club');
              setShowLeagueModal(true);
            }}
            onInspectClub={handleInspectClub}
            onOpenDraftRoom={() => setShowDraftRoom(true)}
            onTogglePostDraftReady={handleTogglePostDraftReady}
            onAdminClosePostDraftRotation={handleAdminClosePostDraftRotation}
            onSimulateDemoSeason={user.isDemo ? handleSimulateDemoSeason : undefined}
          />
        )}

        {activeTab === 'league' && (
          <LeagueTab
            league={activeLeague}
            myClub={myClub}
            isDemo={user.isDemo}
            isAdmin={isLeagueAdmin}
            busyAction={busyAction}
            nowMs={nowMs}
            classicWindow={classicWindow}
            spoilerFreeEnabled={spoilerFreeEnabled}
            unseenMatches={unseenFinishedMatches}
            spoilerProtectedRounds={spoilerProtectedRounds}
            onToggleSpoilerFree={handleToggleSpoilerFree}
            onRevealMatch={(matchId) => handleMarkMatchesSeen([matchId])}
            onRevealAllSpoilers={handleRevealAllSpoilers}
            onOpenMatch={handleOpenMatch}
            onInspectClub={handleInspectClub}
          />
        )}

        {activeTab === 'stadium' && (
          <StadiumTab
            league={activeLeague}
            myClub={myClub}
            onUpgradeStadium={() =>
              void mutateActiveLeague((lg) => upgradeClubStadium(lg, myClub.id), {
                conflictMode: 'merge_retry',
                actionName: 'upgrade_stadium',
              })
            }
            onChangeTicketPrice={(lvl: TicketPriceLevel) =>
              void mutateActiveLeague((lg) => setClubTicketPrice(lg, myClub.id, lvl), {
                conflictMode: 'merge_retry',
                actionName: 'set_ticket_price',
              })
            }
            onSignSponsor={(spId: string) =>
              void mutateActiveLeague((lg) => signClubSponsor(lg, myClub.id, spId), {
                conflictMode: 'merge_retry',
                actionName: 'sign_sponsor',
              })
            }
            onSignDynamicSponsor={handleSignDynamicSponsor}
            onTerminateDynamicSponsor={handleTerminateDynamicSponsor}
          />
        )}

        {showClubTab && activeTab === 'club' && (
          <ClubTab
            league={activeLeague}
            myClub={myClub}
            isDemo={user.isDemo}
            busyAction={busyAction}
            onUpgradeStaff={handleUpgradeStaff}
            onChooseYouthTrial={handleChooseYouthTrial}
            onSignPrivateScout={handleSignPrivateScout}
            onTakeLoan={handleTakeLoan}
            onRepayLoanEarly={handleRepayLoanEarly}
            onDemoTriggerDilemma={user.isDemo ? handleDemoTriggerDilemma : undefined}
            onDemoTriggerYouthTrial={user.isDemo ? handleDemoTriggerYouthTrial : undefined}
            onDemoTriggerPrivateScout={user.isDemo ? handleDemoTriggerPrivateScout : undefined}
          />
        )}

        {activeTab === 'squad' && (
          <SquadTab
            league={activeLeague}
            myClub={myClub}
            busyAction={busyAction}
            classicLiveLocked={classicLiveLocked}
            onUpdateTactics={async (
              formation: FormationId,
              mentality: Mentality,
              starterIds: string[],
              benchIds: string[]
            ) => {
              if (classicLiveLocked) {
                showToast('info', 'Partido en curso · Cambios bloqueados hasta el final.');
                return false;
              }
              return mutateActiveLeague(
                (lg) =>
                  updateClubTactics(lg, myClub.id, formation, mentality, starterIds, benchIds),
                {
                  conflictMode: 'merge_retry',
                  allowMemberInPreseason: true,
                  actionKey: 'save_lineup',
                  actionName: 'save_lineup',
                }
              );
            }}
            onToggleForSale={(playerId: string) => {
              if (classicLiveLocked) {
                showToast('info', 'Partido en curso · Cambios bloqueados hasta el final.');
                return;
              }
              const target = activeLeague.players.find(
                (p) => p.id === playerId && p.ownerClubId === myClub.id
              );
              if (target?.isFranchisePlayer) {
                setFranchiseStayPlayer(target);
                return;
              }
              if (target?.retiringAfterSeason) {
                setRetirementStayPlayer(target);
                return;
              }
              if (target && isPlayerProtectedRookie(target)) {
                setRookieStayPlayer(target);
                return;
              }
              void mutateActiveLeague((lg) => togglePlayerForSale(lg, myClub.id, playerId), {
                conflictMode: 'merge_retry',
                allowMemberInPreseason: true,
                actionName: 'toggle_for_sale',
              });
            }}
            onApplyConsumable={handleApplyConsumable}
            onDiscardConsumable={handleDiscardConsumable}
          />
        )}

        {!isArcade && activeTab === 'training' && (
          <TrainingTab
            league={activeLeague}
            myClub={myClub}
            classicLiveLocked={classicLiveLocked}
            onLaunchMinigame={(type) => {
              if (classicLiveLocked) {
                showToast('info', 'Partido en curso · Entrenamientos bloqueados hasta el final.');
                return;
              }
              setActiveMinigame(type);
            }}
          />
        )}

        {activeTab === 'market' && (
          <MarketTab
            league={activeLeague}
            myClub={myClub}
            isAdmin={isLeagueAdmin}
            isDemo={user.isDemo}
            busyAction={busyAction}
            classicLiveLocked={classicLiveLocked}
            navTarget={marketNavTarget}
            onConsumeNavTarget={clearMarketNavTarget}
            onPlaceBid={(playerId, amount) => {
              if (activeLeague.draftState?.status === 'active') {
                showToast(
                  'info',
                  'Mercado diario en pausa durante el Draft · Se abrirá en la Ventana Post-Draft.'
                );
                return;
              }
              if (classicLiveLocked) {
                showToast('info', 'Partido en curso · Pujas bloqueadas hasta el final.');
                return;
              }
              void mutateActiveLeague((lg) => placeBlindMarketBid(lg, myClub.id, playerId, amount), {
                conflictMode: 'merge_retry',
                allowMemberInPreseason: true,
                actionName: 'place_bid',
              });
            }}
            onCancelBid={(bidId) => {
              if (classicLiveLocked) {
                showToast('info', 'Partido en curso · Cambios bloqueados hasta el final.');
                return;
              }
              void mutateActiveLeague((lg) => cancelMarketBid(lg, bidId, myClub.id), {
                conflictMode: 'merge_retry',
                allowMemberInPreseason: true,
                actionName: 'cancel_bid',
              });
            }}
            onResolveMarket={async () =>
              mutateActiveLeague((lg) => resolveManualMarketAndRotate(lg), {
                conflictMode: 'strict_conflict',
                requireAdmin: true,
                actionKey: 'resolve_market',
                actionName: 'resolve_market',
              })
            }
            onToggleForSale={(playerId) => {
              if (classicLiveLocked) {
                showToast('info', 'Partido en curso · Cambios bloqueados hasta el final.');
                return;
              }
              const target = activeLeague.players.find(
                (p) => p.id === playerId && p.ownerClubId === myClub.id
              );
              if (target?.isFranchisePlayer) {
                setFranchiseStayPlayer(target);
                return;
              }
              if (target?.retiringAfterSeason) {
                setRetirementStayPlayer(target);
                return;
              }
              if (target && isPlayerProtectedRookie(target)) {
                setRookieStayPlayer(target);
                return;
              }
              void mutateActiveLeague((lg) => togglePlayerForSale(lg, myClub.id, playerId), {
                conflictMode: 'merge_retry',
                allowMemberInPreseason: true,
                actionName: 'toggle_for_sale',
              });
            }}
            onRespondCpuOffer={(playerId, accept) => {
              if (classicLiveLocked) {
                showToast('info', 'Partido en curso · Cambios bloqueados hasta el final.');
                return;
              }
              void mutateActiveLeague((lg) => respondCpuOffer(lg, myClub.id, playerId, accept), {
                conflictMode: 'merge_retry',
                allowMemberInPreseason: true,
                actionName: 'respond_cpu_offer',
              });
            }}
            onSendDirectOffer={(toClubId, playerId, amount) => {
              if (classicLiveLocked) {
                showToast('info', 'Partido en curso · Ofertas bloqueadas hasta el final.');
                return;
              }
              void mutateActiveLeague(
                (lg) => sendDirectTransferOffer(lg, myClub.id, toClubId, playerId, amount),
                {
                  conflictMode: 'merge_retry',
                  allowMemberInPreseason: true,
                  actionName: 'send_direct_offer',
                }
              );
            }}
            onCancelDirectOffer={(offerId) => {
              if (classicLiveLocked) {
                showToast('info', 'Partido en curso · Cambios bloqueados hasta el final.');
                return;
              }
              void mutateActiveLeague((lg) => cancelDirectTransferOffer(lg, offerId, myClub.id), {
                conflictMode: 'merge_retry',
                allowMemberInPreseason: true,
                actionName: 'cancel_direct_offer',
              });
            }}
            onRespondDirectOffer={(offerId, accept) => {
              if (classicLiveLocked) {
                showToast('info', 'Partido en curso · Cambios bloqueados hasta el final.');
                return;
              }
              void mutateActiveLeague((lg) => respondDirectTransferOffer(lg, offerId, accept), {
                conflictMode: 'merge_retry',
                allowMemberInPreseason: true,
                actionName: 'respond_direct_offer',
              });
            }}
            onOpenPack={handleOpenPendingPack}
            onDemoOpenPack={user.isDemo ? handleDemoOpenPack : undefined}
            onSignPrivateScout={handleSignPrivateScout}
            onTogglePostDraftReady={handleTogglePostDraftReady}
            onAdminClosePostDraftRotation={handleAdminClosePostDraftRotation}
            onInspectClub={handleInspectClub}
          />
        )}
      </main>

      {/* Global Sync / Error / Conflict Toast */}
      {syncToast && (
        <div
          role="alert"
          aria-live="assertive"
          className={`fixed right-4 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] md:bottom-5 z-[85] max-w-md w-[calc(100%-2rem)] px-4 py-3 rounded-xl border shadow-2xl flex items-start gap-3 text-xs sm:text-sm backdrop-blur-sm ${
            syncToast.kind === 'error'
              ? 'bg-[#7F1D1D]/95 border-[#EF4444] text-[#FEE2E2]'
              : 'bg-[#10261B]/95 border-[#3E8E52] text-[#E6F4EC]'
          }`}
        >
          {syncToast.kind === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-[#FCA5A5] shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-[#86EFAC] shrink-0 mt-0.5" />
          )}
          <span className="flex-1 leading-snug">{syncToast.message}</span>
          <button
            type="button"
            onClick={() => setSyncToast(null)}
            aria-label="Cerrar notificación"
            className="p-0.5 rounded hover:bg-white/10 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar (56px + safe-area-inset-bottom, adapts cleanly to 5, 6 or 7 tabs) */}
      <nav
        aria-label="Navegación móvil"
        className={`md:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--bg-card)]/98 backdrop-blur-md border-t border-[var(--border-subtle)] pb-[env(safe-area-inset-bottom)] grid ${
          visibleTabs.length >= 7
            ? 'grid-cols-7'
            : visibleTabs.length === 6
              ? 'grid-cols-6'
              : 'grid-cols-5'
        } transition-colors duration-200`}
      >
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          const displayLabel =
            visibleTabs.length >= 7 && tab.mobileLabel ? tab.mobileLabel : tab.label;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab.id)}
              className={`h-14 flex flex-col items-center justify-center gap-0.5 text-[10px] leading-none font-semibold cursor-pointer min-w-0 px-0.5 ${
                active ? 'text-[var(--accent-bright)]' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-full">{displayLabel}</span>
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
          initialMode={leagueModalInitialMode}
          onSelectLeague={(id) => {
            setActiveLeagueId(id);
            if (!user.isDemo) {
              void syncActiveLeagueFromServer(true);
            }
          }}
          onCreateLeague={(params) => void handleCreateLeague(params)}
          onChangeGameMode={handleChangeGameMode}
          onChangeMatchVisualMode={handleChangeMatchVisualMode}
          onChangeLeagueStructure={handleChangeLeagueStructure}
          onChangeFranchisePlayerEnabled={handleChangeFranchisePlayerEnabled}
          onChangeDraftSettings={handleChangeDraftSettings}
          onChangeEconomyModules={handleChangeEconomyModules}
          onJoinByCode={handleJoinByCode}
          onUpdateClubIdentity={handleUpdateClubIdentity}
          onTransferAdmin={handleTransferAdmin}
          onLeaveLeague={handleLeaveLeague}
          onDeleteLeague={handleDeleteLeague}
          onApproveMember={(clubId) => {
            const pendingClub = activeLeague.clubs.find((c) => c.id === clubId);
            void (async () => {
              const ok = await mutateActiveLeague((lg) => approvePendingMember(lg, clubId), {
                conflictMode: 'strict_conflict',
                requireAdmin: true,
                actionKey: 'approve_member',
              });
              if (ok && !user.isDemo && pendingClub?.userId) {
                void cleanupPendingMemberDoc(activeLeague.id, pendingClub.userId);
              }
            })();
          }}
          onRemoveMember={(clubId) => {
            const targetClub = activeLeague.clubs.find((c) => c.id === clubId);
            void (async () => {
              const ok = await mutateActiveLeague((lg) => rejectOrRemoveMember(lg, clubId), {
                conflictMode: 'strict_conflict',
                requireAdmin: true,
                actionKey: 'remove_member',
              });
              if (ok && !user.isDemo && targetClub?.userId && targetClub.status === 'pending') {
                void cleanupPendingMemberDoc(activeLeague.id, targetClub.userId);
              }
            })();
          }}
          onStartSeason={() =>
            void mutateActiveLeague((lg) => startLeagueSeason(lg), {
              conflictMode: 'strict_conflict',
              requireAdmin: true,
              actionKey: 'start_season',
            })
          }
          onSimulateJoinRequestDemo={
            user.isDemo
              ? () =>
                  void mutateActiveLeague((lg) =>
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
          onStartDemoDraft={user.isDemo ? handleStartDemoDraft : undefined}
          onSimulateDemoSeason={user.isDemo ? handleSimulateDemoSeason : undefined}
          onClose={() => setShowLeagueModal(false)}
        />
      )}

      {/* 5 Arcade Minigames Modal */}
      {activeMinigame && (
        <MinigameCanvasModal
          type={activeMinigame}
          attemptsUsed={activeMinigameRecord?.attemptsUsed ?? 0}
          bestToday={activeMinigameRecord?.bestScore ?? 0}
          isPracticeMode={activeLeague.status !== 'active'}
          clubPrimaryColor={myClub.primaryColor}
          clubSecondaryColor={myClub.secondaryColor}
          onComplete={(score) => {
            if (activeLeague.status !== 'active') return;
            void mutateActiveLeague(
              (lg) => recordMinigameAttempt(lg, myClub.id, activeMinigame, score),
              { conflictMode: 'merge_retry', actionName: `minigame_${activeMinigame}` }
            );
          }}
          onClose={() => setActiveMinigame(null)}
        />
      )}

      {/* Match Center Modal (Previa -> Live / Replay 2D Broadcast -> Post-Match Summary & MVP) */}
      {activeMatchObj && activeMatchModal && homeClubForModal && awayClubForModal && (
        <MatchSimulatorModal
          match={activeMatchObj}
          mode={activeMatchModal.mode}
          homeClub={homeClubForModal}
          awayClub={awayClubForModal}
          homePlayers={homePlayersForModal}
          awayPlayers={awayPlayersForModal}
          homeRank={
            (isDivisionsLeague(activeLeague)
              ? sortStandingsByDivision(activeLeague.clubs, getClubDivision(homeClubForModal))
              : standings
            ).findIndex((c) => c.id === homeClubForModal.id) + 1
          }
          awayRank={
            (isDivisionsLeague(activeLeague)
              ? sortStandingsByDivision(activeLeague.clubs, getClubDivision(awayClubForModal))
              : standings
            ).findIndex((c) => c.id === awayClubForModal.id) + 1
          }
          currentRound={activeLeague.currentRound}
          myClubId={myClub.id}
          isDemo={user.isDemo}
          isAdmin={isLeagueAdmin}
          isArcade={isArcade}
          matchVisualMode={getMatchVisualMode(activeLeague)}
          isFeaturedMatch={Boolean(
            activeLeague.extraRevenueEnabled && activeLeague.featuredMatchId === activeMatchObj.id
          )}
          clubStaffEnabled={Boolean(activeLeague.clubStaffEnabled)}
          extraRevenueEnabled={Boolean(activeLeague.extraRevenueEnabled)}
          arcadeReady={arcadeReadyProps}
          busyAction={busyAction}
          isLaunchingMatch={launchingMatch}
          nowMs={nowMs}
          onStartMatch={handleStartActiveMatch}
          onMatchSeen={(matchId) => handleMarkMatchesSeen([matchId])}
          onAdjustLineup={() => {
            setActiveMatchModal(null);
            handleTabChange('squad');
          }}
          onSettleRound={() =>
            mutateActiveLeague((lg) => completeCurrentRound(lg), {
              conflictMode: 'strict_conflict',
              requireAdmin: true,
              actionKey: 'settle_round',
            })
          }
          onClose={() => {
            setLaunchingMatch(false);
            setActiveMatchModal(null);
            if (pendingSeasonEndToastRef.current) {
              const msg = pendingSeasonEndToastRef.current;
              pendingSeasonEndToastRef.current = null;
              sfx.score();
              showToast('info', msg);
            }
          }}
        />
      )}

      {/* Neutral anti-spoiler overlay when launching a round from Dashboard/League (hides final score flash) */}
      {launchingMatch && !activeMatchModal && (
        <div
          data-testid="global-match-launching-overlay"
          className="fixed inset-0 z-[74] bg-[#0B140F]/85 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center gap-3 text-white"
        >
          <div className="w-10 h-10 rounded-full border-2 border-[#56D382]/30 border-t-[#56D382] animate-spin" />
          <div className="font-display text-2xl font-bold tracking-wide">
            Preparando partido...
          </div>
          <p className="text-xs text-[#9AB3A3] max-w-xs">
            Saltando al campo para comenzar la retransmisión desde el minuto 0&apos;.
          </p>
        </div>
      )}
      {/* Club Mailbox Modal (Pixel Art 32-bit, localStorage read state) */}
      {showMailboxModal && (
        <ClubMailboxModal
          leagueId={activeLeague.id}
          club={myClub}
          clubPlayers={activeLeague.players.filter((p) => p.ownerClubId === myClub.id)}
          readIds={readMailIds}
          currentSeason={activeLeague.currentSeason}
          spoilerProtectedRounds={spoilerProtectedRounds}
          busyAction={busyAction}
          onMarkRead={handleMarkMailRead}
          onOpenPack={handleOpenPendingPack}
          onOpenConsumablePack={handleOpenConsumablePack}
          dilemmasEnabled={Boolean(activeLeague.randomDilemmasEnabled)}
          onResolveDilemma={handleResolveDilemma}
          onClose={() => setShowMailboxModal(false)}
        />
      )}

      {/* Ephemeral Retirement Stay Refusal Modal (NEVER persists to Firestore or Mailbox) */}
      {retirementStayPlayer && (
        <RetirementStayModal
          player={retirementStayPlayer}
          club={myClub}
          season={activeLeague.currentSeason}
          round={activeLeague.currentRound}
          onClose={() => setRetirementStayPlayer(null)}
        />
      )}

      {/* Ephemeral Franchise Player Presidential Veto Modal (NEVER persists to Firestore or Mailbox) */}
      {franchiseStayPlayer && (
        <FranchiseStayModal
          player={franchiseStayPlayer}
          club={myClub}
          season={activeLeague.currentSeason}
          round={activeLeague.currentRound}
          onClose={() => setFranchiseStayPlayer(null)}
        />
      )}

      {/* Ephemeral Draft Rookie Protection Veto Modal (NEVER persists to Firestore or Mailbox) */}
      {rookieStayPlayer && (
        <RookieStayModal
          player={rookieStayPlayer}
          club={myClub}
          season={activeLeague.currentSeason}
          round={activeLeague.currentRound}
          onClose={() => setRookieStayPlayer(null)}
        />
      )}

      {/* End-of-Season Draft Room Overlay */}
      {showDraftRoom && activeLeague.draftState?.status === 'active' && (
        <DraftRoomView
          league={activeLeague}
          myClub={myClub}
          isAdmin={isLeagueAdmin}
          nowMs={nowMs}
          busy={Boolean(busyAction)}
          onSubmitTurn={handleSubmitDraftTurn}
          onSaveQueue={handleSaveDraftQueue}
          onForceAutoPick={handleForceDraftAutoPick}
          onOpenPodiumPacks={() => {
            setShowDraftRoom(false);
            setShowMailboxModal(true);
          }}
          onClose={() => setShowDraftRoom(false)}
        />
      )}

      {/* Theatrical 60 FPS Pack Opening Modal (0 Firestore writes on close — reward already committed atomically) */}
      {activePackOpening && (
        <PackOpeningModal
          pack={activePackOpening.pack}
          rewards={activePackOpening.rewards}
          club={myClub}
          onComplete={() => setActivePackOpening(null)}
        />
      )}

      {/* Agile 1-of-3 Post-Match Consumable Pack Modal (anti-reroll + Locker Full 10/10 management) */}
      {activeConsumablePackOpening && (() => {
        const liveConsumablePack = (myClub.pendingConsumablePacks ?? []).find(
          (pk) => pk.id === activeConsumablePackOpening.packId
        );
        if (!liveConsumablePack || !liveConsumablePack.revealedChoices?.length) return null;
        return (
          <ConsumablePackModal
            pack={liveConsumablePack}
            club={myClub}
            skipOpeningAnimation={activeConsumablePackOpening.skipAnimation}
            busyAction={busyAction}
            onConfirmChoice={handleConfirmConsumablePackChoice}
            onClose={() => setActiveConsumablePackOpening(null)}
          />
        );
      })()}
    </div>
  );
}
