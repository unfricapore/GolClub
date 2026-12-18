import type {
  ActiveConsumableEffect,
  ActiveDilemmaEffect,
  Club,
  ClubCrestConfig,
  ClubLoan,
  ClubMailMessage,
  ClubStaffState,
  ConsumableDefId,
  ConsumableItem,
  ConsumableResultContext,
  CountryCode,
  DraftPickLogEntry,
  DraftProspect,
  DraftState,
  DynamicSponsorContract,
  LeagueState,
  MatchEvent,
  MatchRecord,
  PendingConsumablePack,
  PendingDilemmaBet,
  Player,
  PlayerHealthStatus,
  PlayerProgression,
  PlayerProgressionEvent,
  PlayerProgressionSource,
  PlayerStats,
  Position,
  ScoutPrivateOffer,
  StatKey,
  SuspensionReason,
  YouthTrialState,
} from '../types/game';
import {
  calculateMarketValue,
  calculatePlayerTier,
  calculateRookieSeasonSalary,
  calculateSeasonSalary,
  compactLeagueForStorage,
  DEFAULT_CLUB_CREST_CONFIG,
  isPlayerProtectedRookie,
  migrateLeagueState,
  pruneClubMailbox,
  resolveClubCrestConfig,
} from './calculations';
import { CONSUMABLE_DEF_MAP } from '../config/consumableBalance';
import { isClubStaffDefault } from '../config/staffBalance';
import {
  DILEMMA_CATEGORY_META,
  DILEMMA_MAP,
  DILEMMAS_CATALOG,
} from '../config/dilemmasCatalog';
import { buildConsumablePackMail } from '../config/clubMailTemplates';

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

const PROG_SOURCES: PlayerProgressionSource[] = ['match', 'training', 'age', 'consumable', 'dilemma'];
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

// Compact medical + disciplinary + retirement + franchise + rookie tuple (omitted completely for healthy/clean non-special players => 0 extra bytes):
// [healthCode (0=healthy,1=knock,2=injured), injuryRounds, yellowCards, suspRounds, suspReasonCode (0..3), injuryType?, retiringFlag?, franchiseFlag?, rookieSeasonsLeft?, draftPickNumber?]
type CompactMedDiscTuple =
  | [0 | 1 | 2, number, number, number, 0 | 1 | 2 | 3]
  | [0 | 1 | 2, number, number, number, 0 | 1 | 2 | 3, string]
  | [0 | 1 | 2, number, number, number, 0 | 1 | 2 | 3, string, 1]
  | [0 | 1 | 2, number, number, number, 0 | 1 | 2 | 3, string, 0 | 1, 1]
  | [0 | 1 | 2, number, number, number, 0 | 1 | 2 | 3, string, 0 | 1, 0 | 1, number]
  | [0 | 1 | 2, number, number, number, 0 | 1 | 2 | 3, string, 0 | 1, 0 | 1, number, number];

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
  const franchise: 0 | 1 = p.isFranchisePlayer ? 1 : 0;
  const rookieSeasons = isPlayerProtectedRookie(p)
    ? Math.max(1, Math.floor(p.rookieSeasonsLeft ?? 1))
    : 0;
  const pickNum =
    typeof p.draftPickNumber === 'number' && p.draftPickNumber > 0
      ? Math.floor(p.draftPickNumber)
      : 0;
  const healthCode = (health === 'injured' ? 2 : health === 'knock' ? 1 : 0) as 0 | 1 | 2;
  if (
    healthCode === 0 &&
    injRounds === 0 &&
    yellows === 0 &&
    suspRounds === 0 &&
    retiring === 0 &&
    franchise === 0 &&
    rookieSeasons === 0 &&
    pickNum === 0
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
  if (pickNum > 0) {
    return [
      healthCode,
      injRounds,
      yellows,
      suspRounds,
      suspReasonCode,
      injLabel,
      retiring,
      franchise,
      rookieSeasons,
      pickNum,
    ];
  }
  if (rookieSeasons > 0) {
    return [
      healthCode,
      injRounds,
      yellows,
      suspRounds,
      suspReasonCode,
      injLabel,
      retiring,
      franchise,
      rookieSeasons,
    ];
  }
  if (franchise === 1) {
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
  | 'isRookie'
  | 'rookieSeasonsLeft'
  | 'draftPickNumber'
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
  const rookieSeasonsLeft = raw.length > 8 && typeof raw[8] === 'number' && raw[8] > 0 ? raw[8] : 0;
  const draftPickNumber = raw.length > 9 && typeof raw[9] === 'number' && raw[9] > 0 ? raw[9] : undefined;
  return {
    healthStatus,
    injuryRoundsRemaining,
    yellowCardsSeason,
    suspensionRoundsRemaining,
    ...(injuryType ? { injuryType } : {}),
    ...(suspensionReason ? { suspensionReason } : {}),
    ...(retiringAfterSeason ? { retiringAfterSeason: true } : {}),
    ...(isFranchisePlayer ? { isFranchisePlayer: true } : {}),
    ...(rookieSeasonsLeft > 0 ? { isRookie: true, rookieSeasonsLeft } : {}),
    ...(draftPickNumber ? { draftPickNumber } : {}),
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
      CompactMedDiscTuple | null, // 17: optional medical & disciplinary status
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
      CompactMedDiscTuple | null, // 17: optional medical & disciplinary status
      number, // 18: custom negotiated seasonSalary (e.g. Chief Scout N2 -12%)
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

type CompactDraftProspectWire =
  | [1 | 2 | 3 | 4 | 5, CompactPlayerTupleV4]
  | [1 | 2 | 3 | 4 | 5, CompactPlayerTupleV4, string, number];

type CompactDraftPickLogTuple =
  | [number, number, string, string, 1 | 2 | 3 | 4 | 5]
  | [number, number, string, string, 1 | 2 | 3 | 4 | 5, 0 | 1]
  | [number, number, string, string, 1 | 2 | 3 | 4 | 5, 0 | 1, number];

type CompactDraftLotteryTuple =
  | [string, number, number, number]
  | [string, number, number, number, 1];

interface CompactDraftStateWire
  extends Omit<
    DraftState,
    | 'pool'
    | 'picksLog'
    | 'lotteryResult'
    | 'clubBudgets'
    | 'clubInitialBudgets'
    | 'clubPickCounts'
    | 'queues'
    | 'cashAwardedByClubId'
  > {
  _pool: CompactDraftProspectWire[];
  _log: CompactDraftPickLogTuple[];
  _lot: [DraftState['lotteryResult']['weightMode'], CompactDraftLotteryTuple[]];
  _b: number[];
  _bi: number[];
  _pc: number[];
  _q?: DraftState['queues'];
  _ca?: Record<string, number>;
}

interface CompactLeagueWireV4
  extends Omit<LeagueState, 'players' | 'matches' | 'draftState' | 'matchVisualMode'> {
  _p: CompactPlayerTupleV4[];
  _m: CompactMatchEntry[];
  _dr?: CompactDraftStateWire;
  /** Compact matchVisualMode wire flag: 1 => '25d', omitted/0 => '2d' */
  _mv?: 0 | 1;
  matchVisualMode?: LeagueState['matchVisualMode'];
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
  const defaultSalary = isPlayerProtectedRookie(p)
    ? calculateRookieSeasonSalary(p.ovr)
    : calculateSeasonSalary(p.ovr);
  const hasCustomSalary =
    typeof p.seasonSalary === 'number' &&
    p.seasonSalary > 0 &&
    Math.round(p.seasonSalary) !== defaultSalary;

  if (hasCustomSalary) {
    return [
      ...base,
      p.isForSale ? 1 : 0,
      p.cpuOfferAmount ?? null,
      hasProgression && p.progression ? encodeProgression(p.progression) : null,
      medDisc,
      Math.round(p.seasonSalary),
    ];
  }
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
  const customSalary =
    t.length > 18 && typeof t[18] === 'number' && t[18] > 0 ? Math.round(t[18]) : undefined;
  const medDisc = decodeMedDisc(rawMedDisc ?? undefined);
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
    seasonSalary:
      customSalary ??
      (medDisc.isRookie ? calculateRookieSeasonSalary(ovr) : calculateSeasonSalary(ovr)),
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
// Compact consumable wire tuples (completely omitted when empty => 0 extra bytes for Bots or empty lockers)
// ConsumableItem: [id, defId] | [id, defId, targetStat] | [id, defId, targetStat | '', createdMatchday]
type CompactConsumableTuple =
  | [string, ConsumableDefId]
  | [string, ConsumableDefId, StatKey | '']
  | [string, ConsumableDefId, StatKey | '', number];

// PendingConsumablePack (+ optional folded paired consumable_pack mail):
// [idOrEmpty, season, matchday, resultContextCode]
//   | [..., revealedChoicesOrZero]
//   | [..., revealedChoicesOrZero, mailState (0=none, 1=unread, 2=read)]
type CompactPendingConsumablePackTuple =
  | [string, number, number, 0 | 1 | 2 | 3]
  | [string, number, number, 0 | 1 | 2 | 3, CompactConsumableTuple[] | 0]
  | [string, number, number, 0 | 1 | 2 | 3, CompactConsumableTuple[] | 0, 0 | 1 | 2];

// ActiveConsumableEffect:
// Team: [id, defId, 4, remainingMatches]
// Player: [id, defId, kindCode (0..3), remainingMatches, playerId, targetStat?, amount?]
type CompactActiveConsumableEffectTuple =
  | [string, ConsumableDefId, 4, number]
  | [string, ConsumableDefId, 0 | 1 | 2 | 3, number, string]
  | [string, ConsumableDefId, 0 | 1 | 2 | 3, number, string, StatKey | '', number];

const RESULT_CONTEXT_CODES: readonly ConsumableResultContext[] = [
  'loss',
  'draw',
  'win_bot',
  'win_human',
];
const EFFECT_KIND_CODES: readonly ActiveConsumableEffect['kind'][] = [
  'stat_boost',
  'ovr_boost',
  'role_fit',
  'double_progression',
  'master_plan',
];

function encodeConsumableItem(item: ConsumableItem): CompactConsumableTuple {
  const st = item.targetStat ?? '';
  if (typeof item.createdMatchday === 'number') {
    return [item.id, item.defId, st, item.createdMatchday];
  }
  if (st) {
    return [item.id, item.defId, st];
  }
  return [item.id, item.defId];
}

function decodeConsumableItem(raw: CompactConsumableTuple): ConsumableItem | null {
  const def = CONSUMABLE_DEF_MAP[raw[1]];
  if (!def) return null;
  const targetStat = raw.length > 2 && raw[2] ? (raw[2] as StatKey) : undefined;
  const createdMatchday = raw.length > 3 && typeof raw[3] === 'number' ? raw[3] : undefined;
  return {
    id: raw[0],
    defId: def.defId,
    rarity: def.rarity,
    category: def.category,
    ...(targetStat ? { targetStat } : {}),
    ...(typeof createdMatchday === 'number' ? { createdMatchday } : {}),
  };
}

function defaultConsumablePackId(season: number, matchday: number, clubId: string): string {
  return `cpk_s${season}_r${matchday}_${clubId}`;
}

function encodePendingConsumablePack(
  pk: PendingConsumablePack,
  clubId: string,
  pairedMailState: 0 | 1 | 2,
  clubHasFoldedMailBase: boolean
): CompactPendingConsumablePackTuple {
  const rcIdx = Math.max(0, RESULT_CONTEXT_CODES.indexOf(pk.resultContext)) as 0 | 1 | 2 | 3;
  const idToken = pk.id === defaultConsumablePackId(pk.season, pk.matchday, clubId) ? '' : pk.id;
  const encodedChoices =
    Array.isArray(pk.revealedChoices) && pk.revealedChoices.length > 0
      ? pk.revealedChoices.map(encodeConsumableItem)
      : null;

  // Default mail state when omitted: 1 (unread) if club has `_ct`, else 0 (no mail)
  const defaultMailState: 0 | 1 | 2 = clubHasFoldedMailBase ? 1 : 0;
  if (pairedMailState !== defaultMailState) {
    return [idToken, pk.season, pk.matchday, rcIdx, encodedChoices ?? 0, pairedMailState];
  }
  if (encodedChoices) {
    return [idToken, pk.season, pk.matchday, rcIdx, encodedChoices];
  }
  return [idToken, pk.season, pk.matchday, rcIdx];
}

function decodePendingConsumablePack(
  raw: CompactPendingConsumablePackTuple,
  clubId: string,
  clubHasFoldedMailBase: boolean
): { pack: PendingConsumablePack; mailState: 0 | 1 | 2 } {
  const season = raw[1];
  const matchday = raw[2];
  const id = raw[0] || defaultConsumablePackId(season, matchday, clubId);
  const revealed =
    raw.length > 4 && Array.isArray(raw[4])
      ? raw[4]
          .map(decodeConsumableItem)
          .filter((x): x is ConsumableItem => x !== null)
      : undefined;
  const defaultMailState: 0 | 1 | 2 = clubHasFoldedMailBase ? 1 : 0;
  const mailState: 0 | 1 | 2 =
    raw.length > 5 && (raw[5] === 0 || raw[5] === 1 || raw[5] === 2)
      ? raw[5]
      : defaultMailState;
  return {
    pack: {
      id,
      season,
      matchday,
      resultContext: RESULT_CONTEXT_CODES[raw[3]] ?? 'loss',
      ...(revealed && revealed.length > 0 ? { revealedChoices: revealed } : {}),
    },
    mailState,
  };
}

function encodeActiveConsumableEffect(
  eff: ActiveConsumableEffect
): CompactActiveConsumableEffectTuple {
  if (eff.kind === 'master_plan') {
    return [eff.id, eff.defId, 4, eff.remainingMatches];
  }
  const kindCode = Math.max(0, EFFECT_KIND_CODES.indexOf(eff.kind)) as 0 | 1 | 2 | 3;
  if (eff.targetStat || typeof eff.amount === 'number') {
    return [
      eff.id,
      eff.defId,
      kindCode,
      eff.remainingMatches,
      eff.playerId,
      eff.targetStat ?? '',
      eff.amount ?? 0,
    ];
  }
  return [eff.id, eff.defId, kindCode, eff.remainingMatches, eff.playerId];
}

function decodeActiveConsumableEffect(
  raw: CompactActiveConsumableEffectTuple
): ActiveConsumableEffect | null {
  const kind = EFFECT_KIND_CODES[raw[2]];
  if (!kind) return null;
  if (kind === 'master_plan') {
    return {
      id: raw[0],
      defId: raw[1],
      kind: 'master_plan',
      remainingMatches: raw[3],
    };
  }
  const playerId = raw.length > 4 ? (raw[4] as string) : '';
  if (!playerId) return null;
  const targetStat = raw.length > 5 && raw[5] ? (raw[5] as StatKey) : undefined;
  const amount = raw.length > 6 && typeof raw[6] === 'number' && raw[6] > 0 ? raw[6] : undefined;
  return {
    id: raw[0],
    defId: raw[1],
    kind,
    playerId,
    remainingMatches: raw[3],
    ...(targetStat ? { targetStat } : {}),
    ...(typeof amount === 'number' ? { amount } : {}),
  };
}

type CompactStaffTuple = [number, number, number, number, number, number];
type CompactYouthTrialWire = [
  string, // id
  number, // season
  number, // round
  YouthTrialState['trigger'],
  CompactPlayerTupleV4[], // candidates
];
type CompactScoutOfferWire = [
  string, // id
  number, // season
  number, // round
  CompactPlayerTupleV4, // player
  number, // price
  number, // expiresAfterRound
];

type CompactDilemmaMailTuple =
  | [
      string, // 0: mail id
      number, // 1: dilemma number (1..58)
      number, // 2: season
      number, // 3: round
      number, // 4: createdAt unix seconds
      string, // 5: resolvedOptionId ('' if pending)
      string, // 6: resolvedSummary ('' if pending)
      0 | 1, // 7: autoResolved flag
    ]
  | [
      string,
      number,
      number,
      number,
      number,
      string,
      string,
      0 | 1,
      NonNullable<NonNullable<ClubMailMessage['dilemma']>['context']>, // 8: optional context ids
    ];

const DILEMMA_BY_NUMBER = new Map(DILEMMAS_CATALOG.map((d) => [d.number, d]));

function encodeDilemmaMail(msg: ClubMailMessage): CompactDilemmaMailTuple | null {
  if (msg.category !== 'dilemma' || !msg.dilemma) return null;
  const def = DILEMMA_MAP[msg.dilemma.dilemmaId];
  if (!def) return null;
  const sec = Math.floor((msg.createdAt || Date.now()) / 1000);
  const resOpt = msg.dilemma.resolvedOptionId ?? '';
  const staticOutcome = resOpt
    ? def.options.find((o) => o.id === resOpt)?.immediate?.outcomeText
    : undefined;
  const resSum =
    msg.dilemma.resolvedSummary && msg.dilemma.resolvedSummary !== staticOutcome
      ? msg.dilemma.resolvedSummary
      : '';
  const autoFlag: 0 | 1 = msg.dilemma.autoResolved ? 1 : 0;
  // Once resolved, player context IDs are only needed if the dilemma is still pending
  const ctx = !resOpt ? msg.dilemma.context : undefined;
  if (ctx && Object.keys(ctx).length > 0) {
    return [msg.id, def.number, msg.season, msg.round, sec, resOpt, resSum, autoFlag, ctx];
  }
  return [msg.id, def.number, msg.season, msg.round, sec, resOpt, resSum, autoFlag];
}

function decodeDilemmaMail(
  raw: CompactDilemmaMailTuple,
  club: Pick<Club, 'clubName'>,
  playerNameById: ReadonlyMap<string, string>,
  extraRevenueEnabled: boolean
): ClubMailMessage | null {
  const def = DILEMMA_BY_NUMBER.get(raw[1]);
  if (!def) return null;
  const ctx = raw.length > 8 ? raw[8] : undefined;
  const interpolate = (text: string) =>
    text
      .replace(/\{starName\}/g, (ctx?.starPlayerId && playerNameById.get(ctx.starPlayerId)) || 'tu estrella')
      .replace(/\{youngName\}/g, (ctx?.youngPlayerId && playerNameById.get(ctx.youngPlayerId)) || 'tu joven promesa')
      .replace(/\{veteranName\}/g, (ctx?.veteranPlayerId && playerNameById.get(ctx.veteranPlayerId)) || 'tu capitán')
      .replace(/\{subName\}/g, (ctx?.subPlayerId && playerNameById.get(ctx.subPlayerId)) || 'tu suplente')
      .replace(/\{injuredName\}/g, (ctx?.injuredPlayerId && playerNameById.get(ctx.injuredPlayerId)) || 'tu jugador tocado')
      .replace(/\{rivalName\}/g, ctx?.rivalName || 'el próximo rival');

  const catMeta = DILEMMA_CATEGORY_META[def.category];
  const resolvedOptId = raw[5] || undefined;
  const fallbackStaticOutcome = resolvedOptId
    ? def.options.find((o) => o.id === resolvedOptId)?.immediate?.outcomeText
    : undefined;
  const resolvedSummary =
    raw[6] || (fallbackStaticOutcome ? interpolate(fallbackStaticOutcome) : undefined);

  return {
    id: raw[0],
    category: 'dilemma',
    season: raw[2],
    round: raw[3],
    senderName: catMeta.senderName,
    senderRole: `${catMeta.label} · ${club.clubName}`,
    subject: interpolate(def.title),
    body: interpolate(def.bodyTemplate),
    createdAt: raw[4] * 1000,
    dilemma: {
      dilemmaId: def.id,
      category: def.category,
      season: raw[2],
      round: raw[3],
      defaultOptionId: def.defaultOptionId,
      options: def.options.map((opt) => ({
        id: opt.id,
        label: interpolate(opt.label),
        summary: interpolate(
          !extraRevenueEnabled && opt.summaryNoMerch ? opt.summaryNoMerch : opt.summary
        ),
        ...(typeof opt.cost === 'number' && opt.cost > 0 ? { cost: opt.cost } : {}),
      })),
      ...(ctx ? { context: ctx } : {}),
      ...(resolvedOptId ? { resolvedOptionId: resolvedOptId } : {}),
      ...(resolvedSummary ? { resolvedSummary } : {}),
      ...(raw[7] === 1 ? { autoResolved: true } : {}),
    },
  };
}

interface CompactWireClub extends Club {
  _ci?: CompactConsumableTuple[];
  _cp?: CompactPendingConsumablePackTuple[];
  _ce?: CompactActiveConsumableEffectTuple[];
  _ct?: number; // base unix seconds for folded consumable_pack mails
  _dm?: CompactDilemmaMailTuple[]; // folded dilemma mails (~45B vs ~900B raw mail)
  _st?: CompactStaffTuple;
  _ln?: ClubLoan;
  _ds?: DynamicSponsorContract[];
  _yt?: CompactYouthTrialWire;
  _ytt?: string[];
  _ytb?: number;
  _sp?: CompactScoutOfferWire;
  _de?: ActiveDilemmaEffect[];
  _db?: PendingDilemmaBet[];
  _sd?: (string | number)[];
  _dr?: number;
}

function compactClubForWire(club: Club): CompactWireClub {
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

  const {
    crestShape: _s,
    crestPattern: _p,
    crest: _c,
    mailbox,
    consumables,
    pendingConsumablePacks,
    activeConsumableEffects,
    dynamicSponsors,
    loan,
    staff,
    youthTrial,
    youthTrialTriggersDone,
    nextYouthTrialOvrBonus,
    scoutPrivateOffer,
    seenDilemmaIds,
    roundsSinceLastDilemma,
    activeDilemmaEffects,
    pendingDilemmaBets,
    ...baseClub
  } = club;
  const compactedClub: CompactWireClub =
    Object.keys(sparseCrest).length > 0
      ? { ...baseClub, crest: sparseCrest as ClubCrestConfig }
      : baseClub;

  const prunedMailbox = pruneClubMailbox(mailbox);

  if (!club.isBot) {
    if (Array.isArray(consumables) && consumables.length > 0) {
      compactedClub._ci = consumables.map(encodeConsumableItem);
    }

    // Fold standard post-match consumable_pack mails into `_cp` tuples (~12B vs ~620B raw mail)
    const pendingList = Array.isArray(pendingConsumablePacks) ? pendingConsumablePacks : [];
    const pendingById = new Set(pendingList.map((pk) => pk.id));
    const foldedMailByPackId = new Map<string, ClubMailMessage>();
    const foldedDilemmas: CompactDilemmaMailTuple[] = [];
    const keptMailbox: ClubMailMessage[] = [];

    for (const msg of prunedMailbox) {
      if (
        msg.category === 'consumable_pack' &&
        msg.consumablePackId &&
        pendingById.has(msg.consumablePackId) &&
        msg.id === `mail_${msg.consumablePackId}` &&
        !foldedMailByPackId.has(msg.consumablePackId)
      ) {
        foldedMailByPackId.set(msg.consumablePackId, msg);
      } else if (msg.category === 'dilemma' && msg.dilemma) {
        const encoded = encodeDilemmaMail(msg);
        if (encoded) foldedDilemmas.push(encoded);
        else keptMailbox.push(msg);
      } else {
        keptMailbox.push(msg);
      }
    }

    if (foldedDilemmas.length > 0) {
      compactedClub._dm = foldedDilemmas;
    }

    if (keptMailbox.length > 0) {
      compactedClub.mailbox = keptMailbox;
    }

    if (pendingList.length > 0) {
      let baseMailTsSec: number | undefined;
      if (foldedMailByPackId.size > 0) {
        let maxCreatedAt = 0;
        for (const msg of foldedMailByPackId.values()) {
          if (msg.createdAt > maxCreatedAt) maxCreatedAt = msg.createdAt;
        }
        baseMailTsSec = Math.floor(maxCreatedAt / 1000);
        compactedClub._ct = baseMailTsSec;
      }
      const hasFoldedBase = typeof baseMailTsSec === 'number';
      compactedClub._cp = pendingList.map((pk) => {
        const paired = foldedMailByPackId.get(pk.id);
        const mailState: 0 | 1 | 2 = paired ? 1 : 0;
        return encodePendingConsumablePack(pk, club.id, mailState, hasFoldedBase);
      });
    }

    if (Array.isArray(activeConsumableEffects) && activeConsumableEffects.length > 0) {
      compactedClub._ce = activeConsumableEffects.map(encodeActiveConsumableEffect);
    }

    // Modular Economy & Club fields (0 extra bytes when empty/default)
    if (staff && !isClubStaffDefault(staff)) {
      compactedClub._st = [
        staff.fitnessCoach ?? 0,
        staff.chiefScout ?? 0,
        staff.chiefMedic ?? 0,
        staff.marketingDirector ?? 0,
        staff.youthDirector ?? 0,
        staff.assistantCoach ?? 0,
      ];
    }
    if (loan && loan.remainingInstallments > 0) {
      compactedClub._ln = loan;
    }
    if (Array.isArray(dynamicSponsors) && dynamicSponsors.length > 0) {
      compactedClub._ds = dynamicSponsors;
    }
    if (youthTrial && Array.isArray(youthTrial.candidates) && youthTrial.candidates.length > 0) {
      compactedClub._yt = [
        youthTrial.id,
        youthTrial.season,
        youthTrial.round,
        youthTrial.trigger,
        youthTrial.candidates.map(encodePlayerV4),
      ];
    }
    if (Array.isArray(youthTrialTriggersDone) && youthTrialTriggersDone.length > 0) {
      compactedClub._ytt = youthTrialTriggersDone;
    }
    if (typeof nextYouthTrialOvrBonus === 'number' && nextYouthTrialOvrBonus > 0) {
      compactedClub._ytb = nextYouthTrialOvrBonus;
    }
    if (scoutPrivateOffer && scoutPrivateOffer.player) {
      compactedClub._sp = [
        scoutPrivateOffer.id,
        scoutPrivateOffer.season,
        scoutPrivateOffer.round,
        encodePlayerV4(scoutPrivateOffer.player),
        scoutPrivateOffer.price,
        scoutPrivateOffer.expiresAfterRound,
      ];
    }
    if (Array.isArray(activeDilemmaEffects) && activeDilemmaEffects.length > 0) {
      compactedClub._de = activeDilemmaEffects;
    }
    if (Array.isArray(pendingDilemmaBets) && pendingDilemmaBets.length > 0) {
      compactedClub._db = pendingDilemmaBets;
    }
    if (Array.isArray(seenDilemmaIds) && seenDilemmaIds.length > 0) {
      compactedClub._sd = seenDilemmaIds.map((id) => DILEMMA_MAP[id]?.number ?? id);
    }
    if (typeof roundsSinceLastDilemma === 'number' && roundsSinceLastDilemma > 0) {
      compactedClub._dr = roundsSinceLastDilemma;
    }
  } else if (prunedMailbox.length > 0) {
    compactedClub.mailbox = prunedMailbox;
  }
  return compactedClub;
}

function inflateClubFromWire(
  raw: CompactWireClub,
  playerNameById: ReadonlyMap<string, string>,
  extraRevenueEnabled: boolean
): Club {
  const {
    _ci,
    _cp,
    _ce,
    _ct,
    _dm,
    _st,
    _ln,
    _ds,
    _yt,
    _ytt,
    _ytb,
    _sp,
    _de,
    _db,
    _sd,
    _dr,
    ...baseClub
  } = raw;
  const club: Club = { ...baseClub };
  const extraReconstructedMails: ClubMailMessage[] = [];
  if (Array.isArray(_ci) && _ci.length > 0) {
    club.consumables = _ci
      .map(decodeConsumableItem)
      .filter((x): x is ConsumableItem => x !== null);
  }
  if (Array.isArray(_cp) && _cp.length > 0) {
    const hasFoldedBase = typeof _ct === 'number' && Number.isFinite(_ct);
    const decoded = _cp.map((t) => decodePendingConsumablePack(t, club.id, hasFoldedBase));
    club.pendingConsumablePacks = decoded.map((d) => d.pack);

    const baseMs = hasFoldedBase ? _ct! * 1000 : Date.now();
    const maxSortKey = decoded.reduce(
      (acc, d) => Math.max(acc, d.pack.season * 1000 + d.pack.matchday),
      0
    );
    for (const { pack, mailState } of decoded) {
      if (mailState === 0) continue;
      const draft = buildConsumablePackMail(club, pack.matchday, pack.resultContext);
      const sortKey = pack.season * 1000 + pack.matchday;
      extraReconstructedMails.push({
        id: `mail_${pack.id}`,
        category: 'consumable_pack',
        season: pack.season,
        round: pack.matchday,
        senderName: 'Cuerpo Técnico',
        senderRole: `Preparación · ${club.clubName}`,
        subject: draft.subject,
        body: draft.body,
        createdAt: baseMs - (maxSortKey - sortKey) * 1000,
        consumablePackId: pack.id,
      });
    }
  }
  if (Array.isArray(_dm) && _dm.length > 0) {
    for (const tuple of _dm) {
      const rebuilt = decodeDilemmaMail(tuple, club, playerNameById, extraRevenueEnabled);
      if (rebuilt) extraReconstructedMails.push(rebuilt);
    }
  }
  if (extraReconstructedMails.length > 0) {
    club.mailbox = pruneClubMailbox([...extraReconstructedMails, ...(club.mailbox ?? [])]);
  }
  if (Array.isArray(_ce) && _ce.length > 0) {
    club.activeConsumableEffects = _ce
      .map(decodeActiveConsumableEffect)
      .filter((x): x is ActiveConsumableEffect => x !== null);
  }
  if (Array.isArray(_st) && _st.length >= 6) {
    const staff: ClubStaffState = {
      fitnessCoach: _st[0] ?? 0,
      chiefScout: _st[1] ?? 0,
      chiefMedic: _st[2] ?? 0,
      marketingDirector: _st[3] ?? 0,
      youthDirector: _st[4] ?? 0,
      assistantCoach: _st[5] ?? 0,
    };
    if (!isClubStaffDefault(staff)) {
      club.staff = staff;
    }
  }
  if (_ln && typeof _ln === 'object') {
    club.loan = _ln;
  }
  if (Array.isArray(_ds) && _ds.length > 0) {
    club.dynamicSponsors = _ds;
  }
  if (Array.isArray(_yt) && _yt.length >= 5) {
    club.youthTrial = {
      id: _yt[0],
      season: _yt[1],
      round: _yt[2],
      trigger: _yt[3],
      candidates: Array.isArray(_yt[4]) ? _yt[4].map(decodePlayerV4) : [],
    };
  }
  if (Array.isArray(_ytt) && _ytt.length > 0) {
    club.youthTrialTriggersDone = _ytt;
  }
  if (typeof _ytb === 'number' && _ytb > 0) {
    club.nextYouthTrialOvrBonus = _ytb;
  }
  if (Array.isArray(_sp) && _sp.length >= 6) {
    club.scoutPrivateOffer = {
      id: _sp[0],
      season: _sp[1],
      round: _sp[2],
      player: decodePlayerV4(_sp[3]),
      price: _sp[4],
      expiresAfterRound: _sp[5],
    };
  }
  if (Array.isArray(_de) && _de.length > 0) {
    club.activeDilemmaEffects = _de;
  }
  if (Array.isArray(_db) && _db.length > 0) {
    club.pendingDilemmaBets = _db;
  }
  if (Array.isArray(_sd) && _sd.length > 0) {
    club.seenDilemmaIds = _sd
      .map((entry) => (typeof entry === 'number' ? DILEMMA_BY_NUMBER.get(entry)?.id : entry))
      .filter((id): id is string => typeof id === 'string' && id.length > 0);
  }
  if (typeof _dr === 'number' && _dr > 0) {
    club.roundsSinceLastDilemma = _dr;
  }
  return club;
}

function encodeDraftStateForWire(draft: DraftState): CompactDraftStateWire {
  const {
    pool,
    picksLog,
    lotteryResult,
    clubBudgets,
    clubInitialBudgets,
    clubPickCounts,
    queues,
    cashAwardedByClubId,
    ...rest
  } = draft;
  const _pool: CompactDraftProspectWire[] = pool.map((pr) => {
    // Strip default pool Rookie flags before encoding (restored losslessly on decode -> saves ~20B per prospect)
    const stripped: Player = {
      ...pr.player,
      seasonSalary: calculateSeasonSalary(pr.player.ovr),
    };
    delete stripped.isRookie;
    delete stripped.rookieSeasonsLeft;
    const encodedPlayer = encodePlayerV4(stripped);
    return pr.pickedByClubId && pr.pickNumber
      ? [pr.cost, encodedPlayer, pr.pickedByClubId, pr.pickNumber]
      : [pr.cost, encodedPlayer];
  });
  const _log: CompactDraftPickLogTuple[] = picksLog.map((e) => {
    const autoFlag: 0 | 1 = e.isAutoPick ? 1 : 0;
    if (typeof e.unusedStarsCash === 'number' && e.unusedStarsCash > 0) {
      return [e.pickNumber, e.round, e.clubId, e.prospectId, e.cost, autoFlag, e.unusedStarsCash];
    }
    if (autoFlag === 1) {
      return [e.pickNumber, e.round, e.clubId, e.prospectId, e.cost, 1];
    }
    return [e.pickNumber, e.round, e.clubId, e.prospectId, e.cost];
  });
  const _lot: CompactDraftStateWire['_lot'] = [
    lotteryResult.weightMode,
    lotteryResult.entries.map((e) =>
      e.blockedFirstPick
        ? [e.clubId, e.finishPos, e.oddsFirstPickPct, e.drawnPick, 1]
        : [e.clubId, e.finishPos, e.oddsFirstPickPct, e.drawnPick]
    ),
  ];
  const _b = rest.turnOrder.map((cid) => clubBudgets[cid] ?? 0);
  const _bi = rest.turnOrder.map((cid) => clubInitialBudgets[cid] ?? 0);
  const _pc = rest.turnOrder.map((cid) => clubPickCounts[cid] ?? 0);
  const hasQueues = queues && Object.keys(queues).length > 0;
  const hasCash = cashAwardedByClubId && Object.keys(cashAwardedByClubId).length > 0;
  return {
    ...rest,
    _pool,
    _log,
    _lot,
    _b,
    _bi,
    _pc,
    ...(hasQueues ? { _q: queues } : {}),
    ...(hasCash ? { _ca: cashAwardedByClubId } : {}),
  };
}

function decodeDraftStateFromWire(raw: CompactDraftStateWire): DraftState {
  const { _pool, _log, _lot, _b, _bi, _pc, _q, _ca, ...rest } = raw;
  const pool: DraftProspect[] = Array.isArray(_pool)
    ? _pool.map((t) => {
        const basePlayer = decodePlayerV4(t[1]);
        const rookiePlayer: Player = {
          ...basePlayer,
          isRookie: true,
          rookieSeasonsLeft: 1,
          seasonSalary: calculateRookieSeasonSalary(basePlayer.ovr),
        };
        return {
          id: rookiePlayer.id,
          cost: t[0],
          player: rookiePlayer,
          ...(t.length > 2 && t[2] ? { pickedByClubId: t[2] } : {}),
          ...(t.length > 3 && typeof t[3] === 'number' ? { pickNumber: t[3] } : {}),
        };
      })
    : [];
  const prospectById = new Map(pool.map((p) => [p.id, p]));
  const picksLog: DraftPickLogEntry[] = Array.isArray(_log)
    ? _log.map((t) => {
        const pr = prospectById.get(t[3]);
        return {
          pickNumber: t[0],
          round: t[1],
          clubId: t[2],
          prospectId: t[3],
          playerName: pr?.player.name ?? 'Rookie',
          position: pr?.player.position ?? 'MC',
          ovr: pr?.player.ovr ?? 65,
          cost: t[4],
          ...(t.length > 5 && t[5] === 1 ? { isAutoPick: true } : {}),
          ...(t.length > 6 && typeof t[6] === 'number' && t[6] > 0 ? { unusedStarsCash: t[6] } : {}),
        };
      })
    : [];
  const clubBudgets: Record<string, number> = {};
  const clubInitialBudgets: Record<string, number> = {};
  const clubPickCounts: Record<string, number> = {};
  (rest.turnOrder ?? []).forEach((cid, idx) => {
    clubBudgets[cid] = _b?.[idx] ?? 0;
    clubInitialBudgets[cid] = _bi?.[idx] ?? 0;
    clubPickCounts[cid] = _pc?.[idx] ?? 0;
  });
  const lotteryResult: DraftState['lotteryResult'] = {
    weightMode: _lot?.[0] ?? 'equal',
    entries: Array.isArray(_lot?.[1])
      ? _lot[1].map((t) => ({
          clubId: t[0],
          finishPos: t[1],
          oddsFirstPickPct: t[2],
          drawnPick: t[3],
          ...(t.length > 4 && t[4] === 1 ? { blockedFirstPick: true } : {}),
        }))
      : [],
  };
  return {
    ...rest,
    pool,
    picksLog,
    lotteryResult,
    clubBudgets,
    clubInitialBudgets,
    clubPickCounts,
    queues: _q ?? {},
    ...(_ca ? { cashAwardedByClubId: _ca } : {}),
  };
}

export function packStateSnapshot(league: LeagueState): PackedStateSnapshotV2 {
  const compacted = compactLeagueForStorage(league);
  const stateVersion =
    typeof compacted.stateVersion === 'number' && compacted.stateVersion >= 1
      ? Math.floor(compacted.stateVersion)
      : 1;
  const {
    players,
    matches,
    clubs,
    draftState,
    preseasonMarketState,
    lastDraftFirstPickClubId,
    matchVisualMode,
    ...rest
  } = compacted;
  const livePlayerIds = new Set(players.map((p) => p.id));
  const wire: CompactLeagueWireV4 = {
    ...rest,
    ...(matchVisualMode === '25d' ? { _mv: 1 as const } : {}),
    ...(lastDraftFirstPickClubId ? { lastDraftFirstPickClubId } : {}),
    ...(preseasonMarketState ? { preseasonMarketState } : {}),
    ...(draftState ? { _dr: encodeDraftStateForWire(draftState) } : {}),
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
      const { _p, _m, _dr, _mv, matchVisualMode: rawVisualMode, ...rest } = wire;
      const decodedPlayers = Array.isArray(_p) ? _p.map(decodePlayerV4) : [];
      const playerNameById = new Map(decodedPlayers.map((p) => [p.id, p.name]));
      const extraRev = Boolean(rest.extraRevenueEnabled);
      const decodedVisualMode =
        _mv === 1 || rawVisualMode === '25d'
          ? ('25d' as const)
          : _mv === 0 || rawVisualMode === '2d'
            ? ('2d' as const)
            : undefined;
      const inflated: LeagueState = {
        ...rest,
        ...(decodedVisualMode ? { matchVisualMode: decodedVisualMode } : {}),
        ...(_dr ? { draftState: decodeDraftStateFromWire(_dr) } : {}),
        clubs: Array.isArray(rest.clubs)
          ? (rest.clubs as CompactWireClub[]).map((c) =>
              inflateClubFromWire(c, playerNameById, extraRev)
            )
          : [],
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
