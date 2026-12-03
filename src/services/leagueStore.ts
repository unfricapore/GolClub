import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { Club, LeagueState, UserProfile } from '../types/game';
import {
  DEFAULT_INITIAL_BUDGET,
  migrateLeagueState,
  SPONSOR_CATALOG,
} from '../engine/calculations';
import {
  extractStateVersion,
  packStateSnapshot,
  resolveOptimisticVersionUpdate,
  unpackStateSnapshot,
  type MutationConflictMode,
  type PackedStateSnapshotV2,
} from '../engine/syncCodec';
import { db, handleFirestoreError, OperationType } from './firebase';

export {
  extractStateVersion,
  packStateSnapshot,
  resolveOptimisticVersionUpdate,
  unpackStateSnapshot,
  type MutationConflictMode,
  type PackedStateSnapshotV2,
};

const DEMO_STORAGE_KEY = 'golclub_demo_leagues_v1';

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
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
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

  try {
    await setDoc(
      doc(db, 'users', user.uid),
      {
        uid: user.uid,
        username: safeUsername,
        avatarSeed: user.avatarSeed.slice(0, 64),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, publicPath);
  }

  if (user.email) {
    try {
      const privRef = doc(db, 'users', user.uid, 'private', 'info');
      const snap = await getDoc(privRef);
      if (!snap.exists()) {
        await setDoc(privRef, {
          uid: user.uid,
          email: user.email.slice(0, 160),
          createdAt: serverTimestamp(),
        });
      } else if (snap.data()?.email !== user.email) {
        await updateDoc(privRef, { email: user.email.slice(0, 160) });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, privatePath);
    }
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
  { clubName: string; primaryColor: string; secondaryColor: string } | null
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
            memberInfo = {
              clubName: typeof mData.clubName === 'string' ? mData.clubName : '',
              primaryColor:
                typeof mData.primaryColor === 'string' ? mData.primaryColor : '#1D4ED8',
              secondaryColor:
                typeof mData.secondaryColor === 'string' ? mData.secondaryColor : '#FEF08A',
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

      return {
        id: `pending_${pendingUid}`,
        userId: pendingUid,
        managerName: profile.username,
        isBot: false,
        status: 'pending',
        clubName,
        shortName: buildShortName(clubName),
        primaryColor: memberInfo?.primaryColor ?? '#1D4ED8',
        secondaryColor: memberInfo?.secondaryColor ?? '#FEF08A',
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
      additions.push({
        id: `pending_${pUid}`,
        userId: pUid,
        managerName,
        isBot: false,
        status: 'pending',
        clubName,
        shortName: buildShortName(clubName),
        primaryColor: member?.primaryColor ?? '#1D4ED8',
        secondaryColor: member?.secondaryColor ?? '#FEF08A',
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
  onConnectionError?: (message: string) => void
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
        activeUnsub?.();
        activeUnsub = null;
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
    .slice(0, 20);

  const packed = packStateSnapshot({ ...league, stateVersion: league.stateVersion || 1 });

  try {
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
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, leaguePath);
  }

  try {
    await setDoc(doc(db, 'inviteCodes', league.inviteCode), {
      code: league.inviteCode,
      leagueId: league.id,
      leagueName: league.name.slice(0, 60),
      adminId: league.adminId,
      status: league.status,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, codePath);
  }
}

/**
 * Atomic transactional cloud league update with optimistic concurrency (`stateVersion`):
 * - Uses Firestore `runTransaction` to read the latest server state atomically before writing.
 * - `strict_conflict`: aborts if another manager changed `stateVersion`, returning the fresh server
 *   state so the client syncs without overwriting.
 * - `merge_retry`: re-applies `updater` onto the latest server state inside the transaction so
 *   concurrent individual actions (bids, tactics, training) merge cleanly without clobbering.
 * - Enforces `requireAdmin` against `data.adminId === currentUid` inside the transaction.
 * - Packs the updated state in compact v2 format (6 index entries total) so writes never hit
 *   Firestore's 40,000 index-entry limit or 1 MiB blob limit.
 */
export async function commitCloudLeagueMutation(params: {
  leagueId: string;
  currentUid: string;
  expectedVersion: number;
  knownLocalClubs: Club[];
  conflictMode: MutationConflictMode;
  requireAdmin?: boolean;
  updater: (current: LeagueState) => LeagueState;
}): Promise<CloudCommitResult> {
  const {
    leagueId,
    currentUid,
    expectedVersion,
    knownLocalClubs,
    conflictMode,
    requireAdmin = false,
    updater,
  } = params;
  const leagueRef = doc(db, 'leagues', leagueId);

  try {
    let committedLeague: LeagueState | null = null;
    let inviteCodeToSync: { code: string; status: string; name: string } | null = null;

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(leagueRef);
      if (!snap.exists()) {
        throw new Error('La liga no existe en el servidor.');
      }
      const data = snap.data();
      const isAdmin = data.adminId === currentUid;

      if (requireAdmin && !isAdmin) {
        throw new LeaguePermissionError('Solo el administrador de la liga puede realizar esta acción.');
      }

      if (!isAdmin && data.status !== 'active') {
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
      const packed = packStateSnapshot(nextLeague);

      if (isAdmin) {
        const memberUids = nextLeague.clubs
          .filter((c) => !c.isBot && c.status === 'approved' && c.userId)
          .map((c) => c.userId!)
          .slice(0, 20);
        const pendingUids = nextLeague.clubs
          .filter((c) => !c.isBot && c.status === 'pending' && c.userId)
          .map((c) => c.userId!)
          .slice(0, 20);

        tx.update(leagueRef, {
          name: nextLeague.name.slice(0, 60),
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
          updatedAt: serverTimestamp(),
        });

        inviteCodeToSync = {
          code: nextLeague.inviteCode,
          status: nextLeague.status,
          name: nextLeague.name.slice(0, 60),
        };
      } else {
        tx.update(leagueRef, {
          stateSnapshot: packed,
          currentRound: nextLeague.currentRound,
          updatedAt: serverTimestamp(),
        });
      }

      committedLeague = nextLeague;
    });

    if (inviteCodeToSync) {
      const { code, status, name } = inviteCodeToSync;
      void updateDoc(doc(db, 'inviteCodes', code), {
        status,
        leagueName: name,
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
    if (error instanceof LeaguePermissionError) {
      console.error('Permission blocked on league mutation:', error);
      return {
        ok: false,
        errorMessage: error.message,
      };
    }
    console.error('Firestore transactional write FAILED (rolling back client state):', error);
    const detail = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      errorMessage: `No se pudo guardar en el servidor (${detail}). Se ha restaurado el último estado sincronizado.`,
    };
  }
}

export async function cleanupPendingMemberDoc(leagueId: string, pendingUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'leagues', leagueId, 'members', `pending_${pendingUid}`));
    pendingMemberCache.delete(`${leagueId}__${pendingUid}`);
  } catch {
    // Non-fatal if doc did not exist
  }
}

export async function lookupAndJoinCloudLeague(
  inviteCode: string,
  user: UserProfile,
  clubDetails?: {
    clubName: string;
    primaryColor: string;
    secondaryColor: string;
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
      await updateDoc(doc(db, 'leagues', info.leagueId), {
        pendingUids: arrayUnion(user.uid),
        updatedAt: serverTimestamp(),
      });
    } catch (updateErr) {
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
    const pendingDocId = `pending_${user.uid}`;
    try {
      await setDoc(doc(db, 'leagues', info.leagueId, 'members', pendingDocId), {
        id: pendingDocId,
        leagueId: info.leagueId,
        userId: user.uid,
        isBot: false,
        status: 'pending',
        clubName: safeClubName,
        primaryColor: clubDetails?.primaryColor || '#1D4ED8',
        secondaryColor: clubDetails?.secondaryColor || '#FEF08A',
        budget: DEFAULT_INITIAL_BUDGET,
        stadiumLevel: 1,
        ticketPrice: 'normal',
        fanHappiness: 70,
        updatedAt: serverTimestamp(),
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
