import {
  arrayUnion,
  collection,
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
import type { LeagueState, UserProfile } from '../types/game';
import { migrateLeagueState } from '../engine/calculations';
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

  try {
    await setDoc(
      doc(db, 'users', user.uid),
      {
        uid: user.uid,
        username: user.username.slice(0, 40),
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

export function subscribeUserCloudLeagues(
  uid: string,
  onUpdate: (leagues: LeagueState[]) => void
): Unsubscribe {
  const path = 'leagues';
  const q = query(collection(db, path), where('memberUids', 'array-contains', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: LeagueState[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (data?.stateSnapshot) {
          list.push(migrateLeagueState(data.stateSnapshot as LeagueState));
        }
      });
      onUpdate(list);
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

export async function lookupAndJoinCloudLeague(
  inviteCode: string,
  user: UserProfile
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
      status: string;
    };
    if (info.status === 'active') {
      return {
        ok: false,
        message: `La liga "${info.leagueName}" ya está en temporada activa. Podrás entrar en la pretemporada.`,
      };
    }

    await updateDoc(doc(db, 'leagues', info.leagueId), {
      pendingUids: arrayUnion(user.uid),
      updatedAt: serverTimestamp(),
    });

    return {
      ok: true,
      leagueId: info.leagueId,
      message: `Solicitud enviada a "${info.leagueName}". Espera a que el administrador te acepte.`,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, codePath);
  }
}
