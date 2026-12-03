import type {
  Club,
  FormationId,
  LeagueState,
  MatchRecord,
  Player,
  PlayerStats,
  Position,
} from '../types/game';
import {
  ALL_POSITIONS,
  calculateMarketValue,
  calculatePlayerOvr,
  calculatePlayerTier,
  calculateSeasonSalary,
  clampStat,
  DEFAULT_INITIAL_BUDGET,
  FORMATIONS,
  getEffectiveOvr,
  getPositionCompatibility,
  SPONSOR_CATALOG,
} from './calculations';

export function createSeededRng(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST_NAMES = [
  // Españoles, vascos, catalanes y gallegos
  'Mateo', 'Lucas', 'Hugo', 'Iker', 'Nico', 'Gael', 'Bruno', 'Marco', 'Leo', 'Diego',
  'Santi', 'Rafa', 'Tomi', 'Dani', 'Javi', 'Alex', 'Biel', 'Pol', 'Pau', 'Raúl',
  'Saúl', 'Iván', 'Oier', 'Unai', 'Yeray', 'Mikel', 'Gabi', 'Aitor', 'Iñaki', 'Asier',
  'Jon', 'Ander', 'Xabi', 'Marc', 'Oriol', 'Arnau', 'Ferran', 'Aleix', 'Guille', 'Quique',
  'Borja', 'Álvaro', 'Adrián', 'Rubén', 'Óscar', 'Víctor', 'Héctor', 'César', 'Darío', 'Fabián',
  'Gonzalo', 'Ignacio', 'Jorge', 'Manu', 'Mario', 'Martín', 'Miguel', 'Pablo', 'Rodrigo', 'Samuel',
  'Sergio', 'Brais', 'Iago', 'Antón', 'Yago', 'Curro', 'Fran', 'Ismael', 'Néstor', 'Tadeo',
  // Latinos y portugueses
  'Enzo', 'Thiago', 'Vitor', 'Diogo', 'Sandro', 'Matías', 'Joaquín', 'Bautista', 'Franco', 'Facundo',
  'Emiliano', 'Nahuel', 'Lautaro', 'Ramiro', 'Agustín', 'Esteban', 'Camilo', 'Andrés', 'Sebastián', 'Renato',
  'Caio', 'Murilo', 'Henrique', 'Gustavo', 'Duarte', 'Gonçalo', 'Tiago', 'Afonso', 'Filipe', 'Tomás',
  // Europeos e internacionales habituales en fútbol
  'Luka', 'Elias', 'Tariq', 'Sami', 'Nabil', 'Filip', 'Milan', 'Stefan', 'Dorian', 'Léon',
  'Théo', 'Jules', 'Bastien', 'Matteo', 'Lorenzo', 'Davide', 'Simone', 'Niccolò', 'Jonas', 'Niklas',
  'Lukas', 'Timo', 'Bram', 'Daan', 'Sven', 'Kasper', 'Mikkel', 'Callum', 'Owen', 'Kieran',
];

const LAST_NAMES = [
  // Españoles y latinos
  'Vega', 'Rojas', 'Molina', 'Navarro', 'Torres', 'Vidal', 'Castro', 'Silva', 'Mendes', 'Soria',
  'Lozano', 'Pardo', 'Blanco', 'Mora', 'Cano', 'Ibarra', 'Rivas', 'Salas', 'Prado', 'Duarte',
  'Bravo', 'Ortega', 'Cortés', 'Campos', 'Báez', 'Vargas', 'Luna', 'Ramos', 'Aguilar', 'Gómez',
  'Núñez', 'Peña', 'Suárez', 'Herrera', 'Garrido', 'Bello', 'Sanz', 'Acosta', 'Alonso', 'Álvarez',
  'Arias', 'Arroyo', 'Benítez', 'Bermúdez', 'Cabrera', 'Calvo', 'Cárdenas', 'Carmona', 'Carrasco', 'Castillo',
  'Cervantes', 'Chávez', 'Cordero', 'Crespo', 'Cruz', 'Delgado', 'Díaz', 'Domínguez', 'Durán', 'Escobar',
  'Espinosa', 'Estévez', 'Expósito', 'Falcón', 'Fernández', 'Flores', 'Fuentes', 'Gallego', 'García', 'Giménez',
  'Guerra', 'Guerrero', 'Gutiérrez', 'Hidalgo', 'Iglesias', 'Jiménez', 'Juárez', 'Lara', 'León', 'Linares',
  'López', 'Macías', 'Marín', 'Márquez', 'Martínez', 'Medina', 'Mendoza', 'Merino', 'Miranda', 'Montes',
  'Morales', 'Moreno', 'Muñoz', 'Nieto', 'Ochoa', 'Olivares', 'Orozco', 'Palacios', 'Paredes', 'Pastor',
  'Peralta', 'Pérez', 'Pineda', 'Ponce', 'Prieto', 'Quintero', 'Ramírez', 'Reyes', 'Robles', 'Romero',
  'Rubio', 'Ruiz', 'Salazar', 'Sánchez', 'Santana', 'Santos', 'Serrano', 'Solís', 'Soto', 'Tapia',
  'Valdés', 'Valencia', 'Valverde', 'Vázquez', 'Velasco', 'Vera', 'Villalba', 'Zamora', 'Zárate', 'Zúñiga',
  // Europeos
  'Ferreira', 'Moretti', 'Kovacic', 'Bianchi', 'Conti', 'Ricci', 'Marchetti', 'Bellini', 'Lombardi', 'Gallo',
  'Laurent', 'Morel', 'Girard', 'Mercier', 'Lefevre', 'Rousseau', 'Fontaine', 'Chevalier', 'Vogel', 'Keller',
  'Weber', 'Richter', 'Bauer', 'Brandt', 'De Vries', 'Bakker', 'Jansen', 'Lindqvist', 'Nyman', 'Novak',
  'Horvat', 'Petrovic', 'Babic', 'Fletcher', 'Bennett', 'Walsh', 'Byrne', 'McAllister', 'Carvalho', 'Tavares',
];

function pickUniquePlayerName(rng: () => number, usedNames?: Set<string>): string {
  const fCount = FIRST_NAMES.length;
  const lCount = LAST_NAMES.length;
  const startF = Math.floor(rng() * fCount);
  const startL = Math.floor(rng() * lCount);

  if (!usedNames) {
    return `${FIRST_NAMES[startF]} ${LAST_NAMES[startL]}`;
  }

  for (let attempt = 0; attempt < 500; attempt++) {
    const fi = (startF + attempt * 7) % fCount;
    const li = (startL + attempt * 13 + Math.floor(attempt / fCount)) % lCount;
    const candidate = `${FIRST_NAMES[fi]} ${LAST_NAMES[li]}`;
    const key = candidate.toLowerCase();
    if (!usedNames.has(key)) {
      usedNames.add(key);
      return candidate;
    }
  }

  // Fallback if somehow exhausted (unreachable for <15,000 players)
  const fallback = `${FIRST_NAMES[startF]} ${LAST_NAMES[startL]} Jr.`;
  usedNames.add(fallback.toLowerCase());
  return fallback;
}

const BOT_CLUBS = [
  { name: 'Atlético Norte', short: 'ATN', p: '#B91C1C', s: '#F8FAFC' },
  { name: 'Real Valdivia', short: 'RVA', p: '#1D4ED8', s: '#FEF08A' },
  { name: 'Sporting Bruma', short: 'SPB', p: '#15803D', s: '#FFFFFF' },
  { name: 'Deportivo Sol', short: 'DSO', p: '#D97706', s: '#1E293B' },
  { name: 'Unión Costera', short: 'UCO', p: '#0369A1', s: '#E0F2FE' },
  { name: 'CD Montaña', short: 'CDM', p: '#4D7C0F', s: '#FEF3C7' },
  { name: 'Rayo Sur', short: 'RSU', p: '#991B1B', s: '#FDE047' },
  { name: 'CF Ribera', short: 'CFR', p: '#334155', s: '#F1F5F9' },
  { name: 'Olímpico Arena', short: 'OLA', p: '#0F766E', s: '#CCFBF1' },
  { name: 'Racing Mirador', short: 'RMI', p: '#1E3A8A', s: '#BFDBFE' },
  { name: 'Juventud Valle', short: 'JVA', p: '#7C2D12', s: '#FFEDD5' },
  { name: 'Inter Puerto', short: 'IPU', p: '#111827', s: '#38BDF8' },
  { name: 'Estrella Roja FC', short: 'ERF', p: '#DC2626', s: '#FFFFFF' },
  { name: 'Titanes del Llano', short: 'TDL', p: '#52525B', s: '#FACC15' },
  { name: 'Celta Bravo', short: 'CBR', p: '#0284C7', s: '#FFFFFF' },
  { name: 'Huracán Este', short: 'HES', p: '#EA580C', s: '#FFF7ED' },
];

function randInt(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export function generatePlayerForTargetOvr(
  id: string,
  ownerClubId: string | null,
  position: Position,
  targetOvr: number,
  rng: () => number,
  usedNames?: Set<string>
): Player {
  const fullName = pickUniquePlayerName(rng, usedNames);

  const spread = (offset: number, jitter = 6) =>
    clampStat(targetOvr + offset + Math.round((rng() * 2 - 1) * jitter));

  let stats: PlayerStats;
  switch (position) {
    case 'POR':
      stats = {
        gk: spread(4, 4),
        def: spread(-6, 6),
        pas: spread(-8, 6),
        dri: spread(-18, 6),
        atk: spread(-22, 6),
      };
      break;
    case 'DFC':
      stats = {
        def: spread(5, 4),
        pas: spread(-4, 5),
        dri: spread(-10, 5),
        atk: spread(-15, 5),
        gk: clampStat(12 + Math.round(rng() * 14)),
      };
      break;
    case 'LI':
    case 'LD':
      stats = {
        def: spread(2, 4),
        pas: spread(0, 5),
        dri: spread(-1, 5),
        atk: spread(-8, 5),
        gk: clampStat(12 + Math.round(rng() * 12)),
      };
      break;
    case 'MCD':
      stats = {
        def: spread(3, 4),
        pas: spread(2, 4),
        dri: spread(-3, 5),
        atk: spread(-9, 5),
        gk: clampStat(12 + Math.round(rng() * 12)),
      };
      break;
    case 'MC':
      stats = {
        pas: spread(3, 4),
        dri: spread(2, 4),
        def: spread(-2, 5),
        atk: spread(-3, 5),
        gk: clampStat(12 + Math.round(rng() * 12)),
      };
      break;
    case 'MCO':
      stats = {
        pas: spread(4, 4),
        dri: spread(3, 4),
        atk: spread(2, 5),
        def: spread(-12, 5),
        gk: clampStat(10 + Math.round(rng() * 12)),
      };
      break;
    case 'MI':
    case 'MD':
      stats = {
        dri: spread(4, 4),
        pas: spread(2, 4),
        atk: spread(0, 5),
        def: spread(-8, 5),
        gk: clampStat(10 + Math.round(rng() * 12)),
      };
      break;
    case 'EI':
    case 'ED':
      stats = {
        dri: spread(4, 4),
        atk: spread(3, 4),
        pas: spread(-2, 5),
        def: spread(-15, 5),
        gk: clampStat(10 + Math.round(rng() * 12)),
      };
      break;
    case 'DC':
      stats = {
        atk: spread(5, 4),
        dri: spread(0, 5),
        pas: spread(-6, 5),
        def: spread(-16, 5),
        gk: clampStat(10 + Math.round(rng() * 12)),
      };
      break;
  }

  // Fine-tune primary & secondary stat so actual OVR lands right on targetOvr
  const primaryKey: keyof PlayerStats =
    position === 'POR'
      ? 'gk'
      : position === 'DFC' || position === 'LI' || position === 'LD' || position === 'MCD'
        ? 'def'
        : position === 'MC' || position === 'MCO'
          ? 'pas'
          : position === 'MI' || position === 'MD'
            ? 'dri'
            : 'atk';
  const secondaryKey: keyof PlayerStats | null =
    position === 'MCD' || position === 'LI' || position === 'LD'
      ? 'pas'
      : position === 'MC' || position === 'MCO'
        ? 'dri'
        : position === 'MI' || position === 'MD'
          ? 'pas'
          : position === 'EI' || position === 'ED'
            ? 'dri'
            : null;
  let ovr = calculatePlayerOvr(position, stats);
  let guard = 0;
  while (ovr !== targetOvr && guard < 18) {
    const diff = targetOvr - ovr;
    stats[primaryKey] = clampStat(stats[primaryKey] + diff);
    if (secondaryKey) {
      stats[secondaryKey] = clampStat(stats[secondaryKey] + Math.sign(diff));
    }
    ovr = calculatePlayerOvr(position, stats);
    guard++;
  }

  const tier = calculatePlayerTier(ovr);
  return {
    id,
    ownerClubId,
    name: fullName,
    position,
    avatarSeed: `${id}_${Math.floor(rng() * 99999)}`,
    stats,
    ovr,
    tier,
    marketValue: calculateMarketValue(ovr),
    seasonSalary: calculateSeasonSalary(ovr),
    stamina: 100,
    isForSale: false,
    cpuOfferAmount: null,
  };
}

/**
 * PRD Requirement: Exactly 14 initial players covering all 12 specific positions
 * (2 POR, 4 DEF, 5 MED, 3 DEL) with OVR strictly between 40 and 65.
 */
export function generateInitialSquad(
  clubId: string,
  seed: string,
  usedNames?: Set<string>
): Player[] {
  const rng = createSeededRng(`squad_${clubId}_${seed}`);
  const localUsed = usedNames ?? new Set<string>();
  const positions: Position[] = [
    'POR', 'POR',
    'DFC', 'DFC', 'LI', 'LD',
    'MCD', 'MC', 'MCO', 'MI', 'MD',
    'EI', 'ED', 'DC',
  ];

  return positions.map((pos, idx) => {
    // Strictly between 40 and 65 inclusive
    const targetOvr = randInt(rng, 42, 64);
    const p = generatePlayerForTargetOvr(
      `pl_${clubId}_${idx + 1}`,
      clubId,
      pos,
      targetOvr,
      rng,
      localUsed
    );
    // Double-check strict 40-65 clamp invariant
    if (p.ovr < 40 || p.ovr > 65) {
      const clampedOvr = Math.max(40, Math.min(65, p.ovr));
      return {
        ...p,
        ovr: clampedOvr,
        tier: calculatePlayerTier(clampedOvr),
        marketValue: calculateMarketValue(clampedOvr),
        seasonSalary: calculateSeasonSalary(clampedOvr),
      };
    }
    return p;
  });
}

function solveMinAssignment(cost: number[][], rows: number, cols: number): number[] {
  // 1-indexed Kuhn-Munkres (Hungarian) algorithm for rectangular matrices (rows <= cols)
  const u = new Array<number>(rows + 1).fill(0);
  const v = new Array<number>(cols + 1).fill(0);
  const p = new Array<number>(cols + 1).fill(0);
  const way = new Array<number>(cols + 1).fill(0);

  for (let i = 1; i <= rows; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array<number>(cols + 1).fill(Infinity);
    const used = new Array<boolean>(cols + 1).fill(false);

    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= cols; j++) {
        if (!used[j]) {
          const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
          if (cur < minv[j]) {
            minv[j] = cur;
            way[j] = j0;
          }
          if (minv[j] < delta) {
            delta = minv[j];
            j1 = j;
          }
        }
      }
      for (let j = 0; j <= cols; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);

    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  const assignment = new Array<number>(rows).fill(-1);
  for (let j = 1; j <= cols; j++) {
    if (p[j] > 0) {
      assignment[p[j] - 1] = j - 1;
    }
  }
  return assignment;
}

/**
 * Optimal Auto-11 lineup builder: solves maximum-weight bipartite matching
 * maximizing total effective OVR (with out-of-position penalties), then
 * minimizing total position penalty as tie-breaker, then favoring higher stamina.
 */
export function buildAutoLineup(
  players: Player[],
  formation: FormationId
): { starterIds: string[]; benchIds: string[] } {
  const slots = FORMATIONS[formation].slots;
  if (players.length === 0) {
    return { starterIds: [], benchIds: [] };
  }

  const sortedPlayers = [...players].sort(
    (a, b) => b.ovr - a.ovr || b.stamina - a.stamina || a.id.localeCompare(b.id)
  );

  const MAX_SCORE = 100_000_000;
  const scoreSlotPlayer = (slotPos: Position, player: Player): number => {
    const compat = getPositionCompatibility(player.position, slotPos);
    const effOvr = getEffectiveOvr(player, slotPos);
    // Strict lexicographical priority:
    // 1) Total effective OVR (1_000_000 per OVR point)
    // 2) Lower out-of-position penalty (up to 10_000 per slot; 11 * 10_000 << 1_000_000)
    // 3) Stamina tie-breaker (0..100)
    return effOvr * 1_000_000 + (100 - compat.penaltyPct) * 100 + Math.min(100, Math.max(0, Math.round(player.stamina)));
  };

  let starterIds: string[];

  if (sortedPlayers.length >= slots.length) {
    const cost = slots.map((slot) =>
      sortedPlayers.map((player) => MAX_SCORE - scoreSlotPlayer(slot.position, player))
    );
    const assignedPlayerIdx = solveMinAssignment(cost, slots.length, sortedPlayers.length);
    starterIds = assignedPlayerIdx.map((pIdx) => sortedPlayers[pIdx].id);
  } else {
    // Fewer than 11 players in squad: assign each player to the best available slot
    const cost = sortedPlayers.map((player) =>
      slots.map((slot) => MAX_SCORE - scoreSlotPlayer(slot.position, player))
    );
    const assignedSlotIdx = solveMinAssignment(cost, sortedPlayers.length, slots.length);
    const bySlot = new Array<string | null>(slots.length).fill(null);
    assignedSlotIdx.forEach((slotIdx, pIdx) => {
      if (slotIdx >= 0) bySlot[slotIdx] = sortedPlayers[pIdx].id;
    });
    starterIds = bySlot.filter((id): id is string => id !== null);
  }

  const starterSet = new Set(starterIds);
  const benchIds = sortedPlayers.filter((p) => !starterSet.has(p.id)).map((p) => p.id);

  return { starterIds, benchIds };
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const OUTFIELD_MARKET_POOL: readonly Position[] = [
  'DFC', 'DFC', 'LI', 'LD',
  'MCD', 'MC', 'MC', 'MCO', 'MI', 'MD',
  'EI', 'ED', 'DC', 'DC',
];

/**
 * Generates a balanced daily market rotation covering all 12 positions with realistic scarcity:
 * - Bronce: 35% | Plata: 45% | Oro: 17% | Diamante: 3% (hard cap: max 1 Diamond per rotation)
 */
export function generateDailyMarketPlayers(
  count: number,
  seed: string,
  usedNames?: Set<string>
): Player[] {
  const clampedCount = Math.max(10, Math.min(50, count));
  const rng = createSeededRng(`market_${seed}`);
  const localUsed = usedNames ?? new Set<string>();

  // Build balanced position schedule so every rotation spreads across the 12 roles
  const positionQueue: Position[] = [];
  if (clampedCount >= ALL_POSITIONS.length) {
    positionQueue.push(...shuffleWithRng(ALL_POSITIONS, rng));
  } else {
    // 10 or 11 players: guarantee 1 POR + varied outfield positions from all lines
    const outfield = shuffleWithRng(ALL_POSITIONS.filter((p) => p !== 'POR'), rng);
    positionQueue.push('POR', ...outfield.slice(0, clampedCount - 1));
  }

  let gkCount = positionQueue.filter((p) => p === 'POR').length;
  const maxGks = Math.max(1, Math.min(3, Math.ceil(clampedCount / 14)));
  let extraBag = shuffleWithRng(OUTFIELD_MARKET_POOL, rng);
  let bagIdx = 0;

  while (positionQueue.length < clampedCount) {
    if (gkCount < maxGks && positionQueue.length >= 16 && rng() < 0.08) {
      positionQueue.push('POR');
      gkCount++;
      continue;
    }
    if (bagIdx >= extraBag.length) {
      extraBag = shuffleWithRng(OUTFIELD_MARKET_POOL, rng);
      bagIdx = 0;
    }
    positionQueue.push(extraBag[bagIdx++]);
  }

  const finalPositions = shuffleWithRng(positionQueue, rng);
  const result: Player[] = [];
  let diamondCount = 0;

  for (let i = 0; i < clampedCount; i++) {
    const roll = rng();
    let targetOvr: number;
    if (roll < 0.35) {
      targetOvr = randInt(rng, 45, 59); // Bronce (35%)
    } else if (roll < 0.80) {
      targetOvr = randInt(rng, 60, 75); // Plata (45%)
    } else if (roll < 0.97) {
      targetOvr = randInt(rng, 76, 90); // Oro (17%)
    } else if (diamondCount < 1) {
      targetOvr = randInt(rng, 91, 97); // Diamante (3%, max 1 per rotation)
      diamondCount++;
    } else {
      targetOvr = randInt(rng, 82, 90); // Downgrade extra diamond roll to high Gold
    }

    const pos = finalPositions[i];
    result.push(
      generatePlayerForTargetOvr(`mkt_${seed}_${i + 1}`, null, pos, targetOvr, rng, localUsed)
    );
  }
  return result;
}

export function generateBotClubsAndPlayers(
  neededCount: number,
  existingClubNames: string[],
  season: number,
  seed: string,
  usedNames?: Set<string>,
  initialBudget = DEFAULT_INITIAL_BUDGET
): { clubs: Club[]; players: Player[] } {
  const rng = createSeededRng(`bots_${seed}`);
  const localUsed = usedNames ?? new Set<string>();
  const used = new Set(existingClubNames.map((n) => n.toLowerCase()));
  const clubs: Club[] = [];
  const players: Player[] = [];

  let cursor = 0;
  for (let i = 0; i < neededCount; i++) {
    while (cursor < BOT_CLUBS.length && used.has(BOT_CLUBS[cursor].name.toLowerCase())) {
      cursor++;
    }
    const preset = BOT_CLUBS[cursor % BOT_CLUBS.length];
    const suffix = cursor >= BOT_CLUBS.length ? ` ${i + 1}` : '';
    const clubName = `${preset.name}${suffix}`;
    used.add(clubName.toLowerCase());
    cursor++;

    const clubId = `bot_${seed}_${i + 1}`;
    const squad = generateInitialSquad(clubId, `${seed}_${i}`, localUsed);
    const formations: FormationId[] = ['4-4-2', '4-3-3', '3-5-2', '4-2-3-1', '5-3-2'];
    const formation = formations[Math.floor(rng() * formations.length)];
    const lineup = buildAutoLineup(squad, formation);

    clubs.push({
      id: clubId,
      userId: null,
      managerName: 'IA Bot',
      isBot: true,
      status: 'approved',
      clubName,
      shortName: preset.short,
      primaryColor: preset.p,
      secondaryColor: preset.s,
      budget: initialBudget,
      stadiumLevel: 1,
      ticketPrice: 'normal',
      fanHappiness: 65,
      sponsors: [{ ...SPONSOR_CATALOG[0], signedSeason: season }],
      tactics: {
        formation,
        mentality: 'balanced',
        starterIds: lineup.starterIds,
        benchIds: lineup.benchIds,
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
    });
    players.push(...squad);
  }

  return { clubs, players };
}

/**
 * Generates a complete double round-robin (ida y vuelta) league calendar.
 */
export function computeScheduledTimestampForRound(
  roundIndexZeroBased: number,
  matchesPerDay: 1 | 2,
  matchHours: string[],
  baseDateMs = Date.now()
): number {
  const hours =
    matchHours.length >= matchesPerDay
      ? matchHours
      : matchesPerDay === 2
      ? ['13:00', '20:00']
      : ['20:00'];

  const dayOffset = Math.floor(roundIndexZeroBased / matchesPerDay);
  const slotIdx = roundIndexZeroBased % matchesPerDay;
  const [hh, mm] = (hours[slotIdx] ?? '20:00').split(':').map((n) => Number(n) || 0);

  // Check if the very first slot of round 0 today is already in the past; if so, shift the whole calendar by +1 day
  const [firstHh, firstMm] = (hours[0] ?? '20:00').split(':').map((n) => Number(n) || 0);
  const firstSlotToday = new Date(baseDateMs);
  firstSlotToday.setHours(firstHh, firstMm, 0, 0);
  const startTomorrowShift = firstSlotToday.getTime() <= baseDateMs ? 1 : 0;

  const d = new Date(baseDateMs);
  d.setHours(hh, mm, 0, 0);
  d.setDate(d.getDate() + dayOffset + startTomorrowShift);
  return d.getTime();
}

export function generateRoundRobinSchedule(
  clubIds: string[],
  season: number,
  matchesPerDay: 1 | 2,
  firstMatchTimeMs: number,
  matchHours?: string[]
): MatchRecord[] {
  const teams = [...clubIds];
  if (teams.length % 2 !== 0) {
    teams.push('BYE');
  }
  const n = teams.length;
  const singleLegRounds = n - 1;
  const half = n / 2;

  const firstLeg: { round: number; home: string; away: string }[] = [];
  const rotating = teams.slice(1);

  for (let r = 0; r < singleLegRounds; r++) {
    const roundTeams = [teams[0], ...rotating];
    for (let i = 0; i < half; i++) {
      const t1 = roundTeams[i];
      const t2 = roundTeams[n - 1 - i];
      if (t1 !== 'BYE' && t2 !== 'BYE') {
        const home = (r + i) % 2 === 0 ? t1 : t2;
        const away = home === t1 ? t2 : t1;
        firstLeg.push({ round: r + 1, home, away });
      }
    }
    const last = rotating.pop()!;
    rotating.unshift(last);
  }

  const secondLeg = firstLeg.map((m) => ({
    round: m.round + singleLegRounds,
    home: m.away,
    away: m.home,
  }));

  const allPairs = [...firstLeg, ...secondLeg];
  const intervalMs = matchesPerDay === 2 ? 12 * 3600 * 1000 : 24 * 3600 * 1000;

  return allPairs.map((pair, idx) => ({
    id: `m_s${season}_r${pair.round}_${idx + 1}`,
    season,
    round: pair.round,
    homeClubId: pair.home,
    awayClubId: pair.away,
    scheduledAt: matchHours?.length
      ? computeScheduledTimestampForRound(pair.round - 1, matchesPerDay, matchHours, firstMatchTimeMs)
      : firstMatchTimeMs + (pair.round - 1) * intervalMs,
    status: 'scheduled',
    homeScore: 0,
    awayScore: 0,
    timeline: [],
  }));
}

export function generateInviteCode(seed: string): string {
  const rng = createSeededRng(`code_${seed}_${Date.now()}`);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'GOL-';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(rng() * chars.length)];
  }
  return out;
}

export function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createDemoLeagueState(
  userId: string,
  managerName: string,
  seedOverride?: string
): LeagueState {
  const today = getTodayIso();
  const season = 1;
  const demoSeed =
    seedOverride ?? `demo_${Date.now().toString(36)}_${Math.floor(Math.random() * 1_000_000)}`;

  const usedNames = new Set<string>();
  const userClubId = `club_${userId}`;
  const userSquad = generateInitialSquad(userClubId, `${demoSeed}_user`, usedNames);
  const userLineup = buildAutoLineup(userSquad, '4-3-3');

  const userClub: Club = {
    id: userClubId,
    userId,
    managerName,
    isBot: false,
    status: 'approved',
    clubName: 'FC Barrio Alto',
    shortName: 'FBA',
    primaryColor: '#15803D',
    secondaryColor: '#FDE047',
    budget: DEFAULT_INITIAL_BUDGET,
    stadiumLevel: 2,
    ticketPrice: 'normal',
    fanHappiness: 74,
    sponsors: [{ ...SPONSOR_CATALOG[1], signedSeason: season }],
    tactics: {
      formation: '4-3-3',
      mentality: 'balanced',
      starterIds: userLineup.starterIds,
      benchIds: userLineup.benchIds,
    },
    standing: { played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, points: 0 },
  };

  // 3 friendly human rivals so Daily Training Leaderboard & Direct Offers shine immediately
  const friendPresets = [
    { id: 'club_carlos', name: 'Carlos', club: 'Rayo Oficina CF', short: 'ROF', p: '#B91C1C', s: '#FFFFFF', form: '4-4-2' as FormationId },
    { id: 'club_ana', name: 'Ana', club: 'Estrella Verde FC', short: 'EVF', p: '#0F766E', s: '#FEF08A', form: '4-2-3-1' as FormationId },
    { id: 'club_luis', name: 'Luis', club: 'Real Café Unido', short: 'RCU', p: '#1D4ED8', s: '#F8FAFC', form: '3-5-2' as FormationId },
  ];

  const friendClubs: Club[] = [];
  const allPlayers: Player[] = [...userSquad];

  for (const fp of friendPresets) {
    const sq = generateInitialSquad(fp.id, `${demoSeed}_${fp.id}`, usedNames);
    const ln = buildAutoLineup(sq, fp.form);
    allPlayers.push(...sq);
    friendClubs.push({
      id: fp.id,
      userId: fp.id,
      managerName: fp.name,
      isBot: false,
      isSimulatedFriend: true,
      status: 'approved',
      clubName: fp.club,
      shortName: fp.short,
      primaryColor: fp.p,
      secondaryColor: fp.s,
      budget: DEFAULT_INITIAL_BUDGET,
      stadiumLevel: 2,
      ticketPrice: 'normal',
      fanHappiness: 70,
      sponsors: [{ ...SPONSOR_CATALOG[0], signedSeason: season }],
      tactics: {
        formation: fp.form,
        mentality: 'balanced',
        starterIds: ln.starterIds,
        benchIds: ln.benchIds,
      },
      standing: { played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, points: 0 },
    });
  }

  // Fill remaining 6 slots with AI Bots -> 10 teams total
  const bots = generateBotClubsAndPlayers(
    6,
    [userClub.clubName, ...friendClubs.map((c) => c.clubName)],
    season,
    `${demoSeed}_bots`,
    usedNames,
    DEFAULT_INITIAL_BUDGET
  );
  const clubs = [userClub, ...friendClubs, ...bots.clubs];
  allPlayers.push(...bots.players);

  // Daily market players (16 players)
  const marketPlayers = generateDailyMarketPlayers(16, `${today}_${demoSeed}`, usedNames);
  allPlayers.push(...marketPlayers);

  // Schedule: next match starts in 45 minutes so countdown looks authentic & user can launch anytime
  const firstMatchMs = Date.now() + 45 * 60 * 1000;
  const matches = generateRoundRobinSchedule(
    clubs.map((c) => c.id),
    season,
    2,
    firstMatchMs
  );
  const totalRounds = (clubs.length - 1) * 2;

  // Seed realistic friend scores in today's training so ranking competition is immediately clear
  const minigameScores = [
    { clubId: 'club_carlos', date: today, type: 'regate' as const, bestScore: 260, attemptsUsed: 2 },
    { clubId: 'club_ana', date: today, type: 'regate' as const, bestScore: 310, attemptsUsed: 3 },
    { clubId: 'club_carlos', date: today, type: 'ataque' as const, bestScore: 420, attemptsUsed: 2 },
    { clubId: 'club_ana', date: today, type: 'porteria' as const, bestScore: 380, attemptsUsed: 3 },
    { clubId: 'club_luis', date: today, type: 'pases' as const, bestScore: 290, attemptsUsed: 1 },
    { clubId: 'club_ana', date: today, type: 'defensa' as const, bestScore: 340, attemptsUsed: 2 },
  ];

  const now = Date.now();
  const feed = [
    {
      id: 'fd_1',
      category: 'league' as const,
      message: 'Temporada 1 iniciada con 10 clubes (4 amigos + 6 Bots IA). ¡Suerte en la Jornada 1!',
      createdAt: now - 3600_000 * 3,
    },
    {
      id: 'fd_2',
      category: 'training' as const,
      message: 'Ana lidera provisionalmente Portería con 380 pts y Regate con 310 pts.',
      createdAt: now - 3600_000 * 2,
    },
    {
      id: 'fd_3',
      category: 'stadium' as const,
      message: 'FC Barrio Alto firmó contrato de temporada con Cítrico Sport (€3.20M prorrateados).',
      createdAt: now - 3600_000,
    },
    {
      id: 'fd_4',
      category: 'transfer' as const,
      message: 'El mercado diario ya está abierto con 16 futbolistas disponibles por puja ciega.',
      createdAt: now - 1200_000,
    },
  ];

  return {
    id: 'demo_liga_oficina',
    name: 'Liga de la Oficina T1',
    inviteCode: 'GOL-OFI26',
    adminId: userId,
    status: 'active',
    maxTeams: 10,
    matchesPerDay: 2,
    matchHours: ['13:00', '20:00'],
    marketSize: 16,
    initialBudget: DEFAULT_INITIAL_BUDGET,
    stateVersion: 1,
    currentSeason: season,
    totalRounds,
    currentRound: 1,
    activeDate: today,
    clubs,
    players: allPlayers,
    minigameScores,
    marketBids: [],
    transferOffers: [],
    transferHistory: [],
    matches,
    feed,
    champions: [],
  };
}
