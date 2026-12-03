import type { LeagueState } from '../types/game';
import { compactLeagueForStorage, migrateLeagueState } from './calculations';

export interface PackedStateSnapshotV2 {
  v: 2;
  stateVersion: number;
  json: string;
}

export type MutationConflictMode = 'merge_retry' | 'strict_conflict';

/**
 * Packs a LeagueState into a compact v2 Firestore map ({ v: 2, stateVersion, json }).
 * Keeping the JSON inside a single string field reduces Firestore index entries from
 * 40,000+ (hard limit hit at Round 3) down to just 6 index entries total while remaining
 * a valid `map` under firestore.rules.
 */
export function packStateSnapshot(league: LeagueState): PackedStateSnapshotV2 {
  const compacted = compactLeagueForStorage(league);
  const stateVersion =
    typeof compacted.stateVersion === 'number' && compacted.stateVersion >= 1
      ? Math.floor(compacted.stateVersion)
      : 1;
  const normalized: LeagueState = { ...compacted, stateVersion };
  return {
    v: 2,
    stateVersion,
    json: JSON.stringify(normalized),
  };
}

/**
 * Extracts stateVersion in O(1) without JSON.parse when possible.
 */
export function extractStateVersion(raw: unknown): number {
  if (!raw || typeof raw !== 'object') return 1;
  const rec = raw as Record<string, unknown>;
  if (
    typeof rec.stateVersion === 'number' &&
    Number.isFinite(rec.stateVersion) &&
    rec.stateVersion >= 1
  ) {
    return Math.floor(rec.stateVersion);
  }
  return 1;
}

/**
 * Retrocompatibly unpacks either a v2 compact envelope ({ v: 2, stateVersion, json })
 * or a legacy raw LeagueState map already saved in Firestore.
 */
export function unpackStateSnapshot(raw: unknown): LeagueState | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  if (rec.v === 2 && typeof rec.json === 'string') {
    try {
      const parsed = JSON.parse(rec.json) as LeagueState;
      const migrated = migrateLeagueState(parsed);
      const version = extractStateVersion(rec);
      return {
        ...migrated,
        stateVersion: Math.max(migrated.stateVersion, version),
      };
    } catch (err) {
      console.error('Error unpacking v2 stateSnapshot JSON:', err);
      return null;
    }
  }
  return migrateLeagueState(raw as LeagueState);
}

/**
 * Pure optimistic concurrency resolver shared by Firestore transactions and unit tests.
 */
export function resolveOptimisticVersionUpdate(
  serverLeague: LeagueState,
  expectedVersion: number,
  conflictMode: MutationConflictMode,
  updater: (current: LeagueState) => LeagueState
): { conflict: true; serverLeague: LeagueState } | { conflict: false; nextLeague: LeagueState } {
  const serverVersion =
    typeof serverLeague.stateVersion === 'number' && serverLeague.stateVersion >= 1
      ? Math.floor(serverLeague.stateVersion)
      : 1;

  if (serverVersion !== expectedVersion && conflictMode === 'strict_conflict') {
    return {
      conflict: true,
      serverLeague: { ...serverLeague, stateVersion: serverVersion },
    };
  }

  const updated = updater({ ...serverLeague, stateVersion: serverVersion });
  const compacted = compactLeagueForStorage(updated);
  return {
    conflict: false,
    nextLeague: {
      ...compacted,
      stateVersion: serverVersion + 1,
    },
  };
}
