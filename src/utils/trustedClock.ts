/**
 * ============================================================================
 * FOOTBITO — ANTI-CHEAT TRUSTED SERVER CLOCK (`0 €`, zero backend)
 * ============================================================================
 * Synchronizes against the HTTP `Date` response header from the app's own
 * origin on startup and on `visibilitychange`, detects local wall-clock jumps
 * (> 10s vs monotonic `performance.now()`), and exposes `getTrustedNow()`.
 * Falls back cleanly to `Date.now()` in localhost / offline / Node test envs.
 */

const CLOCK_JUMP_THRESHOLD_MS = 10_000;
const MIN_RESYNC_INTERVAL_MS = 15_000;

let serverOffsetMs = 0;
let syncedWithServer = false;
let lastSyncAttemptMs = 0;
let syncInFlight: Promise<number> | null = null;
let testOffsetOverrideMs: number | null = null;

/**
 * Returns the current trusted UTC timestamp in ms.
 * Immune to local OS clock manipulation once synchronized with the HTTP `Date` header.
 */
export function getTrustedNow(): number {
  if (testOffsetOverrideMs !== null) {
    return Date.now() + testOffsetOverrideMs;
  }
  return Date.now() + serverOffsetMs;
}

export function getTrustedClockStatus(): { synced: boolean; offsetMs: number } {
  return {
    synced: syncedWithServer,
    offsetMs: testOffsetOverrideMs ?? serverOffsetMs,
  };
}

/**
 * Test-only hook to simulate clock offsets deterministically in unit tests.
 */
export function setTrustedClockOffsetForTest(offsetMs: number | null): void {
  testOffsetOverrideMs = offsetMs;
}

/**
 * Fetches `HEAD /?t=...` from the current origin and updates `serverOffsetMs`
 * from the HTTP `Date` header (compensating half round-trip latency).
 */
export async function syncTrustedClock(force = false): Promise<number> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return getTrustedNow();
  }
  const wallNow = Date.now();
  if (!force && syncInFlight) return syncInFlight;
  if (!force && syncedWithServer && wallNow - lastSyncAttemptMs < MIN_RESYNC_INTERVAL_MS) {
    return getTrustedNow();
  }

  lastSyncAttemptMs = wallNow;
  syncInFlight = (async () => {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      const url = `${window.location.origin}/?t=${Date.now()}`;
      const res = await fetch(url, { method: 'HEAD', cache: 'no-store' });
      const dateHeader = res.headers.get('Date') ?? res.headers.get('date');
      if (dateHeader) {
        const parsedUtc = Date.parse(dateHeader);
        if (Number.isFinite(parsedUtc) && parsedUtc > 1_600_000_000_000) {
          const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
          const halfRtt = Math.max(0, Math.min(2500, Math.round((t1 - t0) / 2)));
          serverOffsetMs = parsedUtc + halfRtt - Date.now();
          syncedWithServer = true;
        }
      }
    } catch {
      // Clean fallback: keep previous offset or 0 on localhost / offline
    } finally {
      syncInFlight = null;
    }
    return getTrustedNow();
  })();

  return syncInFlight;
}

/**
 * Starts background clock synchronization:
 * - Immediate HEAD sync on mount
 * - Re-sync whenever the tab returns to foreground (`visibilitychange`)
 * - 1-second watchdog detecting wall-clock jumps > 10s vs monotonic `performance.now()`
 */
export function startTrustedClockMonitor(): () => void {
  if (typeof window === 'undefined') return () => {};

  void syncTrustedClock(true);

  let lastWall = Date.now();
  let lastMono = typeof performance !== 'undefined' ? performance.now() : lastWall;

  const watchdogId = window.setInterval(() => {
    const curWall = Date.now();
    const curMono = typeof performance !== 'undefined' ? performance.now() : curWall;
    const wallDelta = curWall - lastWall;
    const monoDelta = curMono - lastMono;
    const drift = wallDelta - monoDelta;

    lastWall = curWall;
    lastMono = curMono;

    // Detect manual local clock tampering (> 10s jump forward or backward)
    if (Math.abs(drift) > CLOCK_JUMP_THRESHOLD_MS) {
      // Immediately neutralize the jump using monotonic elapsed time while re-syncing with server
      serverOffsetMs -= drift;
      void syncTrustedClock(true);
    }
  }, 1000);

  const handleVisibility = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      lastWall = Date.now();
      lastMono = typeof performance !== 'undefined' ? performance.now() : lastWall;
      void syncTrustedClock(true);
    }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibility);
  }

  return () => {
    window.clearInterval(watchdogId);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibility);
    }
  };
}
