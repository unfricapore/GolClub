import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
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
import { db, handleFirestoreError, OperationType } from './firebase';

const DEMO_STORAGE_KEY = 'golclub_demo_leagues_v1';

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

export function subscribeUserCloudLeagues(
  uid: string,
  onUpdate: (leagues: LeagueState[]) => void
): Unsubscribe {
  const path = 'leagues';
  const q = query(collection(db, path), where('memberUids', 'array-contains', uid));
  let latestSeq = 0;

  // Cache pending user profiles & member requests during this subscription to avoid redundant reads
  const userProfileCache = new Map<string, { username: string }>();
  const pendingMemberCache = new Map<
    string,
    { clubName: string; primaryColor: string; secondaryColor: string } | null
  >();

  return onSnapshot(
    q,
    (snapshot) => {
      const seq = ++latestSeq;
      void (async () => {
        const list: LeagueState[] = [];

        for (const docSnap of snapshot.docs) {
          const data = docSnap.data();
          if (!data?.stateSnapshot) continue;

          const baseLeague = migrateLeagueState(data.stateSnapshot as LeagueState);
          const docPendingUids: string[] = Array.isArray(data.pendingUids)
            ? data.pendingUids.filter((id): id is string => typeof id === 'string' && id.length > 0)
            : [];

          // Hydrate any pendingUids from Firestore that are not yet inside stateSnapshot.clubs
          // (outsiders only have permission to append to pendingUids + create members/pending_{uid}, not edit stateSnapshot)
          const existingUserIds = new Set(
            baseLeague.clubs.map((c) => c.userId).filter((id): id is string => Boolean(id))
          );
          const missingPendingUids = docPendingUids.filter((pUid) => !existingUserIds.has(pUid));

          if (missingPendingUids.length === 0) {
            list.push(baseLeague);
            continue;
          }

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

          list.push({
            ...baseLeague,
            clubs: [...baseLeague.clubs, ...hydratedPendingClubs],
          });
        }

        if (seq === latestSeq) {
          onUpdate(list);
        }
      })();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createCloudLeague(league: LeagueState): Promise<void> {
  const leaguePath = `leagues/${league.id}`;
  const codePath = `inviteCodes/${league.inviteCode}`;
  const memberUids = league.clubs
    .filter((c) => !c.isBot && c.status === 'approved' && c.userId)
    .map((c) => c.userId!)
    .slice(0, 20);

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
      stateSnapshot: league,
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

export async function saveCloudLeagueState(league: LeagueState, currentUid: string): Promise<void> {
  const leaguePath = `leagues/${league.id}`;
  const isAdmin = league.adminId === currentUid;

  try {
    if (isAdmin) {
      const memberUids = league.clubs
        .filter((c) => !c.isBot && c.status === 'approved' && c.userId)
        .map((c) => c.userId!)
        .slice(0, 20);
      const pendingUids = league.clubs
        .filter((c) => !c.isBot && c.status === 'pending' && c.userId)
        .map((c) => c.userId!)
        .slice(0, 20);

      await updateDoc(doc(db, 'leagues', league.id), {
        name: league.name.slice(0, 60),
        status: league.status,
        maxTeams: league.maxTeams,
        matchesPerDay: league.matchesPerDay,
        marketSize: league.marketSize,
        currentSeason: league.currentSeason,
        totalRounds: league.totalRounds,
        currentRound: league.currentRound,
        memberUids,
        pendingUids,
        stateSnapshot: league,
        updatedAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'inviteCodes', league.inviteCode), {
        status: league.status,
        leagueName: league.name.slice(0, 60),
      }).catch(() => {});
    } else {
      await updateDoc(doc(db, 'leagues', league.id), {
        stateSnapshot: league,
        currentRound: league.currentRound,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, leaguePath);
  }
}

export async function cleanupPendingMemberDoc(leagueId: string, pendingUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'leagues', leagueId, 'members', `pending_${pendingUid}`));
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
      // If user already submitted a join request earlier, check if they are already member/pending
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

    // Store the requester's club name & colors in the members subcollection (allowed by firestore.rules)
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
