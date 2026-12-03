import type {
  Club,
  FormationId,
  MatchRecord,
  MinigameDailyScore,
  MinigameType,
  Player,
  PlayerStats,
  PlayerTier,
  Position,
  SponsorContract,
  TicketPriceLevel,
} from '../types/game';

export const TIER_THRESHOLDS = {
  bronzeMax: 59,
  silverMax: 75,
  goldMax: 90,
} as const;

export const POSITION_TACTICAL_ORDER: Record<Position, number> = {
  POR: 0,
  DEF: 1,
  MED: 2,
  DEL: 3,
};

export type PositionPenaltySeverity = 'none' | 'mild' | 'severe' | 'critical';

export interface PositionCompatibility {
  naturalPos: Position;
  slotPos: Position;
  multiplier: number; // 1.0 | 0.90 | 0.70 | 0.50
  penaltyPct: number; // 0 | 10 | 30 | 50
  isOutOfPosition: boolean;
  severity: PositionPenaltySeverity;
  lineDistance: number; // 0 = natural, 1 = adjacent outfield, 2 = DEF<->DEL, 3 = GK mismatch
}

const OUTFIELD_LINE_INDEX: Record<Exclude<Position, 'POR'>, number> = {
  DEF: 0,
  MED: 1,
  DEL: 2,
};

/**
 * Pure centralized rule for out-of-position compatibility and penalty multiplier:
 * - Natural position: 0% penalty (1.00)
 * - 1 line distance (DEF<->MED, MED<->DEL): -10% penalty (0.90)
 * - 2 lines distance (DEF<->DEL): -30% penalty (0.70)
 * - GK as outfield or outfield as GK: -50% penalty (0.50)
 */
export function getPositionCompatibility(
  naturalPos: Position,
  slotPos: Position
): PositionCompatibility {
  if (naturalPos === slotPos) {
    return {
      naturalPos,
      slotPos,
      multiplier: 1,
      penaltyPct: 0,
      isOutOfPosition: false,
      severity: 'none',
      lineDistance: 0,
    };
  }

  if (naturalPos === 'POR' || slotPos === 'POR') {
    return {
      naturalPos,
      slotPos,
      multiplier: 0.5,
      penaltyPct: 50,
      isOutOfPosition: true,
      severity: 'critical',
      lineDistance: 3,
    };
  }

  const dist = Math.abs(OUTFIELD_LINE_INDEX[naturalPos] - OUTFIELD_LINE_INDEX[slotPos]);
  if (dist === 1) {
    return {
      naturalPos,
      slotPos,
      multiplier: 0.9,
      penaltyPct: 10,
      isOutOfPosition: true,
      severity: 'mild',
      lineDistance: 1,
    };
  }

  return {
    naturalPos,
    slotPos,
    multiplier: 0.7,
    penaltyPct: 30,
    isOutOfPosition: true,
    severity: 'severe',
    lineDistance: 2,
  };
}

/**
 * Computes the effective OVR of a player when deployed in a given tactical slot.
 */
export function getEffectiveOvr(
  player: Pick<Player, 'position' | 'ovr'>,
  slotPos: Position
): number {
  const { multiplier } = getPositionCompatibility(player.position, slotPos);
  if (multiplier === 1) return player.ovr;
  return Math.max(1, Math.round(player.ovr * multiplier));
}

/**
 * Computes the effective average OVR of a starting XI ordered by formation slots.
 */
export function getEffectiveTeamOvr(
  starters: Pick<Player, 'position' | 'ovr'>[],
  formation: FormationId
): number {
  if (starters.length === 0) return 0;
  const slots = FORMATIONS[formation].slots;
  const count = Math.min(starters.length, slots.length);
  if (count === 0) return 0;
  let total = 0;
  for (let i = 0; i < count; i++) {
    total += getEffectiveOvr(starters[i], slots[i].position);
  }
  return Math.round(total / count);
}

/**
 * Builds a clear Spanish explanatory tooltip for an out-of-position player.
 */
export function getOutOfPositionTooltip(
  player: Pick<Player, 'position' | 'ovr'>,
  slotPos: Position
): string | null {
  const compat = getPositionCompatibility(player.position, slotPos);
  if (!compat.isOutOfPosition) return null;
  const effOvr = getEffectiveOvr(player, slotPos);
  return `Fuera de posición (natural: ${player.position}) · Media ${player.ovr} → ${effOvr} (-${compat.penaltyPct}%)`;
}

export const FORMATIONS: Record<
  FormationId,
  { label: string; slots: { position: Position; x: number; y: number }[] }
> = {
  '4-4-2': {
    label: '4-4-2 Clásico',
    slots: [
      { position: 'POR', x: 50, y: 86 },
      { position: 'DEF', x: 16, y: 72 },
      { position: 'DEF', x: 38, y: 74 },
      { position: 'DEF', x: 62, y: 74 },
      { position: 'DEF', x: 84, y: 72 },
      { position: 'MED', x: 16, y: 48 },
      { position: 'MED', x: 38, y: 50 },
      { position: 'MED', x: 62, y: 50 },
      { position: 'MED', x: 84, y: 48 },
      { position: 'DEL', x: 36, y: 20 },
      { position: 'DEL', x: 64, y: 20 },
    ],
  },
  '4-3-3': {
    label: '4-3-3 Ofensivo',
    slots: [
      { position: 'POR', x: 50, y: 86 },
      { position: 'DEF', x: 16, y: 72 },
      { position: 'DEF', x: 38, y: 74 },
      { position: 'DEF', x: 62, y: 74 },
      { position: 'DEF', x: 84, y: 72 },
      { position: 'MED', x: 26, y: 49 },
      { position: 'MED', x: 50, y: 52 },
      { position: 'MED', x: 74, y: 49 },
      { position: 'DEL', x: 20, y: 22 },
      { position: 'DEL', x: 50, y: 16 },
      { position: 'DEL', x: 80, y: 22 },
    ],
  },
  '3-5-2': {
    label: '3-5-2 Control',
    slots: [
      { position: 'POR', x: 50, y: 86 },
      { position: 'DEF', x: 24, y: 74 },
      { position: 'DEF', x: 50, y: 76 },
      { position: 'DEF', x: 76, y: 74 },
      { position: 'MED', x: 12, y: 48 },
      { position: 'MED', x: 32, y: 52 },
      { position: 'MED', x: 50, y: 46 },
      { position: 'MED', x: 68, y: 52 },
      { position: 'MED', x: 88, y: 48 },
      { position: 'DEL', x: 36, y: 20 },
      { position: 'DEL', x: 64, y: 20 },
    ],
  },
  '5-3-2': {
    label: '5-3-2 Cerrojazo',
    slots: [
      { position: 'POR', x: 50, y: 86 },
      { position: 'DEF', x: 12, y: 69 },
      { position: 'DEF', x: 31, y: 74 },
      { position: 'DEF', x: 50, y: 76 },
      { position: 'DEF', x: 69, y: 74 },
      { position: 'DEF', x: 88, y: 69 },
      { position: 'MED', x: 28, y: 48 },
      { position: 'MED', x: 50, y: 50 },
      { position: 'MED', x: 72, y: 48 },
      { position: 'DEL', x: 36, y: 20 },
      { position: 'DEL', x: 64, y: 20 },
    ],
  },
  '4-2-3-1': {
    label: '4-2-3-1 Equilibrio',
    slots: [
      { position: 'POR', x: 50, y: 86 },
      { position: 'DEF', x: 16, y: 72 },
      { position: 'DEF', x: 38, y: 75 },
      { position: 'DEF', x: 62, y: 75 },
      { position: 'DEF', x: 84, y: 72 },
      { position: 'MED', x: 36, y: 56 },
      { position: 'MED', x: 64, y: 56 },
      { position: 'MED', x: 22, y: 36 },
      { position: 'MED', x: 50, y: 35 },
      { position: 'MED', x: 78, y: 36 },
      { position: 'DEL', x: 50, y: 16 },
    ],
  },
};

export const MINIGAME_META: Record<
  MinigameType,
  {
    name: string;
    statKey: keyof PlayerStats;
    statLabel: string;
    mainPositions: Position[];
    shortDesc: string;
    controlsHint: string;
  }
> = {
  regate: {
    name: 'Regate',
    statKey: 'dri',
    statLabel: 'Regate',
    mainPositions: ['MED'],
    shortDesc: 'Sin tiempo y a un fallo. Esquiva defensas rivales moviéndote carril a carril.',
    controlsHint: 'Flechas ◀ / ▶ o teclas A / D (paso a paso)',
  },
  ataque: {
    name: 'Ataque',
    statKey: 'atk',
    statLabel: 'Ataque',
    mainPositions: ['DEL'],
    shortDesc: '35s contrarreloj. Dispara a las escuadras superando al portero con la barra de precisión.',
    controlsHint: 'Espacio o clic/tap en la zona verde',
  },
  defensa: {
    name: 'Defensa',
    statKey: 'def',
    statLabel: 'Defensa',
    mainPositions: ['DEF'],
    shortDesc: 'Sin tiempo y a un fallo. Corta a cada delantero justo al pisar la zona amarilla.',
    controlsHint: 'Teclas 1, 2, 3 o botones de carril',
  },
  pases: {
    name: 'Pases',
    statKey: 'pas',
    statLabel: 'Pases',
    mainPositions: ['MED', 'DEF'],
    shortDesc: 'Sin tiempo y a un fallo. Conecta pases antes de que cierre el anillo y evita rivales.',
    controlsHint: 'Clic/tap rápido sobre compañeros del club',
  },
  porteria: {
    name: 'Portería',
    statKey: 'gk',
    statLabel: 'Portería',
    mainPositions: ['POR'],
    shortDesc: 'Sin tiempo y a un fallo. Cada vez más balones simultáneos y círculos más rápidos.',
    controlsHint: 'Teclas 1-6 o clic/tap sobre cada balón',
  },
};

export const TICKET_PRICES: Record<
  TicketPriceLevel,
  { label: string; euro: number; attendanceFactor: number; happinessMod: number; desc: string }
> = {
  low: {
    label: 'Bajo',
    euro: 12,
    attendanceFactor: 1.0,
    happinessMod: 3,
    desc: 'Estadio lleno y afición feliz',
  },
  normal: {
    label: 'Normal',
    euro: 22,
    attendanceFactor: 0.86,
    happinessMod: 0,
    desc: 'Equilibrio entre taquilla y ambiente',
  },
  high: {
    label: 'Alto',
    euro: 36,
    attendanceFactor: 0.65,
    happinessMod: -3,
    desc: 'Mayor ingreso por asiento, menos público',
  },
  abusive: {
    label: 'Abusivo',
    euro: 55,
    attendanceFactor: 0.42,
    happinessMod: -7,
    desc: 'Taquilla agresiva que enfada a la grada',
  },
};

export const SPONSOR_CATALOG: Omit<SponsorContract, 'signedSeason'>[] = [
  {
    id: 'sp_panaderia',
    name: 'Hornos del Estadio',
    tagline: 'Patrocinador de barrio fiable',
    seasonPayout: 1_800_000,
    minStadiumLevel: 1,
  },
  {
    id: 'sp_refresco',
    name: 'Cítrico Sport',
    tagline: 'Bebida isotónica oficial',
    seasonPayout: 3_200_000,
    minStadiumLevel: 1,
  },
  {
    id: 'sp_botas',
    name: 'TacoPro Calzado',
    tagline: 'Equipamiento técnico retro',
    seasonPayout: 5_400_000,
    minStadiumLevel: 2,
  },
  {
    id: 'sp_motor',
    name: 'Motores Iberia',
    tagline: 'Patrocinio principal de camiseta',
    seasonPayout: 8_500_000,
    minStadiumLevel: 4,
  },
  {
    id: 'sp_aereo',
    name: 'VueloGlobal Air',
    tagline: 'Naming rights del estadio',
    seasonPayout: 13_500_000,
    minStadiumLevel: 6,
  },
  {
    id: 'sp_tech',
    name: 'NubeNova Data',
    tagline: 'Socio tecnológico global',
    seasonPayout: 19_000_000,
    minStadiumLevel: 8,
  },
];

export function clampStat(val: number): number {
  return Math.max(1, Math.min(99, Math.round(val)));
}

export function calculatePlayerTier(ovr: number): PlayerTier {
  if (ovr <= TIER_THRESHOLDS.bronzeMax) return 'bronze';
  if (ovr <= TIER_THRESHOLDS.silverMax) return 'silver';
  if (ovr <= TIER_THRESHOLDS.goldMax) return 'gold';
  return 'diamond';
}

/** Shared canonical helper mapping any OVR / stat (0-99) to its PlayerTier. */
export const getTierFromOvr = calculatePlayerTier;

export function getTierLabel(tier: PlayerTier): string {
  switch (tier) {
    case 'bronze':
      return 'Bronce';
    case 'silver':
      return 'Plata';
    case 'gold':
      return 'Oro';
    case 'diamond':
      return 'Diamante';
  }
}

export function calculatePlayerOvr(position: Position, stats: PlayerStats): number {
  let weighted = 0;
  switch (position) {
    case 'POR':
      weighted =
        stats.gk * 0.62 + stats.def * 0.16 + stats.pas * 0.14 + stats.dri * 0.04 + stats.atk * 0.04;
      break;
    case 'DEF':
      weighted =
        stats.def * 0.52 + stats.pas * 0.22 + stats.dri * 0.12 + stats.atk * 0.10 + stats.gk * 0.04;
      break;
    case 'MED':
      weighted =
        stats.pas * 0.34 + stats.dri * 0.32 + stats.atk * 0.16 + stats.def * 0.16 + stats.gk * 0.02;
      break;
    case 'DEL':
      weighted =
        stats.atk * 0.50 + stats.dri * 0.26 + stats.pas * 0.16 + stats.def * 0.06 + stats.gk * 0.02;
      break;
  }
  return clampStat(weighted);
}

export function calculateMarketValue(ovr: number): number {
  const tier = calculatePlayerTier(ovr);
  const base = Math.pow(Math.max(ovr - 25, 10), 2.45) * 42;
  const tierMult =
    tier === 'diamond' ? 2.4 : tier === 'gold' ? 1.65 : tier === 'silver' ? 1.15 : 0.85;
  return Math.round((base * tierMult) / 10_000) * 10_000;
}

export function calculateSeasonSalary(ovr: number): number {
  const value = calculateMarketValue(ovr);
  const tier = calculatePlayerTier(ovr);
  const rate =
    tier === 'diamond' ? 0.26 : tier === 'gold' ? 0.22 : tier === 'silver' ? 0.18 : 0.15;
  return Math.max(90_000, Math.round((value * rate) / 10_000) * 10_000);
}

export function calculateProratedSponsorIncome(
  sponsors: SponsorContract[],
  totalRounds: number
): number {
  if (totalRounds <= 0) return 0;
  const totalSeason = sponsors.reduce((acc, s) => acc + s.seasonPayout, 0);
  return Math.round(totalSeason / totalRounds);
}

export function calculateProratedSalaryExpense(players: Player[], totalRounds: number): number {
  if (totalRounds <= 0) return 0;
  const totalSeason = players.reduce((acc, p) => acc + p.seasonSalary, 0);
  return Math.round(totalSeason / totalRounds);
}

export function calculateStadiumCapacity(level: number): number {
  const clamped = Math.max(1, Math.min(10, level));
  return 4_500 + (clamped - 1) * 4_500; // Lv1: 4,500 -> Lv10: 45,000
}

export function calculateStadiumUpgradeCost(currentLevel: number): number {
  if (currentLevel >= 10) return 0;
  return Math.round((1_200_000 * Math.pow(1.48, currentLevel - 1)) / 50_000) * 50_000;
}

export function calculateMaxSponsorSlots(stadiumLevel: number): number {
  if (stadiumLevel >= 7) return 4;
  if (stadiumLevel >= 4) return 3;
  if (stadiumLevel >= 2) return 2;
  return 1;
}

export function calculateAttendanceAndGateReceipts(
  stadiumLevel: number,
  ticketPrice: TicketPriceLevel,
  fanHappiness: number
): { attendance: number; capacity: number; gateReceipts: number } {
  const capacity = calculateStadiumCapacity(stadiumLevel);
  const priceMeta = TICKET_PRICES[ticketPrice];
  const happinessFactor = 0.45 + (Math.max(0, Math.min(100, fanHappiness)) / 100) * 0.6;
  const fillRatio = Math.min(1, Math.max(0.15, priceMeta.attendanceFactor * happinessFactor));
  const attendance = Math.round(capacity * fillRatio);
  const gateReceipts = attendance * priceMeta.euro;
  return { attendance, capacity, gateReceipts };
}

export function calculateFanHappinessDelta(
  matchOutcome: 'win' | 'draw' | 'loss',
  ticketPrice: TicketPriceLevel,
  isHome: boolean
): number {
  const resultDelta = matchOutcome === 'win' ? 6 : matchOutcome === 'draw' ? 1 : -6;
  const ticketDelta = isHome ? TICKET_PRICES[ticketPrice].happinessMod : 0;
  return resultDelta + ticketDelta;
}

export interface DailyTrainingRankingEntry {
  clubId: string;
  score: number;
  attemptsUsed: number;
  rank: number;
  mainDelta: number;
  otherDelta: number;
}

/**
 * Computes the exact daily minigame ranking & stat deltas among human clubs ONLY:
 * - 1st: +3 main pos, +1 rest of squad
 * - 2nd: +2 main pos, 0 rest
 * - 3rd: +1 main pos, 0 rest
 * - 4th+: 0
 * - Last place & 0-point ties: -1 to main pos for ALL clubs tied at the bottom (including non-players at 0).
 */
export function calculateDailyTrainingRanking(
  humanClubIds: string[],
  scores: MinigameDailyScore[],
  date: string,
  type: MinigameType
): DailyTrainingRankingEntry[] {
  if (humanClubIds.length === 0) return [];

  const scoreMap = new Map<string, { score: number; attemptsUsed: number }>();
  for (const clubId of humanClubIds) {
    scoreMap.set(clubId, { score: 0, attemptsUsed: 0 });
  }
  for (const s of scores) {
    if (s.date === date && s.type === type && scoreMap.has(s.clubId)) {
      scoreMap.set(s.clubId, { score: s.bestScore, attemptsUsed: s.attemptsUsed });
    }
  }

  const sorted = humanClubIds
    .map((clubId) => ({
      clubId,
      score: scoreMap.get(clubId)!.score,
      attemptsUsed: scoreMap.get(clubId)!.attemptsUsed,
    }))
    .sort((a, b) => b.score - a.score || a.clubId.localeCompare(b.clubId));

  const minScore = sorted[sorted.length - 1].score;
  const maxScore = sorted[0].score;

  // Competition ranking (1, 1, 3...) for positive scores
  const entries: DailyTrainingRankingEntry[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const item = sorted[i];
    const prev = i > 0 ? sorted[i - 1] : null;
    const rank = prev && prev.score === item.score ? entries[i - 1].rank : i + 1;

    let mainDelta = 0;
    let otherDelta = 0;

    // Rule: 0 points ALWAYS receives -1 penalty (including ties at 0)
    if (item.score === 0) {
      mainDelta = -1;
      otherDelta = 0;
    } else if (sorted.length > 1 && item.score === minScore && minScore < maxScore) {
      // Strictly lowest positive score in a multi-human league (and all tied at that lowest score)
      mainDelta = -1;
      otherDelta = 0;
    } else if (rank === 1) {
      mainDelta = 3;
      otherDelta = 1;
    } else if (rank === 2) {
      mainDelta = 2;
      otherDelta = 0;
    } else if (rank === 3) {
      mainDelta = 1;
      otherDelta = 0;
    }

    entries.push({
      clubId: item.clubId,
      score: item.score,
      attemptsUsed: item.attemptsUsed,
      rank,
      mainDelta,
      otherDelta,
    });
  }

  return entries;
}

export function applyTrainingDeltaToPlayer(
  player: Player,
  type: MinigameType,
  mainDelta: number,
  otherDelta: number
): Player {
  const meta = MINIGAME_META[type];
  const isMain = meta.mainPositions.includes(player.position);
  const delta = isMain ? mainDelta : otherDelta;
  if (delta === 0) return player;

  const updatedStats: PlayerStats = {
    ...player.stats,
    [meta.statKey]: clampStat(player.stats[meta.statKey] + delta),
  };
  const ovr = calculatePlayerOvr(player.position, updatedStats);
  return {
    ...player,
    stats: updatedStats,
    ovr,
    tier: calculatePlayerTier(ovr),
    marketValue: calculateMarketValue(ovr),
    seasonSalary: calculateSeasonSalary(ovr),
  };
}

export function generateCpuOffer(marketValue: number, rand01: number): number {
  // +/- 5% variation around market value
  const factor = 0.95 + Math.max(0, Math.min(1, rand01)) * 0.1;
  return Math.round((marketValue * factor) / 10_000) * 10_000;
}

export function formatMoney(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  if (abs >= 1_000_000) {
    return `${sign}€${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}€${Math.round(abs / 1_000)}K`;
  }
  return `${sign}€${Math.round(abs)}`;
}

export function sortStandings(clubs: Club[]): Club[] {
  return [...clubs]
    .filter((c) => c.status === 'approved')
    .sort((a, b) => {
      if (b.standing.points !== a.standing.points) return b.standing.points - a.standing.points;
      const gdA = a.standing.goalsFor - a.standing.goalsAgainst;
      const gdB = b.standing.goalsFor - b.standing.goalsAgainst;
      if (gdB !== gdA) return gdB - gdA;
      if (b.standing.goalsFor !== a.standing.goalsFor) return b.standing.goalsFor - a.standing.goalsFor;
      return a.clubName.localeCompare(b.clubName);
    });
}

export interface TopScorerEntry {
  key: string;
  playerId?: string;
  playerName: string;
  clubId: string;
  clubName: string;
  clubShortName: string;
  primaryColor: string;
  secondaryColor: string;
  position: Position;
  tier: PlayerTier;
  avatarSeed: string;
  ovr: number;
  goals: number;
  matchesScoredIn: number;
}

export function calculateTopScorers(
  matches: MatchRecord[],
  clubs: Club[],
  players: Player[],
  season: number
): TopScorerEntry[] {
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const playerById = new Map(players.map((p) => [p.id, p]));
  const playerByClubAndName = new Map<string, Player>();
  for (const p of players) {
    if (p.ownerClubId) {
      playerByClubAndName.set(`${p.ownerClubId}__${p.name}`, p);
    }
  }

  const acc = new Map<string, { entry: TopScorerEntry; matchIds: Set<string> }>();

  for (const m of matches) {
    if (m.season !== season || m.status !== 'finished') continue;
    for (const ev of m.timeline) {
      if ((ev.kind !== 'goal' && ev.kind !== 'penalty_goal') || ev.team === 'neutral') continue;
      const clubId = ev.team === 'home' ? m.homeClubId : m.awayClubId;
      const club = clubMap.get(clubId);
      if (!club) continue;
      const matchedPlayer =
        (ev.playerId ? playerById.get(ev.playerId) : undefined) ??
        (ev.playerName ? playerByClubAndName.get(`${clubId}__${ev.playerName}`) : undefined);
      const name = matchedPlayer?.name ?? ev.playerName ?? 'Jugador';
      const key = matchedPlayer?.id ?? `${clubId}__${name}`;

      const existing = acc.get(key);
      if (existing) {
        existing.entry.goals += 1;
        existing.matchIds.add(m.id);
        existing.entry.matchesScoredIn = existing.matchIds.size;
      } else {
        const matchIds = new Set<string>([m.id]);
        acc.set(key, {
          matchIds,
          entry: {
            key,
            playerId: matchedPlayer?.id,
            playerName: name,
            clubId: club.id,
            clubName: club.clubName,
            clubShortName: club.shortName,
            primaryColor: club.primaryColor,
            secondaryColor: club.secondaryColor,
            position: matchedPlayer?.position ?? 'DEL',
            tier: matchedPlayer?.tier ?? 'bronze',
            avatarSeed: matchedPlayer?.avatarSeed ?? key,
            ovr: matchedPlayer?.ovr ?? 55,
            goals: 1,
            matchesScoredIn: 1,
          },
        });
      }
    }
  }

  return Array.from(acc.values())
    .map((v) => v.entry)
    .sort((a, b) => b.goals - a.goals || b.ovr - a.ovr || a.playerName.localeCompare(b.playerName));
}
