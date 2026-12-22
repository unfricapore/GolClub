import type { SeasonArchive } from '../types/game';

export const DEMO_SEASON_ARCHIVES_STORAGE_KEY = 'footbito_demo_archives';

// In-memory cache keyed by `${leagueId}:${season}` (`null` caches confirmed missing legacy seasons)
const archiveMemoryCache = new Map<string, SeasonArchive | null>();

function makeArchiveKey(leagueId: string, season: number): string {
  return `${leagueId}:${season}`;
}

function readDemoArchivesMap(): Record<string, SeasonArchive> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(DEMO_SEASON_ARCHIVES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, SeasonArchive>) : {};
  } catch {
    return {};
  }
}

function writeDemoArchivesMap(map: Record<string, SeasonArchive>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(DEMO_SEASON_ARCHIVES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota / SSR errors in Demo mode
  }
}

/**
 * Seeds the in-memory cache immediately after writing a new archive so subsequent views
 * pay 0 Firestore reads.
 */
export function seedSeasonArchiveCache(leagueId: string, archive: SeasonArchive): void {
  archiveMemoryCache.set(makeArchiveKey(leagueId, archive.season), archive);
}

/**
 * Saves a closed Demo season archive both in-memory and in `localStorage` (`footbito_demo_archives`).
 */
export function saveDemoSeasonArchive(leagueId: string, archive: SeasonArchive): void {
  const key = makeArchiveKey(leagueId, archive.season);
  archiveMemoryCache.set(key, archive);
  const map = readDemoArchivesMap();
  map[key] = archive;
  writeDemoArchivesMap(map);
}

/**
 * Clears cached archives for a deleted league (and its Demo localStorage entries when `isDemo`).
 */
export function clearLeagueSeasonArchiveCache(leagueId: string, isDemo = false): void {
  const prefix = `${leagueId}:`;
  for (const key of Array.from(archiveMemoryCache.keys())) {
    if (key.startsWith(prefix)) {
      archiveMemoryCache.delete(key);
    }
  }
  if (isDemo) {
    const map = readDemoArchivesMap();
    let changed = false;
    for (const key of Object.keys(map)) {
      if (key.startsWith(prefix)) {
        delete map[key];
        changed = true;
      }
    }
    if (changed) {
      writeDemoArchivesMap(map);
    }
  }
}

/**
 * Clears all Demo archives on Demo league reset.
 */
export function clearAllDemoSeasonArchives(): void {
  archiveMemoryCache.clear();
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(DEMO_SEASON_ARCHIVES_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Synchronous cache inspection helper (used by UI & tests to verify 0-read cache hits).
 */
export function getCachedSeasonArchive(
  leagueId: string,
  season: number
): SeasonArchive | null | undefined {
  const key = makeArchiveKey(leagueId, season);
  if (!archiveMemoryCache.has(key)) return undefined;
  return archiveMemoryCache.get(key) ?? null;
}

/**
 * Lazy-loading season archive fetcher with immutable in-memory caching:
 * - Zero automatic Firestore reads on app startup or during live gameplay.
 * - Queries `leagues/{leagueId}/seasonArchives/{season}` only when explicitly requested.
 * - Serves Demo leagues cleanly from memory / `localStorage` (`footbito_demo_archives`).
 */
export async function getSeasonArchive(
  leagueId: string,
  season: number,
  isDemo: boolean
): Promise<SeasonArchive | null> {
  if (!leagueId || !Number.isInteger(season) || season < 1) return null;
  const key = makeArchiveKey(leagueId, season);

  if (archiveMemoryCache.has(key)) {
    return archiveMemoryCache.get(key) ?? null;
  }

  if (isDemo) {
    const map = readDemoArchivesMap();
    const found = map[key] ?? null;
    archiveMemoryCache.set(key, found);
    return found;
  }

  try {
    const [{ doc, getDoc }, { db }] = await Promise.all([
      import('firebase/firestore'),
      import('./firebase'),
    ]);
    const snap = await getDoc(doc(db, 'leagues', leagueId, 'seasonArchives', String(season)));
    if (!snap.exists()) {
      archiveMemoryCache.set(key, null);
      return null;
    }
    const data = snap.data() as SeasonArchive;
    if (!data || data.version !== 1 || !Array.isArray(data.standings) || !Array.isArray(data.rounds)) {
      archiveMemoryCache.set(key, null);
      return null;
    }
    archiveMemoryCache.set(key, data);
    return data;
  } catch (err) {
    console.error(`Error fetching seasonArchive ${leagueId}/${season}:`, err);
    return null;
  }
}
