import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { Club, ClubCrestConfig, CrestPattern, CrestShape, LeagueState, SeasonArchive, UserProfile } from '../types/game';
import {
  DEFAULT_INITIAL_BUDGET,
  migrateLeagueState,
  normalizeClubShortName,
  sanitizeClubCrestConfig,
  SPONSOR_CATALOG,
} from '../engine/calculations';
import {
  extractStateVersion,
  isNonRetryableFirestoreError,
  packStateSnapshot,
  resolveOptimisticVersionUpdate,
  unpackStateSnapshot,
  WriteCircuitBreakerError,
  WriteRateCircuitBreaker,
  type MutationConflictMode,
  type PackedStateSnapshotV2,
} from '../engine/syncCodec';
import { computeNextClassicSettleAtMs } from '../engine/leagueActions';
import { buildSeasonArchive } from '../engine/seasonArchive';
import { getTrustedNow } from '../utils/trustedClock';
import { clearLeagueSeasonArchiveCache, seedSeasonArchiveCache } from './seasonArchiveStore';
import { db, handleFirestoreError, OperationType } from './firebase';

export {
  extractStateVersion,
  isNonRetryableFirestoreError,
  packStateSnapshot,
  resolveOptimisticVersionUpdate,
  unpackStateSnapshot,
  WriteCircuitBreakerError,
  WriteRateCircuitBreaker,
  type MutationConflictMode,
  type PackedStateSnapshotV2,
};

const DEMO_STORAGE_KEY = 'footbito_demo_leagues_v1';
const LEGACY_DEMO_STORAGE_KEY = 'golclub_demo_leagues_v1';
const PROFILE_SYNC_SESSION_KEY = 'footbito_profile_synced_v1';
const IS_DEV = Boolean(import.meta.env?.DEV);

// Global client-side write circuit breaker: max 10 writes per 10 seconds
const writeCircuitBreaker = new WriteRateCircuitBreaker(10, 10_000, 60_000);

function guardFirestoreWrite(reason: string): void {
  try {
    writeCircuitBreaker.recordOrThrow(reason, Date.now(), (info) => {
      if (IS_DEV) {
        console.debug(
          `[FirestoreWrite] reason=${info.reason} | last10s=${info.writesLast10s}/10 | last60s=${info.writesLast60s}`
        );
      }
    });
  } catch (err) {
    console.error('[FirestoreWrite][CIRCUIT_BREAKER_TRIPPED]', err);
    throw err;
  }
}

export function getClientWriteStats(): { writesLast10s: number; writesLast60s: number } {
  return writeCircuitBreaker.getStats();
}

export interface CloudCommitResult {
  ok: boolean;
  league?: LeagueState;
  conflict?: boolean;
  errorMessage?: string;
}

class LeagueVersionConflictError extends Error {
  serverLeague: LeagueState;
  constructor(serverLeague: LeagueState) {
    super('LEAGUE_VERSION_CONFLICT');
    this.name = 'LeagueVersionConflictError';
    this.serverLeague = serverLeague;
  }
}

class LeaguePermissionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LeaguePermissionError';
  }
}

export function loadDemoLeagues(): LeagueState[] {
  try {
    let raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) {
      const legacyRaw = localStorage.getItem(LEGACY_DEMO_STORAGE_KEY);
      if (legacyRaw) {
        raw = legacyRaw;
        localStorage.setItem(DEMO_STORAGE_KEY, legacyRaw);
      }
    }
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((lg) => migrateLeagueState(lg as LeagueState)) : [];
  } catch {
    return [];
  }
}

export function saveDemoLeagues(leagues: LeagueState[]): void {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(leagues));
  } catch {
    // Ignore quota errors in demo storage
  }
}

export async function syncUserProfileToFirestore(user: UserProfile): Promise<void> {
  if (user.isDemo) return;
  const publicPath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/info`;

  const safeUsername =
    user.username.trim().length >= 2 ? user.username.trim().slice(0, 40) : 'Mánager';
  const safeSeed = user.avatarSeed.slice(0, 64);
  const safeEmail = user.email ? user.email.slice(0, 160) : '';
  const profileFingerprint = `${user.uid}|${safeUsername}|${safeSeed}|${safeEmail}`;

  // Skip repeated Firestore reads/writes when this exact profile was already synced in this tab session
  try {
    if (sessionStorage.getItem(PROFILE_SYNC_SESSION_KEY) === profileFingerprint) {
      return;
    }
  } catch {
    // sessionStorage unavailable
  }

  try {
    const publicRef = doc(db, 'users', user.uid);
    const existingPub = await getDoc(publicRef);
    const pubData = existingPub.exists() ? existingPub.data() : null;
    const needsPublicWrite =
      !pubData || pubData.username !== safeUsername || pubData.avatarSeed !== safeSeed;

    if (needsPublicWrite) {
      guardFirestoreWrite('sync_user_profile');
      await setDoc(
        publicRef,
        {
          uid: user.uid,
          username: safeUsername,
          avatarSeed: safeSeed,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (error) {
    if (error instanceof WriteCircuitBreakerError) throw error;
    handleFirestoreError(error, OperationType.WRITE, publicPath);
  }

  if (safeEmail) {
    try {
      const privRef = doc(db, 'users', user.uid, 'private', 'info');
      const snap = await getDoc(privRef);
      if (!snap.exists()) {
        guardFirestoreWrite('sync_user_private_email_create');
        await setDoc(privRef, {
          uid: user.uid,
          email: safeEmail,
          createdAt: serverTimestamp(),
        });
      } else if (snap.data()?.email !== safeEmail) {
        guardFirestoreWrite('sync_user_private_email_update');
        await updateDoc(privRef, { email: safeEmail });
      }
    } catch (error) {
      if (error instanceof WriteCircuitBreakerError) throw error;
      handleFirestoreError(error, OperationType.WRITE, privatePath);
    }
  }

  try {
    sessionStorage.setItem(PROFILE_SYNC_SESSION_KEY, profileFingerprint);
  } catch {
    // Ignore storage quota errors
  }
}

function buildShortName(clubName: string): string {
  return (
    clubName
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 3)
      .toUpperCase() || 'MFC'
  );
}

// Module-level caches for pending member metadata so snapshots & re-fetches stay cheap
const userProfileCache = new Map<string, { username: string }>();
const pendingMemberCache = new Map<
  string,
  {
    clubName: string;
    shortName?: string;
    primaryColor: string;
    secondaryColor: string;
    crest: ClubCrestConfig;
  } | null
>();

async function hydratePendingClubsForLeague(
  baseLeague: LeagueState,
  docPendingUids: string[]
): Promise<LeagueState> {
  const existingUserIds = new Set(
    baseLeague.clubs.map((c) => c.userId).filter((id): id is string => Boolean(id))
  );
  const missingPendingUids = docPendingUids.filter((pUid) => !existingUserIds.has(pUid));
  if (missingPendingUids.length === 0) return baseLeague;

  const hydratedPendingClubs: Club[] = await Promise.all(
    missingPendingUids.map(async (pendingUid): Promise<Club> => {
      const memberCacheKey = `${baseLeague.id}__${pendingUid}`;
      let memberInfo = pendingMemberCache.get(memberCacheKey);
      if (memberInfo === undefined) {
        try {
          const mSnap = await getDoc(
            doc(db, 'leagues', baseLeague.id, 'members', `pending_${pendingUid}`)
          );
          if (mSnap.exists()) {
            const mData = mSnap.data();
            const parsedCrest = sanitizeClubCrestConfig(
              typeof mData.crest === 'object' && mData.crest !== null
                ? (mData.crest as Partial<ClubCrestConfig>)
                : undefined,
              mData.crestShape,
              mData.crestPattern
            );
            memberInfo = {
              clubName: typeof mData.clubName === 'string' ? mData.clubName : '',
              shortName: typeof mData.shortName === 'string' ? mData.shortName : undefined,
              primaryColor:
                typeof mData.primaryColor === 'string' ? mData.primaryColor : '#1D4ED8',
              secondaryColor:
                typeof mData.secondaryColor === 'string' ? mData.secondaryColor : '#FEF08A',
              crest: parsedCrest,
            };
          } else {
            memberInfo = null;
          }
        } catch {
          memberInfo = null;
        }
        pendingMemberCache.set(memberCacheKey, memberInfo);
      }

      let profile = userProfileCache.get(pendingUid);
      if (!profile) {
        try {
          const uSnap = await getDoc(doc(db, 'users', pendingUid));
          const uData = uSnap.exists() ? uSnap.data() : null;
          profile = {
            username:
              typeof uData?.username === 'string' && uData.username.trim().length > 0
                ? uData.username.trim()
                : 'Mánager',
          };
        } catch {
          profile = { username: 'Mánager' };
        }
        userProfileCache.set(pendingUid, profile);
      }

      const clubName =
        memberInfo?.clubName && memberInfo.clubName.trim().length >= 2
          ? memberInfo.clubName.trim()
          : `Club de ${profile.username}`.slice(0, 40);
      const resolvedCrest = memberInfo?.crest ?? sanitizeClubCrestConfig();

      return {
        id: `pending_${pendingUid}`,
        userId: pendingUid,
        managerName: profile.username,
        isBot: false,
        status: 'pending',
        clubName,
        shortName: normalizeClubShortName(memberInfo?.shortName || clubName, buildShortName(clubName)),
        primaryColor: memberInfo?.primaryColor ?? '#1D4ED8',
        secondaryColor: memberInfo?.secondaryColor ?? '#FEF08A',
        crest: resolvedCrest,
        crestShape: resolvedCrest.shape,
        crestPattern: resolvedCrest.pattern,
        budget: baseLeague.initialBudget ?? DEFAULT_INITIAL_BUDGET,
        stadiumLevel: 1,
        ticketPrice: 'normal',
        fanHappiness: 70,
        sponsors: [{ ...SPONSOR_CATALOG[0], signedSeason: baseLeague.currentSeason }],
        tactics: {
          formation: '4-4-2',
          mentality: 'balanced',
          starterIds: [],
          benchIds: [],
        },
        standing: {
          played: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          goalsFor: 0,
          goalsAgainst: 0,
          points: 0,
        },
      };
    })
  );

  return {
    ...baseLeague,
    clubs: [...baseLeague.clubs, ...hydratedPendingClubs],
  };
}

function mergeKnownPendingClubsSync(
  serverLeague: LeagueState,
  docPendingUids: string[],
  knownLocalClubs: Club[]
): LeagueState {
  const existingUserIds = new Set(
    serverLeague.clubs.map((c) => c.userId).filter((id): id is string => Boolean(id))
  );
  const missingUids = docPendingUids.filter((u) => !existingUserIds.has(u));
  if (missingUids.length === 0) return serverLeague;

  const knownByUid = new Map(
    knownLocalClubs
      .filter((c) => c.userId && c.status === 'pending')
      .map((c) => [c.userId!, c])
  );

  const additions: Club[] = [];
  for (const pUid of missingUids) {
    const known = knownByUid.get(pUid);
    if (known) {
      additions.push(known);
    } else {
      const profile = userProfileCache.get(pUid);
      const member = pendingMemberCache.get(`${serverLeague.id}__${pUid}`);
      const managerName = profile?.username ?? 'Mánager';
      const clubName =
        member?.clubName && member.clubName.trim().length >= 2
          ? member.clubName.trim()
          : `Club de ${managerName}`.slice(0, 40);
      const resolvedCrest = member?.crest ?? sanitizeClubCrestConfig();
      additions.push({
        id: `pending_${pUid}`,
        userId: pUid,
        managerName,
        isBot: false,
        status: 'pending',
        clubName,
        shortName: normalizeClubShortName(member?.shortName || clubName, buildShortName(clubName)),
        primaryColor: member?.primaryColor ?? '#1D4ED8',
        secondaryColor: member?.secondaryColor ?? '#FEF08A',
        crest: resolvedCrest,
        crestShape: resolvedCrest.shape,
        crestPattern: resolvedCrest.pattern,
        budget: serverLeague.initialBudget ?? DEFAULT_INITIAL_BUDGET,
        stadiumLevel: 1,
        ticketPrice: 'normal',
        fanHappiness: 70,
        sponsors: [{ ...SPONSOR_CATALOG[0], signedSeason: serverLeague.currentSeason }],
        tactics: { formation: '4-4-2', mentality: 'balanced', starterIds: [], benchIds: [] },
        standing: { played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, points: 0 },
      });
    }
  }

  return {
    ...serverLeague,
    clubs: [...serverLeague.clubs, ...additions],
  };
}

/**
 * Resilient Realtime subscription for all cloud leagues where `uid` is an approved member.
 * Automatically reconnects with exponential backoff if the listener encounters a transient error.
 */
export function subscribeUserCloudLeagues(
  uid: string,
  onUpdate: (leagues: LeagueState[]) => void,
  onConnectionError?: (message: string) => void,
  onListenerDisconnected?: () => void
): Unsubscribe {
  const path = 'leagues';
  const q = query(collection(db, path), where('memberUids', 'array-contains', uid));
  let latestSeq = 0;
  let disposed = false;
  let activeUnsub: Unsubscribe | null = null;
  let reconnectTimer: number | null = null;
  let retryAttempt = 0;

  const attach = () => {
    if (disposed) return;
    activeUnsub = onSnapshot(
      q,
      (snapshot) => {
        retryAttempt = 0;
        const seq = ++latestSeq;
        void (async () => {
          const list: LeagueState[] = [];
          for (const docSnap of snapshot.docs) {
            const data = docSnap.data();
            const baseLeague = unpackStateSnapshot(data?.stateSnapshot);
            if (!baseLeague) continue;
            const docPendingUids: string[] = Array.isArray(data.pendingUids)
              ? data.pendingUids.filter((id): id is string => typeof id === 'string' && id.length > 0)
              : [];
            const hydrated = await hydratePendingClubsForLeague(baseLeague, docPendingUids);
            list.push(hydrated);
          }

          if (!disposed && seq === latestSeq) {
            onUpdate(list);
          }
        })();
      },
      (error) => {
        console.error('Firestore Realtime listener interrupted, scheduling reconnect:', error);
        if (disposed) return;
        onListenerDisconnected?.();
        activeUnsub?.();
        activeUnsub = null;
        if (isNonRetryableFirestoreError(error)) {
          onConnectionError?.('Sincronización en tiempo real pausada por límite o permisos de Firestore.');
          return;
        }
        retryAttempt++;
        const delayMs = Math.min(15_000, 2_000 * Math.pow(2, retryAttempt - 1));
        if (retryAttempt === 1) {
          onConnectionError?.('Reconectando sincronización en tiempo real...');
        }
        reconnectTimer = window.setTimeout(() => {
          reconnectTimer = null;
          attach();
        }, delayMs);
      }
    );
  };

  attach();

  return () => {
    disposed = true;
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    activeUnsub?.();
    activeUnsub = null;
  };
}

/**
 * Lightweight version-check re-sync for focus/tab-change/polling backup.
 * Fetches the league doc and returns the hydrated LeagueState ONLY if server stateVersion,
 * currentRound, or pendingUids count differs from the local client (or if `force` is true).
 */
export async function fetchCloudLeagueIfChanged(
  leagueId: string,
  localStateVersion: number,
  localPendingCount: number,
  force = false
): Promise<{ changed: boolean; league?: LeagueState }> {
  try {
    const snap = await getDoc(doc(db, 'leagues', leagueId));
    if (!snap.exists()) return { changed: false };
    const data = snap.data();
    const serverVersion = extractStateVersion(data?.stateSnapshot);
    const docPendingUids: string[] = Array.isArray(data?.pendingUids)
      ? data.pendingUids.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : [];

    if (!force && serverVersion === localStateVersion && docPendingUids.length === localPendingCount) {
      return { changed: false };
    }

    const baseLeague = unpackStateSnapshot(data?.stateSnapshot);
    if (!baseLeague) return { changed: false };
    const hydrated = await hydratePendingClubsForLeague(baseLeague, docPendingUids);
    return { changed: true, league: hydrated };
  } catch (err) {
    console.error('Error checking cloud league version:', err);
    return { changed: false };
  }
}

export async function createCloudLeague(league: LeagueState): Promise<void> {
  const leaguePath = `leagues/${league.id}`;
  const codePath = `inviteCodes/${league.inviteCode}`;
  const memberUids = league.clubs
    .filter((c) => !c.isBot && c.status === 'approved' && c.userId)
    .map((c) => c.userId!)
    .slice(0, 24);

  const packed = packStateSnapshot({ ...league, stateVersion: league.stateVersion || 1 });

  try {
    guardFirestoreWrite('create_cloud_league');
    await setDoc(doc(db, 'leagues', league.id), {
      id: league.id,
      name: league.name.slice(0, 60),
      inviteCode: league.inviteCode,
      adminId: league.adminId,
      status: league.status,
      maxTeams: league.maxTeams,
      matchesPerDay: league.matchesPerDay,
      marketSize: league.marketSize,
      currentSeason: league.currentSeason,
      totalRounds: league.totalRounds,
      currentRound: league.currentRound,
      memberUids,
      pendingUids: [],
      stateSnapshot: packed,
      nextClassicSettleAt: (() => {
        const ms = computeNextClassicSettleAtMs(league);
        return ms !== null ? Timestamp.fromMillis(ms) : null;
      })(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof WriteCircuitBreakerError) throw error;
    handleFirestoreError(error, OperationType.CREATE, leaguePath);
  }

  try {
    guardFirestoreWrite('create_invite_code');
    await setDoc(doc(db, 'inviteCodes', league.inviteCode), {
      code: league.inviteCode,
      leagueId: league.id,
      leagueName: league.name.slice(0, 60),
      adminId: league.adminId,
      status: league.status,
    });
  } catch (error) {
    if (error instanceof WriteCircuitBreakerError) throw error;
    handleFirestoreError(error, OperationType.CREATE, codePath);
  }
}

/**
 * Atomic transactional cloud league update with optimistic concurrency (`stateVersion`):
 * - Uses Firestore `runTransaction` with `maxAttempts: 2` (never retries quota/permission/network errors).
 * - Guarded by client-side WriteRateCircuitBreaker (max 10 writes / 10s).
 * - Guarantees 1 single Firestore write per user action; only touches `inviteCodes/{code}` when
 *   league `status` or `name` actually changed.
 * - Packs the updated state in compact v3 format (6 index entries total, < 70 KiB for 10-team league).
 */
export async function commitCloudLeagueMutation(params: {
  leagueId: string;
  currentUid: string;
  expectedVersion: number;
  knownLocalClubs: Club[];
  conflictMode: MutationConflictMode;
  requireAdmin?: boolean;
  allowMemberInPreseason?: boolean;
  isSelfLeave?: boolean;
  actionName?: string;
  updater: (current: LeagueState) => LeagueState;
}): Promise<CloudCommitResult> {
  const {
    leagueId,
    currentUid,
    expectedVersion,
    knownLocalClubs,
    conflictMode,
    requireAdmin = false,
    allowMemberInPreseason = false,
    isSelfLeave = false,
    actionName = 'mutate_league',
    updater,
  } = params;
  const leagueRef = doc(db, 'leagues', leagueId);

  try {
    guardFirestoreWrite(actionName);

    let committedLeague: LeagueState | null = null;
    let writtenArchive: SeasonArchive | null = null;
    let inviteCodeToSync: { code: string; status: string; name: string; adminId: string } | null =
      null;
    let txAttempts = 0;

    await runTransaction(
      db,
      async (tx) => {
        txAttempts += 1;
        if (txAttempts > 2) {
          throw new Error('Máximo de reintentos de transacción alcanzado.');
        }

        const snap = await tx.get(leagueRef);
        if (!snap.exists()) {
          throw new Error('La liga no existe en el servidor.');
        }
        const data = snap.data();
        const isAdmin = data.adminId === currentUid;

        if (requireAdmin && !isAdmin) {
          throw new LeaguePermissionError(
            'Solo el administrador de la liga puede realizar esta acción.'
          );
        }

        if (!isAdmin && data.status !== 'active' && !allowMemberInPreseason && !isSelfLeave) {
          throw new LeaguePermissionError(
            'Solo el administrador puede modificar la liga mientras está en pretemporada.'
          );
        }

        const rawServerLeague = unpackStateSnapshot(data.stateSnapshot);
        if (!rawServerLeague) {
          throw new Error('No se pudo leer el estado actual de la liga en el servidor.');
        }

        const docPendingUids: string[] = Array.isArray(data.pendingUids)
          ? data.pendingUids.filter((id): id is string => typeof id === 'string' && id.length > 0)
          : [];
        const serverLeague = mergeKnownPendingClubsSync(
          rawServerLeague,
          docPendingUids,
          knownLocalClubs
        );

        const resolution = resolveOptimisticVersionUpdate(
          serverLeague,
          expectedVersion,
          conflictMode,
          updater
        );

        if (resolution.conflict) {
          throw new LeagueVersionConflictError(resolution.serverLeague);
        }

        const nextLeague = resolution.nextLeague;
        if (resolution.noOp) {
          committedLeague = nextLeague;
          inviteCodeToSync = null;
          return;
        }
        const packed = packStateSnapshot(nextLeague);
        const safeName = nextLeague.name.slice(0, 60);
        const nextSettleMs = computeNextClassicSettleAtMs(nextLeague);
        const nextClassicSettleAt = nextSettleMs !== null ? Timestamp.fromMillis(nextSettleMs) : null;
        const activeDraft = nextLeague.draftState?.status === 'active' ? nextLeague.draftState : null;
        const draftTurnDeadlineAt =
          activeDraft && Number.isFinite(activeDraft.turnDeadline)
            ? Timestamp.fromMillis(activeDraft.turnDeadline)
            : null;
        const activeDraftClub = activeDraft
          ? nextLeague.clubs.find((c) => c.id === activeDraft.activeClubId)
          : null;
        const draftActiveUid =
          activeDraftClub && !activeDraftClub.isBot && activeDraftClub.userId
            ? activeDraftClub.userId
            : null;

        if (isAdmin) {
          const memberUids = nextLeague.clubs
            .filter((c) => !c.isBot && c.status === 'approved' && c.userId)
            .map((c) => c.userId!)
            .slice(0, 24);
          const pendingUids = nextLeague.clubs
            .filter((c) => !c.isBot && c.status === 'pending' && c.userId)
            .map((c) => c.userId!)
            .slice(0, 24);

          tx.update(leagueRef, {
            name: safeName,
            adminId: nextLeague.adminId,
            status: nextLeague.status,
            maxTeams: nextLeague.maxTeams,
            matchesPerDay: nextLeague.matchesPerDay,
            marketSize: nextLeague.marketSize,
            currentSeason: nextLeague.currentSeason,
            totalRounds: nextLeague.totalRounds,
            currentRound: nextLeague.currentRound,
            memberUids,
            pendingUids,
            stateSnapshot: packed,
            nextClassicSettleAt,
            draftTurnDeadlineAt,
            draftActiveUid,
            updatedAt: serverTimestamp(),
          });

          // ONLY update inviteCodes doc if status, name or adminId actually changed
          const statusChanged = data.status !== nextLeague.status;
          const nameChanged = data.name !== safeName;
          const adminChanged = data.adminId !== nextLeague.adminId;
          if (statusChanged || nameChanged || adminChanged) {
            inviteCodeToSync = {
              code: nextLeague.inviteCode,
              status: nextLeague.status,
              name: safeName,
              adminId: nextLeague.adminId,
            };
          } else {
            inviteCodeToSync = null;
          }
        } else if (isSelfLeave) {
          const existingMembers: string[] = Array.isArray(data.memberUids)
            ? data.memberUids.filter((id): id is string => typeof id === 'string')
            : [];
          const nextMembers = existingMembers.filter((uid) => uid !== currentUid);
          tx.update(leagueRef, {
            memberUids: nextMembers,
            stateSnapshot: packed,
            draftTurnDeadlineAt,
            draftActiveUid,
            updatedAt: serverTimestamp(),
          });
        } else if (allowMemberInPreseason && data.status !== 'active') {
          tx.update(leagueRef, {
            stateSnapshot: packed,
            draftTurnDeadlineAt,
            draftActiveUid,
            updatedAt: serverTimestamp(),
          });
        } else if (data.status === 'active' && nextLeague.status === 'offseason') {
          // Non-admin silently settling final overdue Classic round into offseason (Action 2b in firestore.rules)
          tx.update(leagueRef, {
            stateSnapshot: packed,
            status: nextLeague.status,
            currentSeason: nextLeague.currentSeason,
            currentRound: nextLeague.currentRound,
            nextClassicSettleAt: null,
            draftTurnDeadlineAt,
            draftActiveUid,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.update(leagueRef, {
            stateSnapshot: packed,
            currentRound: nextLeague.currentRound,
            nextClassicSettleAt,
            updatedAt: serverTimestamp(),
          });
        }

        // Atomic Season Archive write inside the exact same transaction when closing a season (active -> offseason)
        if (serverLeague.status === 'active' && nextLeague.status === 'offseason') {
          const archive = buildSeasonArchive(nextLeague, getTrustedNow(), serverLeague.players);
          tx.set(
            doc(db, 'leagues', leagueId, 'seasonArchives', String(archive.season)),
            archive
          );
          writtenArchive = archive;
        } else {
          writtenArchive = null;
        }

        committedLeague = nextLeague;
      },
      { maxAttempts: 2 }
    );

    if (writtenArchive) {
      seedSeasonArchiveCache(leagueId, writtenArchive);
    }

    if (inviteCodeToSync) {
      const { code, status, name, adminId } = inviteCodeToSync;
      guardFirestoreWrite('sync_invite_code_status');
      await updateDoc(doc(db, 'inviteCodes', code), {
        status,
        leagueName: name,
        adminId,
      }).catch(() => {});
    }

    return {
      ok: true,
      league: committedLeague ?? undefined,
    };
  } catch (error) {
    if (error instanceof LeagueVersionConflictError) {
      return {
        ok: false,
        conflict: true,
        league: error.serverLeague,
        errorMessage:
          'La liga se actualizó por otro mánager, estado sincronizado. Vuelve a intentarlo si es necesario.',
      };
    }
    if (error instanceof LeaguePermissionError || error instanceof WriteCircuitBreakerError) {
      console.error('Blocked league mutation:', error);
      return {
        ok: false,
        errorMessage: error.message,
      };
    }
    console.error('Firestore transactional write FAILED (rolling back client state):', error);
    if (isNonRetryableFirestoreError(error)) {
      const msgLower = (error instanceof Error ? error.message : String(error)).toLowerCase();
      if (msgLower.includes('quota') || msgLower.includes('resource-exhausted')) {
        return {
          ok: false,
          errorMessage:
            'Límite diario de escrituras de Firestore alcanzado. Se ha restaurado el último estado confirmado.',
        };
      }
      if (msgLower.includes('permission')) {
        return {
          ok: false,
          errorMessage:
            'Permiso denegado por Firestore al guardar el cambio. Se ha restaurado el último estado confirmado.',
        };
      }
    }
    const detail = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      errorMessage: `No se pudo guardar en el servidor (${detail}). Se ha restaurado el último estado sincronizado.`,
    };
  }
}

export async function cleanupPendingMemberDoc(leagueId: string, pendingUid: string): Promise<void> {
  try {
    guardFirestoreWrite('cleanup_pending_member');
    await deleteDoc(doc(db, 'leagues', leagueId, 'members', `pending_${pendingUid}`));
    pendingMemberCache.delete(`${leagueId}__${pendingUid}`);
  } catch {
    // Non-fatal if doc did not exist
  }
}

/**
 * Cancels the current user's own pending join request in Firestore (Action 5b in firestore.rules)
 * and deletes their pending member subdocument.
 */
export async function cancelPendingCloudJoinRequest(
  leagueId: string,
  uid: string
): Promise<{ ok: boolean; errorMessage?: string }> {
  try {
    guardFirestoreWrite('cancel_pending_join');
    await updateDoc(doc(db, 'leagues', leagueId), {
      pendingUids: arrayRemove(uid),
      updatedAt: serverTimestamp(),
    });
    await cleanupPendingMemberDoc(leagueId, uid);
    return { ok: true };
  } catch (error) {
    console.error('Failed to cancel pending join request:', error);
    const detail = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      errorMessage: `No se pudo cancelar la solicitud (${detail}).`,
    };
  }
}

/**
 * Permanently deletes a league in Firestore along with its inviteCode doc and any
 * subdocuments inside `leagues/{leagueId}/members/*`.
 */
export async function deleteCloudLeague(
  leagueId: string,
  inviteCode: string,
  knownPendingUids: string[] = [],
  maxKnownSeason = 0
): Promise<{ ok: boolean; errorMessage?: string }> {
  try {
    // 1. Clean up any documents in leagues/{leagueId}/members/*
    try {
      const membersSnap = await getDocs(collection(db, 'leagues', leagueId, 'members'));
      await Promise.all(
        membersSnap.docs.map((memberDoc) => deleteDoc(memberDoc.ref).catch(() => {}))
      );
    } catch {
      // Fallback: delete known pending_{uid} docs individually if list was restricted
      await Promise.all(
        knownPendingUids.map((pUid) =>
          deleteDoc(doc(db, 'leagues', leagueId, 'members', `pending_${pUid}`)).catch(() => {})
        )
      );
    }

    // 1b. Clean up any documents in leagues/{leagueId}/seasonArchives/* (no orphaned subcollections)
    try {
      const archivesSnap = await getDocs(collection(db, 'leagues', leagueId, 'seasonArchives'));
      await Promise.all(
        archivesSnap.docs.map((archDoc) => deleteDoc(archDoc.ref).catch(() => {}))
      );
    } catch {
      const upperSeason = Math.max(0, Math.min(200, Math.floor(maxKnownSeason)));
      if (upperSeason > 0) {
        await Promise.all(
          Array.from({ length: upperSeason }, (_, i) => i + 1).map((s) =>
            deleteDoc(doc(db, 'leagues', leagueId, 'seasonArchives', String(s))).catch(() => {})
          )
        );
      }
    }
    clearLeagueSeasonArchiveCache(leagueId, false);

    // Clear module cache entries for this league
    for (const key of Array.from(pendingMemberCache.keys())) {
      if (key.startsWith(`${leagueId}__`)) {
        pendingMemberCache.delete(key);
      }
    }

    // 2. Delete inviteCodes/{inviteCode}
    if (inviteCode) {
      guardFirestoreWrite('delete_invite_code');
      await deleteDoc(doc(db, 'inviteCodes', inviteCode)).catch(() => {});
    }

    // 3. Delete leagues/{leagueId}
    guardFirestoreWrite('delete_league');
    await deleteDoc(doc(db, 'leagues', leagueId));

    return { ok: true };
  } catch (error) {
    console.error('Failed to delete cloud league:', error);
    const detail = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      errorMessage: `No se pudo eliminar la liga en el servidor (${detail}).`,
    };
  }
}

export async function lookupAndJoinCloudLeague(
  inviteCode: string,
  user: UserProfile,
  clubDetails?: {
    clubName: string;
    shortName?: string;
    primaryColor: string;
    secondaryColor: string;
    crest?: Partial<ClubCrestConfig>;
    crestShape?: CrestShape;
    crestPattern?: CrestPattern;
  }
): Promise<{ ok: boolean; message: string; leagueId?: string }> {
  const cleanCode = inviteCode.trim().toUpperCase();
  if (!/^[A-Z0-9-]{4,16}$/.test(cleanCode)) {
    return { ok: false, message: 'Formato de código inválido (ej. GOL-ABC123).' };
  }

  const codePath = `inviteCodes/${cleanCode}`;
  try {
    const codeSnap = await getDoc(doc(db, 'inviteCodes', cleanCode));
    if (!codeSnap.exists()) {
      return { ok: false, message: 'No existe ninguna liga con ese código de invitación.' };
    }
    const info = codeSnap.data() as {
      leagueId: string;
      leagueName: string;
      adminId: string;
      status: string;
    };
    if (info.adminId === user.uid) {
      return {
        ok: false,
        message: `Ya eres el administrador de "${info.leagueName}".`,
      };
    }
    if (info.status === 'active') {
      return {
        ok: false,
        message: `La liga "${info.leagueName}" ya está en temporada activa. Podrás entrar en la pretemporada.`,
      };
    }

    let alreadyPending = false;
    try {
      guardFirestoreWrite('join_league_request');
      await updateDoc(doc(db, 'leagues', info.leagueId), {
        pendingUids: arrayUnion(user.uid),
        updatedAt: serverTimestamp(),
      });
    } catch (updateErr) {
      if (updateErr instanceof WriteCircuitBreakerError) throw updateErr;
      const existingSnap = await getDoc(doc(db, 'leagues', info.leagueId)).catch(() => null);
      const existingData = existingSnap?.data();
      if (Array.isArray(existingData?.memberUids) && existingData.memberUids.includes(user.uid)) {
        return {
          ok: true,
          leagueId: info.leagueId,
          message: `Ya formas parte de "${info.leagueName}".`,
        };
      }
      if (Array.isArray(existingData?.pendingUids) && existingData.pendingUids.includes(user.uid)) {
        alreadyPending = true;
      } else {
        throw updateErr;
      }
    }

    const rawName = clubDetails?.clubName?.trim() || `Club de ${user.username}`;
    const safeClubName = rawName.length >= 2 ? rawName.slice(0, 40) : `Club ${rawName}`.slice(0, 40);
    const safeShortName = normalizeClubShortName(
      clubDetails?.shortName || safeClubName,
      buildShortName(safeClubName)
    );
    const safePrimary = clubDetails?.primaryColor || '#1D4ED8';
    const safeSecondary = clubDetails?.secondaryColor || '#FEF08A';
    const safeCrest = sanitizeClubCrestConfig(
      clubDetails?.crest,
      clubDetails?.crestShape,
      clubDetails?.crestPattern
    );
    const pendingDocId = `pending_${user.uid}`;
    try {
      guardFirestoreWrite('join_league_pending_doc');
      await setDoc(doc(db, 'leagues', info.leagueId, 'members', pendingDocId), {
        id: pendingDocId,
        leagueId: info.leagueId,
        userId: user.uid,
        isBot: false,
        status: 'pending',
        clubName: safeClubName,
        shortName: safeShortName,
        primaryColor: safePrimary,
        secondaryColor: safeSecondary,
        crest: safeCrest,
        crestShape: safeCrest.shape,
        crestPattern: safeCrest.pattern,
        budget: DEFAULT_INITIAL_BUDGET,
        stadiumLevel: 1,
        ticketPrice: 'normal',
        fanHappiness: 70,
        updatedAt: serverTimestamp(),
      });
      pendingMemberCache.set(`${info.leagueId}__${user.uid}`, {
        clubName: safeClubName,
        shortName: safeShortName,
        primaryColor: safePrimary,
        secondaryColor: safeSecondary,
        crest: safeCrest,
      });
    } catch {
      // Non-fatal if pending member doc already exists from a previous attempt
    }

    return {
      ok: true,
      leagueId: info.leagueId,
      message: alreadyPending
        ? `Tu solicitud para "${info.leagueName}" ya estaba registrada. Espera a que el administrador te acepte.`
        : `Solicitud enviada a "${info.leagueName}". Espera a que el administrador te acepte.`,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, codePath);
  }
}
