import type {
  Club,
  ClubCrestConfig,
  CountryCode,
  LeagueState,
  MatchEvent,
  MatchRecord,
  Player,
  PlayerHealthStatus,
  PlayerProgression,
  PlayerProgressionEvent,
  PlayerProgressionSource,
  PlayerStats,
  Position,
  SuspensionReason,
} from '../types/game';
import {
  calculateMarketValue,
  calculatePlayerTier,
  calculateSeasonSalary,
  compactLeagueForStorage,
  DEFAULT_CLUB_CREST_CONFIG,
  migrateLeagueState,
  resolveClubCrestConfig,
} from './calculations';

export interface PackedStateSnapshotV2 {
  v: 2 | 3 | 4;
  stateVersion: number;
  json: string;
}

export type MutationConflictMode = 'merge_retry' | 'strict_conflict';

// Legacy v3 tuple (pre-nationality/age): kept strictly for retrocompatible unpacking of existing Firestore docs
type CompactPlayerTupleV3 =
  | [
      string, // 0: id
      string, // 1: ownerClubId ('' => null)
      string, // 2: name
      Position, // 3: position
      string, // 4: avatarSeed
      number, // 5: gk
      number, // 6: def
      number, // 7: pas
      number, // 8: dri
      number, // 9: atk
      number, // 10: ovr
      number, // 11: stamina
    ]
  | [
      string,
      string,
      string,
      Position,
      string,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      0 | 1, // 12: isForSale
      number | null, // 13: cpuOfferAmount
    ];

// Compact progression tuple for v4 players (only persisted when player has progression history)
// Event: [season, round, srcStatCode (srcIdx*5 + statIdx), delta, ovrAfter, ovrDelta (0 if unchanged), ratingTenths?]
type CompactProgEventTuple =
  | [number, number, number, number, number] // ovrBefore === ovrAfter, no matchRating
  | [number, number, number, number, number, number] // with ovrBefore (or ratingTenths via ovrDelta)
  | [number, number, number, number, number, number, number]; // with ovrDelta AND ratingTenths

type CompactProgressionTuple = [
  number, // baseOvr
  [number, number, number, number, number], // [atk, def, gk, pas, dri] cumulative deltas
  CompactProgEventTuple[],
];

const PROG_SOURCES: PlayerProgressionSource[] = ['match', 'training', 'age'];
const PROG_STAT_KEYS: (keyof PlayerStats)[] = ['atk', 'def', 'gk', 'pas', 'dri'];

function encodeProgression(prog: PlayerProgression): CompactProgressionTuple {
  const deltas: [number, number, number, number, number] = [
    prog.statDeltas.atk,
    prog.statDeltas.def,
    prog.statDeltas.gk,
    prog.statDeltas.pas,
    prog.statDeltas.dri,
  ];
  const events: CompactProgEventTuple[] = prog.events.map((ev) => {
    const srcIdx = Math.max(0, PROG_SOURCES.indexOf(ev.source));
    const statIdx = Math.max(0, PROG_STAT_KEYS.indexOf(ev.statKey));
    const code = srcIdx * 5 + statIdx;
    const ovrDelta = ev.ovrAfter - ev.ovrBefore;
    if (typeof ev.matchRating === 'number') {
      return [
        ev.season,
        ev.round,
        code,
        ev.delta,
        ev.ovrAfter,
        ovrDelta,
        Math.round(ev.matchRating * 10),
      ];
    }
    if (ovrDelta !== 0) {
      return [ev.season, ev.round, code, ev.delta, ev.ovrAfter, ovrDelta];
    }
    return [ev.season, ev.round, code, ev.delta, ev.ovrAfter];
  });
  return [prog.baseOvr, deltas, events];
}

function decodeProgression(raw: CompactProgressionTuple): PlayerProgression {
  const [baseOvr, deltas, rawEvents] = raw;
  const events: PlayerProgressionEvent[] = Array.isArray(rawEvents)
    ? rawEvents.map((t) => {
        const code = t[2] ?? 0;
        const srcIdx = Math.floor(code / 5);
        const statIdx = code % 5;
        const ovrAfter = t[4];
        const ovrDelta = t.length > 5 && typeof t[5] === 'number' ? t[5] : 0;
        return {
          season: t[0],
          round: t[1],
          source: PROG_SOURCES[srcIdx] ?? 'match',
          statKey: PROG_STAT_KEYS[statIdx] ?? 'atk',
          delta: t[3],
          ovrBefore: ovrAfter - ovrDelta,
          ovrAfter,
          ...(t.length > 6 && typeof t[6] === 'number' ? { matchRating: t[6] / 10 } : {}),
        };
      })
    : [];
  return {
    baseOvr,
    statDeltas: {
      atk: deltas?.[0] ?? 0,
      def: deltas?.[1] ?? 0,
      gk: deltas?.[2] ?? 0,
      pas: deltas?.[3] ?? 0,
      dri: deltas?.[4] ?? 0,
    },
    events,
  };
}

// Compact medical + disciplinary + retirement tuple (omitted completely for healthy/clean non-retiring players => 0 extra bytes):
// [healthCode (0=healthy,1=knock,2=injured), injuryRounds, yellowCards, suspRounds, suspReasonCode (0..3), injuryType?, retiringFlag?]
type CompactMedDiscTuple =
  | [0 | 1 | 2, number, number, number, 0 | 1 | 2 | 3]
  | [0 | 1 | 2, number, number, number, 0 | 1 | 2 | 3, string]
  | [0 | 1 | 2, number, number, number, 0 | 1 | 2 | 3, string, 1]
  | [0 | 1 | 2, number, number, number, 0 | 1 | 2 | 3, string, 0 | 1, 1];

const HEALTH_CODES: PlayerHealthStatus[] = ['healthy', 'knock', 'injured'];
const SUSP_REASONS: (SuspensionReason | undefined)[] = [
  undefined,
  'red_direct',
  'double_yellow',
  'yellow_accumulation',
];

function encodeMedDisc(p: Player): CompactMedDiscTuple | null {
  const health: PlayerHealthStatus =
    p.healthStatus === 'injured' || (p.injuryRoundsRemaining ?? 0) > 0
      ? 'injured'
      : p.healthStatus === 'knock'
        ? 'knock'
        : 'healthy';
  const injRounds = health === 'injured' ? Math.max(1, Math.floor(p.injuryRoundsRemaining ?? 1)) : 0;
  const yellows = Math.max(0, Math.floor(p.yellowCardsSeason ?? 0));
  const suspRounds = Math.max(0, Math.floor(p.suspensionRoundsRemaining ?? 0));
  const retiring: 0 | 1 = p.retiringAfterSeason ? 1 : 0;
  const franchise = Boolean(p.isFranchisePlayer);
  const healthCode = (health === 'injured' ? 2 : health === 'knock' ? 1 : 0) as 0 | 1 | 2;
  if (
    healthCode === 0 &&
    injRounds === 0 &&
    yellows === 0 &&
    suspRounds === 0 &&
    retiring === 0 &&
    !franchise
  ) {
    return null;
  }
  const reasonIdx =
    suspRounds > 0 && p.suspensionReason
      ? Math.max(1, SUSP_REASONS.indexOf(p.suspensionReason))
      : suspRounds > 0
        ? 1
        : 0;
  const suspReasonCode = reasonIdx as 0 | 1 | 2 | 3;
  const injLabel = healthCode !== 0 && p.injuryType ? p.injuryType : '';
  if (franchise) {
    return [healthCode, injRounds, yellows, suspRounds, suspReasonCode, injLabel, retiring, 1];
  }
  if (retiring === 1) {
    return [healthCode, injRounds, yellows, suspRounds, suspReasonCode, injLabel, 1];
  }
  if (injLabel) {
    return [healthCode, injRounds, yellows, suspRounds, suspReasonCode, injLabel];
  }
  return [healthCode, injRounds, yellows, suspRounds, suspReasonCode];
}

function decodeMedDisc(raw?: CompactMedDiscTuple): Pick<
  Player,
  | 'healthStatus'
  | 'injuryType'
  | 'injuryRoundsRemaining'
  | 'yellowCardsSeason'
  | 'suspensionRoundsRemaining'
  | 'suspensionReason'
  | 'retiringAfterSeason'
  | 'isFranchisePlayer'
> {
  if (!raw) {
    return {
      healthStatus: 'healthy',
      injuryRoundsRemaining: 0,
      yellowCardsSeason: 0,
      suspensionRoundsRemaining: 0,
    };
  }
  const healthStatus = HEALTH_CODES[raw[0]] ?? 'healthy';
  const injuryRoundsRemaining = healthStatus === 'injured' ? Math.max(1, raw[1] ?? 1) : 0;
  const yellowCardsSeason = Math.max(0, raw[2] ?? 0);
  const suspensionRoundsRemaining = Math.max(0, raw[3] ?? 0);
  const suspensionReason = suspensionRoundsRemaining > 0 ? SUSP_REASONS[raw[4]] : undefined;
  const injuryType = healthStatus !== 'healthy' && raw.length > 5 && raw[5] ? raw[5] : undefined;
  const retiringAfterSeason = raw.length > 6 && raw[6] === 1;
  const isFranchisePlayer = raw.length > 7 && raw[7] === 1;
  return {
    healthStatus,
    injuryRoundsRemaining,
    yellowCardsSeason,
    suspensionRoundsRemaining,
    ...(injuryType ? { injuryType } : {}),
    ...(suspensionReason ? { suspensionReason } : {}),
    ...(retiringAfterSeason ? { retiringAfterSeason: true } : {}),
    ...(isFranchisePlayer ? { isFranchisePlayer: true } : {}),
  };
}

// Compact v4 tuple: persists nationality & age alongside stats to minimize Firestore Enterprise Write Units (1 unit / KiB)
type CompactPlayerTupleV4 =
  | [
      string, // 0: id
      string, // 1: ownerClubId ('' => null)
      string, // 2: name
      Position, // 3: position
      string, // 4: avatarSeed
      number, // 5: gk
      number, // 6: def
      number, // 7: pas
      number, // 8: dri
      number, // 9: atk
      number, // 10: ovr
      number, // 11: stamina
      CountryCode, // 12: nationality
      number, // 13: age
    ]
  | [
      string,
      string,
      string,
      Position,
      string,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      CountryCode, // 12: nationality
      number, // 13: age
      0 | 1, // 14: isForSale
      number | null, // 15: cpuOfferAmount
    ]
  | [
      string,
      string,
      string,
      Position,
      string,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      CountryCode, // 12: nationality
      number, // 13: age
      0 | 1, // 14: isForSale
      number | null, // 15: cpuOfferAmount
      CompactProgressionTuple | null, // 16: optional player progression history
    ]
  | [
      string,
      string,
      string,
      Position,
      string,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      CountryCode, // 12: nationality
      number, // 13: age
      0 | 1, // 14: isForSale
      number | null, // 15: cpuOfferAmount
      CompactProgressionTuple | null, // 16: optional player progression history
      CompactMedDiscTuple, // 17: optional medical & disciplinary status
    ];

type CompactGoalTuple =
  | [number, 0 | 1, 0 | 1, string, string] // minute, isPenalty, isAway, playerId, playerName
  | [number, 0 | 1, 0 | 1, string, string, string]; // + assistPlayerName

type CompactMatchEntry =
  | ['s', string, number, number, string, string, number] // scheduled match
  | [
      'f',
      string,
      number,
      number,
      string,
      string,
      number,
      number,
      number,
      CompactGoalTuple[],
    ] // old finished match (goals + score; analytics reconstructed on demand)
  | ['o', MatchRecord]; // live or recent finished match (full timeline/analytics/economics)

interface CompactLeagueWireV3 extends Omit<LeagueState, 'players' | 'matches'> {
  _p: CompactPlayerTupleV3[];
  _m: CompactMatchEntry[];
}

interface CompactLeagueWireV4 extends Omit<LeagueState, 'players' | 'matches'> {
  _p: CompactPlayerTupleV4[];
  _m: CompactMatchEntry[];
}

function encodePlayerV4(p: Player): CompactPlayerTupleV4 {
  const base: [
    string,
    string,
    string,
    Position,
    string,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    CountryCode,
    number,
  ] = [
    p.id,
    p.ownerClubId ?? '',
    p.name,
    p.position,
    p.avatarSeed.startsWith(`${p.id}_`) ? `~${p.avatarSeed.slice(p.id.length + 1)}` : p.avatarSeed,
    p.stats.gk,
    p.stats.def,
    p.stats.pas,
    p.stats.dri,
    p.stats.atk,
    p.ovr,
    p.stamina,
    p.nationality,
    p.age,
  ];
  const hasProgression = Boolean(
    p.progression &&
      (p.progression.events.length > 0 ||
        p.progression.statDeltas.atk !== 0 ||
        p.progression.statDeltas.def !== 0 ||
        p.progression.statDeltas.gk !== 0 ||
        p.progression.statDeltas.pas !== 0 ||
        p.progression.statDeltas.dri !== 0)
  );
  const medDisc = encodeMedDisc(p);
  if (medDisc) {
    return [
      ...base,
      p.isForSale ? 1 : 0,
      p.cpuOfferAmount ?? null,
      hasProgression && p.progression ? encodeProgression(p.progression) : null,
      medDisc,
    ];
  }
  if (hasProgression && p.progression) {
    return [
      ...base,
      p.isForSale ? 1 : 0,
      p.cpuOfferAmount ?? null,
      encodeProgression(p.progression),
    ];
  }
  if (p.isForSale || p.cpuOfferAmount !== null) {
    return [...base, p.isForSale ? 1 : 0, p.cpuOfferAmount ?? null];
  }
  return base;
}

function decodePlayerV4(t: CompactPlayerTupleV4): Player {
  const ovr = t[10];
  const rawProg = t.length > 16 ? t[16] : undefined;
  const rawMedDisc = t.length > 17 ? t[17] : undefined;
  const medDisc = decodeMedDisc(rawMedDisc);
  return {
    id: t[0],
    ownerClubId: t[1] || null,
    name: t[2],
    position: t[3],
    avatarSeed: t[4].startsWith('~') ? `${t[0]}_${t[4].slice(1)}` : t[4],
    stats: {
      gk: t[5],
      def: t[6],
      pas: t[7],
      dri: t[8],
      atk: t[9],
    },
    ovr,
    tier: calculatePlayerTier(ovr),
    marketValue: calculateMarketValue(ovr),
    seasonSalary: calculateSeasonSalary(ovr),
    stamina: t[11],
    nationality: t[12],
    age: t[13],
    isForSale: t.length > 14 ? t[14] === 1 : false,
    cpuOfferAmount: t.length > 15 && typeof t[15] === 'number' ? t[15] : null,
    ...(rawProg ? { progression: decodeProgression(rawProg) } : {}),
    ...medDisc,
  };
}

function decodePlayerV3Legacy(t: CompactPlayerTupleV3): Player {
  const ovr = t[10];
  return {
    id: t[0],
    ownerClubId: t[1] || null,
    name: t[2],
    position: t[3],
    avatarSeed: t[4].startsWith('~') ? `${t[0]}_${t[4].slice(1)}` : t[4],
    stats: {
      gk: t[5],
      def: t[6],
      pas: t[7],
      dri: t[8],
      atk: t[9],
    },
    ovr,
    tier: calculatePlayerTier(ovr),
    marketValue: calculateMarketValue(ovr),
    seasonSalary: calculateSeasonSalary(ovr),
    stamina: t[11],
    // Sentinel invalid values intentionally backfilled deterministically by migrateLeagueState
    nationality: '' as CountryCode,
    age: Number.NaN,
    isForSale: t.length > 12 ? t[12] === 1 : false,
    cpuOfferAmount: t.length > 13 && typeof t[13] === 'number' ? t[13] : null,
  };
}

function encodeMatch(m: MatchRecord, livePlayerIds?: ReadonlySet<string>): CompactMatchEntry {
  if (m.status === 'scheduled' && m.timeline.length === 0 && !m.analytics && !m.economics) {
    return ['s', m.id, m.season, m.round, m.homeClubId, m.awayClubId, m.scheduledAt];
  }
  if (m.status === 'finished' && !m.analytics && !m.economics && !m.forfeit) {
    const goals: CompactGoalTuple[] = m.timeline
      .filter((ev) => ev.kind === 'goal' || ev.kind === 'penalty_goal')
      .map((ev) => {
        const isPen: 0 | 1 = ev.kind === 'penalty_goal' || ev.isPenalty ? 1 : 0;
        const isAway: 0 | 1 = ev.team === 'away' ? 1 : 0;
        const pId = ev.playerId ?? '';
        // Omit redundant scorer name on wire when pId is present in live players (restored losslessly on decode)
        const pName = pId && livePlayerIds?.has(pId) ? '' : ev.playerName ?? '';
        if (ev.assistPlayerName) {
          return [ev.minute, isPen, isAway, pId, pName, ev.assistPlayerName];
        }
        return [ev.minute, isPen, isAway, pId, pName];
      });
    return [
      'f',
      m.id,
      m.season,
      m.round,
      m.homeClubId,
      m.awayClubId,
      m.scheduledAt,
      m.homeScore,
      m.awayScore,
      goals,
    ];
  }
  return ['o', m];
}

function decodeMatch(
  entry: CompactMatchEntry,
  playerNameById?: ReadonlyMap<string, string>
): MatchRecord {
  if (entry[0] === 's') {
    return {
      id: entry[1],
      season: entry[2],
      round: entry[3],
      homeClubId: entry[4],
      awayClubId: entry[5],
      scheduledAt: entry[6],
      status: 'scheduled',
      homeScore: 0,
      awayScore: 0,
      timeline: [],
    };
  }
  if (entry[0] === 'f') {
    let runningHome = 0;
    let runningAway = 0;
    const timeline: MatchEvent[] = entry[9].map((g) => {
      const isPen = g[1] === 1;
      const team: 'home' | 'away' = g[2] === 1 ? 'away' : 'home';
      if (team === 'home') runningHome += 1;
      else runningAway += 1;
      const pId = g[3] || undefined;
      const pName = g[4] || (pId ? playerNameById?.get(pId) : undefined);
      const ev: MatchEvent = {
        minute: g[0],
        kind: isPen ? 'penalty_goal' : 'goal',
        team,
        ballZone: 0,
        ballY: 0.5,
        playerId: pId,
        playerName: pName,
        isPenalty: isPen || undefined,
        text: '',
        homeScore: runningHome,
        awayScore: runningAway,
      };
      if (g.length > 5 && g[5]) {
        ev.assistPlayerName = g[5];
      }
      return ev;
    });
    return {
      id: entry[1],
      season: entry[2],
      round: entry[3],
      homeClubId: entry[4],
      awayClubId: entry[5],
      scheduledAt: entry[6],
      status: 'finished',
      homeScore: entry[7],
      awayScore: entry[8],
      timeline,
    };
  }
  return entry[1];
}

/**
 * Packs a LeagueState into a compact v4 Firestore map ({ v: 4, stateVersion, json }).
 * - Keeps the JSON inside a single string field -> only 6 Firestore index entries total.
 * - Encodes players (including nationality & age) and scheduled/old-finished matches as compact
 *   tuples without derived fields, keeping a 10-team league well below 80 KiB and 20x38 below 220 KiB.
 */
function compactClubForWire(club: Club): Club {
  const resolved = resolveClubCrestConfig(club);
  const sparseCrest: Partial<ClubCrestConfig> = {};
  if (resolved.shape !== DEFAULT_CLUB_CREST_CONFIG.shape) sparseCrest.shape = resolved.shape;
  if (resolved.pattern !== DEFAULT_CLUB_CREST_CONFIG.pattern) sparseCrest.pattern = resolved.pattern;
  if (resolved.accentColor !== DEFAULT_CLUB_CREST_CONFIG.accentColor)
    sparseCrest.accentColor = resolved.accentColor;
  if (resolved.stars !== DEFAULT_CLUB_CREST_CONFIG.stars) sparseCrest.stars = resolved.stars;
  if (resolved.crown !== DEFAULT_CLUB_CREST_CONFIG.crown) sparseCrest.crown = resolved.crown;
  if (resolved.frame !== DEFAULT_CLUB_CREST_CONFIG.frame) sparseCrest.frame = resolved.frame;
  if (resolved.doubleBorder !== DEFAULT_CLUB_CREST_CONFIG.doubleBorder)
    sparseCrest.doubleBorder = resolved.doubleBorder;
  if (resolved.textBanner !== DEFAULT_CLUB_CREST_CONFIG.textBanner)
    sparseCrest.textBanner = resolved.textBanner;
  if (resolved.emblem !== DEFAULT_CLUB_CREST_CONFIG.emblem) sparseCrest.emblem = resolved.emblem;

  const { crestShape: _s, crestPattern: _p, crest: _c, mailbox, ...baseClub } = club;
  const compactedClub: Club =
    Object.keys(sparseCrest).length > 0
      ? { ...baseClub, crest: sparseCrest as ClubCrestConfig }
      : baseClub;
  if (Array.isArray(mailbox) && mailbox.length > 0) {
    compactedClub.mailbox = mailbox.slice(0, 25);
  }
  return compactedClub;
}

export function packStateSnapshot(league: LeagueState): PackedStateSnapshotV2 {
  const compacted = compactLeagueForStorage(league);
  const stateVersion =
    typeof compacted.stateVersion === 'number' && compacted.stateVersion >= 1
      ? Math.floor(compacted.stateVersion)
      : 1;
  const { players, matches, clubs, ...rest } = compacted;
  const livePlayerIds = new Set(players.map((p) => p.id));
  const wire: CompactLeagueWireV4 = {
    ...rest,
    clubs: clubs.map(compactClubForWire),
    stateVersion,
    _p: players.map(encodePlayerV4),
    _m: matches.map((m) => encodeMatch(m, livePlayerIds)),
  };
  return {
    v: 4,
    stateVersion,
    json: JSON.stringify(wire),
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
 * Retrocompatibly unpacks v4 (compact tuple JSON with nationality & age),
 * v3 (pre-nationality/age tuple JSON), v2 (plain JSON envelope),
 * or legacy raw v1 LeagueState maps already saved in Firestore.
 */
export function unpackStateSnapshot(raw: unknown): LeagueState | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;

  if (rec.v === 4 && typeof rec.json === 'string') {
    try {
      const wire = JSON.parse(rec.json) as CompactLeagueWireV4;
      const { _p, _m, ...rest } = wire;
      const decodedPlayers = Array.isArray(_p) ? _p.map(decodePlayerV4) : [];
      const playerNameById = new Map(decodedPlayers.map((p) => [p.id, p.name]));
      const inflated: LeagueState = {
        ...rest,
        players: decodedPlayers,
        matches: Array.isArray(_m) ? _m.map((m) => decodeMatch(m, playerNameById)) : [],
      };
      const migrated = migrateLeagueState(inflated);
      const version = extractStateVersion(rec);
      return {
        ...migrated,
        stateVersion: Math.max(migrated.stateVersion, version),
      };
    } catch (err) {
      console.error('Error unpacking v4 stateSnapshot JSON:', err);
      return null;
    }
  }

  if (rec.v === 3 && typeof rec.json === 'string') {
    try {
      const wire = JSON.parse(rec.json) as CompactLeagueWireV3;
      const { _p, _m, ...rest } = wire;
      const inflated: LeagueState = {
        ...rest,
        players: Array.isArray(_p) ? _p.map(decodePlayerV3Legacy) : [],
        matches: Array.isArray(_m) ? _m.map((m) => decodeMatch(m)) : [],
      };
      const migrated = migrateLeagueState(inflated);
      const version = extractStateVersion(rec);
      return {
        ...migrated,
        stateVersion: Math.max(migrated.stateVersion, version),
      };
    } catch (err) {
      console.error('Error unpacking v3 stateSnapshot JSON:', err);
      return null;
    }
  }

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

  if (typeof rec.v === 'number') {
    // Unknown future envelope version
    return null;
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
):
  | { conflict: true; serverLeague: LeagueState }
  | { conflict: false; nextLeague: LeagueState; noOp?: boolean } {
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

  const baseLeague: LeagueState = { ...serverLeague, stateVersion: serverVersion };
  const updated = updater(baseLeague);
  if (updated === baseLeague) {
    return {
      conflict: false,
      noOp: true,
      nextLeague: baseLeague,
    };
  }

  const compacted = compactLeagueForStorage(updated);
  return {
    conflict: false,
    nextLeague: {
      ...compacted,
      stateVersion: serverVersion + 1,
    },
  };
}

export class WriteCircuitBreakerError extends Error {
  readonly writesLast10s: number;
  readonly writesLast60s: number;
  readonly reason: string;

  constructor(reason: string, writesLast10s: number, writesLast60s: number) {
    super(
      `Protección anti-cuota activada: demasiadas escrituras (${writesLast10s} en 10s) al ejecutar "${reason}".`
    );
    this.name = 'WriteCircuitBreakerError';
    this.reason = reason;
    this.writesLast10s = writesLast10s;
    this.writesLast60s = writesLast60s;
  }
}

/**
 * In-memory client-side write rate circuit breaker:
 * - Tracks Firestore write bursts in a rolling 10s window and 60s window.
 * - Blocks immediately if more than `maxPerWindow` writes (default 10) are attempted within
 *   `windowMs` (default 10,000 ms), preventing any future bug from exhausting daily write quota.
 */
export class WriteRateCircuitBreaker {
  private timestamps: number[] = [];
  private readonly maxPerWindow: number;
  private readonly windowMs: number;
  private readonly minuteMs: number;

  constructor(maxPerWindow = 10, windowMs = 10_000, minuteMs = 60_000) {
    this.maxPerWindow = maxPerWindow;
    this.windowMs = windowMs;
    this.minuteMs = minuteMs;
  }

  recordOrThrow(
    reason: string,
    nowMs = Date.now(),
    debugLog?: (info: { reason: string; writesLast10s: number; writesLast60s: number }) => void
  ): { writesLast10s: number; writesLast60s: number } {
    this.timestamps = this.timestamps.filter((t) => nowMs - t < this.minuteMs);
    const writesLast10s = this.timestamps.filter((t) => nowMs - t < this.windowMs).length;
    const writesLast60s = this.timestamps.length;

    if (writesLast10s >= this.maxPerWindow) {
      throw new WriteCircuitBreakerError(reason, writesLast10s + 1, writesLast60s + 1);
    }

    this.timestamps.push(nowMs);
    const snapshot = {
      reason,
      writesLast10s: writesLast10s + 1,
      writesLast60s: writesLast60s + 1,
    };
    debugLog?.(snapshot);
    return {
      writesLast10s: snapshot.writesLast10s,
      writesLast60s: snapshot.writesLast60s,
    };
  }

  getStats(nowMs = Date.now()): { writesLast10s: number; writesLast60s: number } {
    this.timestamps = this.timestamps.filter((t) => nowMs - t < this.minuteMs);
    return {
      writesLast10s: this.timestamps.filter((t) => nowMs - t < this.windowMs).length,
      writesLast60s: this.timestamps.length,
    };
  }

  reset(): void {
    this.timestamps = [];
  }
}

/**
 * Identifies fatal/non-retryable Firestore error codes (quota, permissions, auth, network)
 * that must NEVER be retried automatically.
 */
export function isNonRetryableFirestoreError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '').toLowerCase()
      : '';
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();

  if (
    code.includes('resource-exhausted') ||
    code.includes('permission-denied') ||
    code.includes('unauthenticated') ||
    code.includes('unavailable') ||
    code.includes('invalid-argument') ||
    code.includes('failed-precondition')
  ) {
    return true;
  }

  return (
    msg.includes('quota') ||
    msg.includes('resource-exhausted') ||
    msg.includes('permission') ||
    msg.includes('network') ||
    msg.includes('offline')
  );
}
