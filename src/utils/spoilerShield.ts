import type { FeedEvent, LeagueState, MatchRecord } from '../types/game';

/**
 * ============================================================================
 * FOOTBITO — ANTI-SPOILER SHIELD & SEEN-MATCH TRACKER (100% localStorage)
 * ============================================================================
 * Zero Firestore writes. Works seamlessly in both Classic Mode and Arcade Mode.
 * - Preference key: `footbito_spoiler_free_{uid}` (with automatic migration from `golclub_*`)
 * - Seen matches key: `footbito_seen_matches_{leagueId}_{uid}` (scoped to currentSeason)
 */

export function getSpoilerFreeStorageKey(uid: string): string {
  return `footbito_spoiler_free_${uid}`;
}

export function getSeenMatchesStorageKey(leagueId: string, uid: string): string {
  return `footbito_seen_matches_${leagueId}_${uid}`;
}

export function loadSpoilerFreePreference(uid: string): boolean {
  if (typeof window === 'undefined' || !uid) return false;
  try {
    const key = getSpoilerFreeStorageKey(uid);
    const saved = window.localStorage.getItem(key);
    if (saved !== null) return saved === '1';
    const legacy = window.localStorage.getItem(`golclub_spoiler_free_${uid}`);
    if (legacy !== null) {
      window.localStorage.setItem(key, legacy);
      return legacy === '1';
    }
    return false;
  } catch {
    return false;
  }
}

export function saveSpoilerFreePreference(uid: string, enabled: boolean): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(getSpoilerFreeStorageKey(uid), enabled ? '1' : '0');
  } catch {
    // Ignore private-mode / quota errors
  }
}

interface StoredSeenMatchesPayload {
  season: number;
  ids: string[];
}

export function loadSeenMatchIds(leagueId: string, uid: string, currentSeason: number): Set<string> {
  if (typeof window === 'undefined' || !leagueId || !uid) return new Set();
  try {
    const key = getSeenMatchesStorageKey(leagueId, uid);
    let raw = window.localStorage.getItem(key);
    if (!raw) {
      const legacyRaw = window.localStorage.getItem(`golclub_seen_matches_${leagueId}_${uid}`);
      if (legacyRaw) {
        raw = legacyRaw;
        window.localStorage.setItem(key, legacyRaw);
      }
    }
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as StoredSeenMatchesPayload | string[];
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((id): id is string => typeof id === 'string'));
    }
    if (
      parsed &&
      typeof parsed === 'object' &&
      parsed.season === currentSeason &&
      Array.isArray(parsed.ids)
    ) {
      return new Set(parsed.ids.filter((id): id is string => typeof id === 'string'));
    }
    return new Set();
  } catch {
    return new Set();
  }
}

export function saveSeenMatchIds(
  leagueId: string,
  uid: string,
  currentSeason: number,
  ids: ReadonlySet<string>
): void {
  if (typeof window === 'undefined' || !leagueId || !uid) return;
  try {
    const payload: StoredSeenMatchesPayload = {
      season: currentSeason,
      ids: Array.from(ids).slice(-100),
    };
    window.localStorage.setItem(getSeenMatchesStorageKey(leagueId, uid), JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Returns all finished matches of `myClubId` in `league.currentSeason` that are not yet marked as seen,
 * ordered chronologically from oldest round to newest round so replays start in order.
 */
export function getUnseenFinishedClubMatches(
  league: LeagueState,
  myClubId: string,
  seenMatchIds: ReadonlySet<string>
): MatchRecord[] {
  if (!myClubId) return [];
  return league.matches
    .filter(
      (m) =>
        m.season === league.currentSeason &&
        m.status === 'finished' &&
        (m.homeClubId === myClubId || m.awayClubId === myClubId) &&
        !seenMatchIds.has(m.id)
    )
    .sort((a, b) => a.round - b.round || a.scheduledAt - b.scheduledAt);
}

/**
 * Returns the set of round numbers in `league.currentSeason` that must be spoiler-shielded
 * because `spoilerFreeEnabled` is true and the user still has >= 1 unseen finished match.
 */
export function getSpoilerProtectedRounds(
  league: LeagueState,
  myClubId: string,
  spoilerFreeEnabled: boolean,
  seenMatchIds: ReadonlySet<string>
): Set<number> {
  if (!spoilerFreeEnabled || !myClubId) return new Set();
  const unseen = getUnseenFinishedClubMatches(league, myClubId, seenMatchIds);
  return new Set(unseen.map((m) => m.round));
}

/**
 * Checks whether a League Social Feed entry might spoil the outcome of any unseen match
 * belonging to `protectedRounds`.
 */
export function isFeedEventSpoiler(
  ev: FeedEvent,
  protectedRounds: ReadonlySet<number>,
  myClubName?: string
): boolean {
  if (protectedRounds.size === 0) return false;
  const msg = ev.message;

  // Always shield match-category entries while any unseen match is pending
  if (ev.category === 'match') return true;

  // Check explicit round mentions ("Jornada X", "J X", "JX")
  for (const round of protectedRounds) {
    const roundRegex = new RegExp(`\\b(?:Jornada\\s+${round}|J${round})\\b`, 'i');
    if (roundRegex.test(msg)) {
      if (
        /liquidada|finalizada|resultado|victoria|empate|derrota|mvp|golead|campeón|consumible|resumen|\d+\s*[-–]\s*\d+/i.test(
          msg
        )
      ) {
        return true;
      }
    }
  }

  // Shield season-end summary or explicit scorelines / match outcome mentions while unseen matches exist
  if (/¡?Fin de la Temporada|Campeón:/i.test(msg)) return true;
  if (/\b\d+\s*[-–]\s*\d+\b/.test(msg) && /gan[óo]|empat|derrot|venci|partido|jornada|incomparecencia/i.test(msg)) {
    return true;
  }
  if (
    myClubName &&
    msg.toLowerCase().includes(myClubName.toLowerCase()) &&
    /victoria|empate|derrota|mvp|golead|liquidada|incomparecencia|0\s*[-–]\s*3|3\s*[-–]\s*0/i.test(msg)
  ) {
    return true;
  }

  return false;
}

/**
 * Returns whether a club mailbox message (specifically post-match consumable pack notices)
 * belongs to a spoiler-protected round and must mask its match result wording.
 */
export function isMailboxMessageSpoilerProtected(
  mailSeason: number,
  mailRound: number,
  currentSeason: number,
  protectedRounds: ReadonlySet<number>,
  consumablePackMatchday?: number
): boolean {
  if (protectedRounds.size === 0 || mailSeason !== currentSeason) return false;
  const roundToCheck = consumablePackMatchday ?? mailRound;
  return protectedRounds.has(roundToCheck);
}
