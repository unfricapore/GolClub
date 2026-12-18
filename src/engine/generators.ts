import type {
  ActiveConsumableEffect,
  Club,
  ClubCrestConfig,
  CountryCode,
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
  generatePlayerAge,
  getEffectiveOvr,
  getPositionCompatibility,
  getTrainingRoundKey,
  hasActiveRoleFit,
  isPlayerAvailableForMatch,
  isPlayerKnocked,
  selectFeaturedMatchId,
  SPONSOR_CATALOG,
} from './calculations';
import {
  DEFAULT_NEW_LEAGUE_ECONOMY_MODULES,
  DYNAMIC_SPONSOR_CATALOG,
} from '../config/economyBalance';
import { DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS } from '../config/draftBalance';
import { STAFF_EFFECT_TABLES } from '../config/staffBalance';
import {
  ALL_COUNTRY_CODES,
  COUNTRY_CATALOG,
  pickWeightedCountryCode,
} from './nationalities';
import { YOUTH_ACADEMY_CONFIG } from '../config/careerBalance';
import { PACK_DEFINITIONS, rollPackTarget } from '../config/packBalance';
import type { PackRewardItem, PackType } from '../types/game';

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

function pickUniquePlayerIdentity(
  rng: () => number,
  usedNames?: Set<string>
): { name: string; nationality: CountryCode } {
  const initialCountry = pickWeightedCountryCode(rng);
  const countryStartIdx = ALL_COUNTRY_CODES.indexOf(initialCountry);

  const tryPickForCountry = (countryCode: CountryCode): string | null => {
    const { firstNames, lastNames } = COUNTRY_CATALOG[countryCode];
    const fCount = firstNames.length;
    const lCount = lastNames.length;
    const startF = Math.floor(rng() * fCount);
    const startL = Math.floor(rng() * lCount);

    if (!usedNames) {
      return `${firstNames[startF]} ${lastNames[startL]}`;
    }

    const maxAttempts = Math.min(250, fCount * lCount);
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const fi = (startF + attempt * 7) % fCount;
      const li = (startL + attempt * 13 + Math.floor(attempt / fCount)) % lCount;
      const candidate = `${firstNames[fi]} ${lastNames[li]}`;
      const key = candidate.toLowerCase();
      if (!usedNames.has(key)) {
        usedNames.add(key);
        return candidate;
      }
    }
    return null;
  };

  // Try the chosen country first, then cycle through remaining countries if exhausted
  for (let offset = 0; offset < ALL_COUNTRY_CODES.length; offset++) {
    const code = ALL_COUNTRY_CODES[(countryStartIdx + offset) % ALL_COUNTRY_CODES.length];
    const picked = tryPickForCountry(code);
    if (picked) {
      return { name: picked, nationality: code };
    }
  }

  // Fallback if all country combinations are somehow exhausted
  const fallbackPool = COUNTRY_CATALOG[initialCountry];
  const fallbackName = `${fallbackPool.firstNames[Math.floor(rng() * fallbackPool.firstNames.length)]} ${fallbackPool.lastNames[Math.floor(rng() * fallbackPool.lastNames.length)]} Jr.`;
  usedNames?.add(fallbackName.toLowerCase());
  return { name: fallbackName, nationality: initialCountry };
}

const BOT_CLUBS: {
  name: string;
  short: string;
  p: string;
  s: string;
  crest: ClubCrestConfig;
}[] = [
  {
    name: 'Atlético Norte',
    short: 'ATN',
    p: '#B91C1C',
    s: '#F8FAFC',
    crest: { shape: 'classic', pattern: 'stripes', accentColor: 'gold', stars: 0, crown: 'none', frame: 'none', doubleBorder: true, textBanner: 'horizontal', emblem: 'none' },
  },
  {
    name: 'Real Valdivia',
    short: 'RVA',
    p: '#1D4ED8',
    s: '#FEF08A',
    crest: { shape: 'english', pattern: 'sash', accentColor: 'gold', stars: 0, crown: 'royal', frame: 'none', doubleBorder: true, textBanner: 'ribbon', emblem: 'none' },
  },
  {
    name: 'Sporting Bruma',
    short: 'SPB',
    p: '#15803D',
    s: '#FFFFFF',
    crest: { shape: 'modern', pattern: 'half_v', accentColor: 'silver', stars: 1, crown: 'none', frame: 'none', doubleBorder: true, textBanner: 'capsule', emblem: 'none' },
  },
  {
    name: 'Deportivo Sol',
    short: 'DSO',
    p: '#D97706',
    s: '#1E293B',
    crest: { shape: 'spanish', pattern: 'chief_stripes', accentColor: 'gold', stars: 0, crown: 'none', frame: 'none', doubleBorder: true, textBanner: 'top_chief', emblem: 'sun' },
  },
  {
    name: 'Unión Costera',
    short: 'UCO',
    p: '#0369A1',
    s: '#E0F2FE',
    crest: { shape: 'nordic', pattern: 'nordic_cross', accentColor: 'secondary', stars: 0, crown: 'none', frame: 'none', doubleBorder: true, textBanner: 'top_chief', emblem: 'anchor' },
  },
  {
    name: 'CD Montaña',
    short: 'CDM',
    p: '#4D7C0F',
    s: '#FEF3C7',
    crest: { shape: 'hexagon', pattern: 'chevron', accentColor: 'gold', stars: 0, crown: 'none', frame: 'none', doubleBorder: true, textBanner: 'none', emblem: 'tower' },
  },
  {
    name: 'Rayo Sur',
    short: 'RSU',
    p: '#991B1B',
    s: '#FDE047',
    crest: { shape: 'vertex', pattern: 'sash_inv', accentColor: 'gold', stars: 0, crown: 'none', frame: 'none', doubleBorder: true, textBanner: 'diagonal', emblem: 'bolt' },
  },
  {
    name: 'CF Ribera',
    short: 'CFR',
    p: '#334155',
    s: '#F1F5F9',
    crest: { shape: 'banner', pattern: 'center_bar', accentColor: 'silver', stars: 0, crown: 'mural', frame: 'none', doubleBorder: true, textBanner: 'horizontal', emblem: 'none' },
  },
  {
    name: 'Olímpico Arena',
    short: 'OLA',
    p: '#0F766E',
    s: '#CCFBF1',
    crest: { shape: 'medallion', pattern: 'cross', accentColor: 'gold', stars: 2, crown: 'none', frame: 'laurel', doubleBorder: true, textBanner: 'none', emblem: 'none' },
  },
  {
    name: 'Racing Mirador',
    short: 'RMI',
    p: '#1E3A8A',
    s: '#BFDBFE',
    crest: { shape: 'octagon', pattern: 'checker', accentColor: 'silver', stars: 0, crown: 'none', frame: 'none', doubleBorder: true, textBanner: 'capsule', emblem: 'none' },
  },
  {
    name: 'Juventud Valle',
    short: 'JVA',
    p: '#7C2D12',
    s: '#FFEDD5',
    crest: { shape: 'italian', pattern: 'pinstripes', accentColor: 'bronze', stars: 0, crown: 'none', frame: 'none', doubleBorder: true, textBanner: 'diagonal', emblem: 'lion' },
  },
  {
    name: 'Inter Puerto',
    short: 'IPU',
    p: '#111827',
    s: '#38BDF8',
    crest: { shape: 'french', pattern: 'stripes', accentColor: 'silver', stars: 1, crown: 'none', frame: 'none', doubleBorder: true, textBanner: 'horizontal', emblem: 'none' },
  },
  {
    name: 'Estrella Roja FC',
    short: 'ERF',
    p: '#DC2626',
    s: '#FFFFFF',
    crest: { shape: 'south_american', pattern: 'quarters', accentColor: 'gold', stars: 2, crown: 'none', frame: 'none', doubleBorder: true, textBanner: 'ribbon', emblem: 'none' },
  },
  {
    name: 'Titanes del Llano',
    short: 'TDL',
    p: '#52525B',
    s: '#FACC15',
    crest: { shape: 'gothic', pattern: 'thirds_h', accentColor: 'gold', stars: 0, crown: 'modern', frame: 'none', doubleBorder: true, textBanner: 'horizontal', emblem: 'none' },
  },
  {
    name: 'Celta Bravo',
    short: 'CBR',
    p: '#0284C7',
    s: '#FFFFFF',
    crest: { shape: 'eagle', pattern: 'hoops', accentColor: 'silver', stars: 0, crown: 'none', frame: 'none', doubleBorder: true, textBanner: 'top_chief', emblem: 'eagle' },
  },
  {
    name: 'Huracán Este',
    short: 'HES',
    p: '#EA580C',
    s: '#FFF7ED',
    crest: { shape: 'diamond', pattern: 'double_chevron', accentColor: 'gold', stars: 0, crown: 'none', frame: 'none', doubleBorder: true, textBanner: 'capsule', emblem: 'flame' },
  },
  {
    name: 'Castillo Real',
    short: 'CRE',
    p: '#6D28D9',
    s: '#F5F3FF',
    crest: { shape: 'baroque', pattern: 'half_v', accentColor: 'gold', stars: 1, crown: 'mural', frame: 'none', doubleBorder: true, textBanner: 'ribbon', emblem: 'tower' },
  },
  {
    name: 'Águilas del Norte',
    short: 'AGN',
    p: '#0F172A',
    s: '#FACC15',
    crest: { shape: 'eagle', pattern: 'chevron', accentColor: 'gold', stars: 0, crown: 'none', frame: 'wings', doubleBorder: true, textBanner: 'top_chief', emblem: 'eagle' },
  },
  {
    name: 'Leones FC',
    short: 'LEO',
    p: '#9F1239',
    s: '#FEF3C7',
    crest: { shape: 'english', pattern: 'stripes', accentColor: 'gold', stars: 1, crown: 'royal', frame: 'none', doubleBorder: true, textBanner: 'horizontal', emblem: 'lion' },
  },
  {
    name: 'Atlético Volcán',
    short: 'AVO',
    p: '#7F1D1D',
    s: '#FB923C',
    crest: { shape: 'vertex', pattern: 'rays', accentColor: 'bronze', stars: 0, crown: 'none', frame: 'none', doubleBorder: true, textBanner: 'diagonal', emblem: 'flame' },
  },
  {
    name: 'Sol de Levante',
    short: 'SLV',
    p: '#CA8A04',
    s: '#1E3A8A',
    crest: { shape: 'laurel_medallion', pattern: 'rays', accentColor: 'gold', stars: 0, crown: 'none', frame: 'laurel', doubleBorder: true, textBanner: 'capsule', emblem: 'sun' },
  },
  {
    name: 'Faro Atlántico',
    short: 'FAT',
    p: '#0E7490',
    s: '#F8FAFC',
    crest: { shape: 'nordic', pattern: 'hoops', accentColor: 'silver', stars: 0, crown: 'none', frame: 'none', doubleBorder: true, textBanner: 'top_chief', emblem: 'anchor' },
  },
  {
    name: 'Alianza Sierra',
    short: 'ASI',
    p: '#166534',
    s: '#DCFCE7',
    crest: { shape: 'hexagon', pattern: 'double_chevron', accentColor: 'silver', stars: 0, crown: 'none', frame: 'none', doubleBorder: true, textBanner: 'horizontal', emblem: 'none' },
  },
  {
    name: 'Ciclón Dorado',
    short: 'CDO',
    p: '#1E293B',
    s: '#F59E0B',
    crest: { shape: 'winged', pattern: 'sash', accentColor: 'gold', stars: 2, crown: 'none', frame: 'none', doubleBorder: true, textBanner: 'diagonal', emblem: 'bolt' },
  },
  {
    name: 'UD Alameda',
    short: 'UDA',
    p: '#047857',
    s: '#FEF9C3',
    crest: { shape: 'ribbon_shield', pattern: 'pinstripes', accentColor: 'gold', stars: 0, crown: 'none', frame: 'none', doubleBorder: true, textBanner: 'ribbon', emblem: 'ball' },
  },
  {
    name: 'Real Pinar',
    short: 'RPI',
    p: '#14532D',
    s: '#FFFFFF',
    crest: { shape: 'spanish', pattern: 'center_bar', accentColor: 'gold', stars: 0, crown: 'royal', frame: 'none', doubleBorder: true, textBanner: 'horizontal', emblem: 'none' },
  },
  {
    name: 'Vanguardia CF',
    short: 'VCF',
    p: '#4338CA',
    s: '#E0E7FF',
    crest: { shape: 'modern', pattern: 'chevron', accentColor: 'silver', stars: 0, crown: 'modern', frame: 'none', doubleBorder: true, textBanner: 'capsule', emblem: 'bolt' },
  },
  {
    name: 'Corona del Sur',
    short: 'CSU',
    p: '#881337',
    s: '#FDE68A',
    crest: { shape: 'gothic', pattern: 'quarters', accentColor: 'gold', stars: 1, crown: 'royal', frame: 'none', doubleBorder: true, textBanner: 'top_chief', emblem: 'lion' },
  },
  {
    name: 'Halcones Grises',
    short: 'HGR',
    p: '#475569',
    s: '#E2E8F0',
    crest: { shape: 'italian', pattern: 'saltire', accentColor: 'silver', stars: 0, crown: 'none', frame: 'wings', doubleBorder: true, textBanner: 'horizontal', emblem: 'eagle' },
  },
  {
    name: 'Bahía Azul FC',
    short: 'BAZ',
    p: '#2563EB',
    s: '#BAE6FD',
    crest: { shape: 'medallion', pattern: 'half_h', accentColor: 'silver', stars: 0, crown: 'none', frame: 'none', doubleBorder: true, textBanner: 'ribbon', emblem: 'anchor' },
  },
];

export const BOT_CLUB_CATALOG_SIZE = BOT_CLUBS.length;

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
  const { name: fullName, nationality } = pickUniquePlayerIdentity(rng, usedNames);
  const age = generatePlayerAge(position, targetOvr, rng);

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
    nationality,
    age,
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
    healthStatus: 'healthy',
    injuryRoundsRemaining: 0,
    yellowCardsSeason: 0,
    suspensionRoundsRemaining: 0,
  };
}

/**
 * Generates 16 initial players covering all 12 specific positions
 * (2 POR, 5 DEF, 5 MED, 4 DEL — 11 starters + 5 bench) with OVR strictly between 40 and 65.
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
    'DFC', 'DFC', 'DFC', 'LI', 'LD',
    'MCD', 'MC', 'MCO', 'MI', 'MD',
    'EI', 'ED', 'DC', 'DC',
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

/**
 * Generates an automatic Youth Academy graduate (17-19 years, 42-55 OVR Bronze)
 * to refill clubs that drop below 11 players after season retirements.
 */
export function generateYouthAcademyPlayer(
  clubId: string,
  position: Position,
  idSuffix: string,
  rng: () => number,
  usedNames?: Set<string>
): Player {
  const targetOvr = randInt(rng, YOUTH_ACADEMY_CONFIG.minOvr, YOUTH_ACADEMY_CONFIG.maxOvr);
  const age = randInt(rng, YOUTH_ACADEMY_CONFIG.minAge, YOUTH_ACADEMY_CONFIG.maxAge);
  const base = generatePlayerForTargetOvr(
    `yth_${clubId}_${idSuffix}`,
    clubId,
    position,
    targetOvr,
    rng,
    usedNames
  );
  const clampedOvr = Math.max(
    YOUTH_ACADEMY_CONFIG.minOvr,
    Math.min(YOUTH_ACADEMY_CONFIG.maxOvr, base.ovr)
  );
  return {
    ...base,
    age,
    ovr: clampedOvr,
    tier: calculatePlayerTier(clampedOvr),
    marketValue: calculateMarketValue(clampedOvr),
    seasonSalary: calculateSeasonSalary(clampedOvr),
    stamina: 100,
    isForSale: false,
    cpuOfferAmount: null,
    healthStatus: 'healthy',
    injuryRoundsRemaining: 0,
    yellowCardsSeason: 0,
    suspensionRoundsRemaining: 0,
  };
}

/**
 * Generates a custom young prospect (for Youth Director B-Team Trials or Dilemmas #32/#37)
 * strictly clamped within `[minOvr, maxOvr]` and `[minAge, maxAge]`.
 */
export function generateProspectPlayer(params: {
  id: string;
  ownerClubId: string | null;
  position?: Position;
  minAge: number;
  maxAge: number;
  minOvr: number;
  maxOvr: number;
  rng: () => number;
  usedNames?: Set<string>;
  salaryMultiplier?: number;
}): Player {
  const { id, ownerClubId, minAge, maxAge, minOvr, maxOvr, rng, usedNames, salaryMultiplier = 1 } =
    params;
  const pos = params.position ?? ALL_POSITIONS[Math.floor(rng() * ALL_POSITIONS.length)];
  const safeMinOvr = Math.max(35, Math.min(95, Math.round(minOvr)));
  const safeMaxOvr = Math.max(safeMinOvr, Math.min(99, Math.round(maxOvr)));
  const targetOvr = randInt(rng, safeMinOvr, safeMaxOvr);
  const age = randInt(rng, minAge, maxAge);
  const base = generatePlayerForTargetOvr(id, ownerClubId, pos, targetOvr, rng, usedNames);

  const stats: PlayerStats = { ...base.stats };
  let ovr = calculatePlayerOvr(pos, stats);
  const adjustOrder: (keyof PlayerStats)[] =
    pos === 'POR'
      ? ['gk', 'def', 'pas', 'dri', 'atk']
      : pos === 'DFC' || pos === 'LI' || pos === 'LD'
        ? ['def', 'pas', 'dri', 'atk']
        : pos === 'MCD' || pos === 'MC' || pos === 'MCO' || pos === 'MI' || pos === 'MD'
          ? ['pas', 'dri', 'def', 'atk']
          : ['atk', 'dri', 'pas', 'def'];

  for (let guard = 0; guard < 35 && (ovr < safeMinOvr || ovr > safeMaxOvr); guard++) {
    const dir = ovr < safeMinOvr ? 1 : -1;
    const key = adjustOrder[guard % adjustOrder.length];
    stats[key] = clampStat(stats[key] + dir);
    ovr = calculatePlayerOvr(pos, stats);
  }

  const finalOvr = Math.max(safeMinOvr, Math.min(safeMaxOvr, ovr));
  const marketValue = calculateMarketValue(finalOvr);
  const baseSalary = calculateSeasonSalary(finalOvr);
  const seasonSalary =
    salaryMultiplier < 1
      ? Math.max(20_000, Math.round((baseSalary * salaryMultiplier) / 1_000) * 1_000)
      : baseSalary;

  return {
    ...base,
    age,
    stats,
    ovr: finalOvr,
    tier: calculatePlayerTier(finalOvr),
    marketValue,
    seasonSalary,
    stamina: 100,
    isForSale: false,
    cpuOfferAmount: null,
    healthStatus: 'healthy',
    injuryRoundsRemaining: 0,
    yellowCardsSeason: 0,
    suspensionRoundsRemaining: 0,
  };
}

/**
 * Generates 3 deterministic prospects (17-19y) for Youth Director's B-Team Trial (anti-reroll).
 */
export function generateYouthTrialCandidates(
  clubId: string,
  youthDirectorLevel: number,
  seed: string,
  usedNames?: Set<string>,
  extraMinOvrBonus = 0
): Player[] {
  const rng = createSeededRng(`ytrial_${clubId}_${seed}`);
  const lvl = Math.max(1, Math.min(5, Math.floor(youthDirectorLevel)));
  const [baseMin, baseMax] = STAFF_EFFECT_TABLES.youthTrialOvrRange[lvl];
  const minOvr = Math.min(baseMax, baseMin + Math.max(0, extraMinOvrBonus));
  const localUsed = usedNames ?? new Set<string>();
  const pickedPositions = shuffleWithRng(ALL_POSITIONS, rng).slice(
    0,
    STAFF_EFFECT_TABLES.youthTrialCandidateCount
  );

  return pickedPositions.map((pos, idx) =>
    generateProspectPlayer({
      id: `ytc_${clubId}_${seed}_${idx + 1}`,
      ownerClubId: null,
      position: pos,
      minAge: STAFF_EFFECT_TABLES.youthTrialMinAge,
      maxAge: STAFF_EFFECT_TABLES.youthTrialMaxAge,
      minOvr,
      maxOvr: baseMax,
      rng,
      usedNames: localUsed,
    })
  );
}

/**
 * Generates 1 exclusive player for Chief Scout Lv4 ("Agenda Privada") — solid Silver/Gold talent.
 */
export function generateScoutPrivatePlayer(
  clubId: string,
  seed: string,
  usedNames?: Set<string>
): Player {
  const rng = createSeededRng(`scout_priv_${clubId}_${seed}`);
  const pos = ALL_POSITIONS[Math.floor(rng() * ALL_POSITIONS.length)];
  const r = rng();
  // Weighted toward high Silver & Gold gems (68..86 OVR)
  const targetOvr = r < 0.52 ? randInt(rng, 68, 75) : r < 0.92 ? randInt(rng, 76, 85) : randInt(rng, 86, 90);
  const age = randInt(rng, 19, 28);
  return generateProspectPlayer({
    id: `scp_${clubId}_${seed}`,
    ownerClubId: null,
    position: pos,
    minAge: age,
    maxAge: age,
    minOvr: targetOvr,
    maxOvr: targetOvr,
    rng,
    usedNames,
  });
}

/**
 * Generates a single player reward from a Pack (`basic`, `elite`, `legendary`, or `franchise`),
 * strictly honoring the tier OVR bounds and age range defined in `packBalance.ts`.
 */
export function generatePackRewardPlayer(
  clubId: string,
  packType: PackType,
  seed: string,
  usedNames?: Set<string>
): Player {
  const rng = createSeededRng(`pack_${packType}_${clubId}_${seed}`);
  const rolled = rollPackTarget(packType, rng);
  const def = PACK_DEFINITIONS[packType];
  const dropRule = def.drops.find((d) => d.tier === rolled.tier) ?? def.drops[0];
  const position = ALL_POSITIONS[Math.floor(rng() * ALL_POSITIONS.length)];
  const base = generatePlayerForTargetOvr(
    `pkp_${clubId}_${seed}`,
    clubId,
    position,
    rolled.targetOvr,
    rng,
    usedNames
  );

  // Nudge stats gently if natural weighted OVR landed slightly outside the drop band
  const stats: PlayerStats = { ...base.stats };
  let ovr = calculatePlayerOvr(position, stats);
  const adjustOrder: (keyof PlayerStats)[] =
    position === 'POR'
      ? ['gk', 'def', 'pas', 'dri', 'atk']
      : position === 'DFC' || position === 'LI' || position === 'LD'
        ? ['def', 'pas', 'dri', 'atk']
        : position === 'MCD' || position === 'MC' || position === 'MCO' || position === 'MI' || position === 'MD'
          ? ['pas', 'dri', 'def', 'atk']
          : ['atk', 'dri', 'pas', 'def'];

  for (let guard = 0; guard < 40 && (ovr < dropRule.minOvr || ovr > dropRule.maxOvr); guard++) {
    const dir = ovr < dropRule.minOvr ? 1 : -1;
    const key = adjustOrder[guard % adjustOrder.length];
    stats[key] = clampStat(stats[key] + dir);
    ovr = calculatePlayerOvr(position, stats);
  }

  const age = randInt(rng, rolled.minAge, rolled.maxAge);
  const marketValue = calculateMarketValue(ovr);
  const seasonSalary = calculateSeasonSalary(ovr);

  return {
    id: `pkp_${clubId}_${seed}`,
    ownerClubId: clubId,
    name: base.name,
    nationality: base.nationality,
    age,
    position,
    avatarSeed: base.avatarSeed,
    stats,
    ovr,
    tier: calculatePlayerTier(ovr),
    marketValue,
    seasonSalary,
    stamina: 100,
    isForSale: false,
    cpuOfferAmount: null,
    healthStatus: 'healthy',
    injuryRoundsRemaining: 0,
    yellowCardsSeason: 0,
    suspensionRoundsRemaining: 0,
    ...(rolled.isFranchise ? { isFranchisePlayer: true } : {}),
  };
}

/**
 * Extensible pack reward generator returning `PackRewardItem[]` (currently 1 player per pack).
 */
export function generatePackRewards(
  clubId: string,
  packType: PackType,
  seed: string,
  usedNames?: Set<string>
): PackRewardItem[] {
  const player = generatePackRewardPlayer(clubId, packType, seed, usedNames);
  return [{ kind: 'player', player }];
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
  formation: FormationId,
  activeEffects?: readonly ActiveConsumableEffect[]
): { starterIds: string[]; benchIds: string[] } {
  const slots = FORMATIONS[formation].slots;
  if (players.length === 0) {
    return { starterIds: [], benchIds: [] };
  }

  // Only consider available (not injured, not suspended) players for the starting XI
  const availablePlayers = players
    .filter((p) => isPlayerAvailableForMatch(p))
    .sort((a, b) => b.ovr - a.ovr || b.stamina - a.stamina || a.id.localeCompare(b.id));

  const allSorted = [...players].sort(
    (a, b) => b.ovr - a.ovr || b.stamina - a.stamina || a.id.localeCompare(b.id)
  );

  if (availablePlayers.length === 0) {
    return { starterIds: [], benchIds: allSorted.map((p) => p.id) };
  }

  const MAX_SCORE = 100_000_000;
  const scoreSlotPlayer = (slotPos: Position, player: Player): number => {
    const roleFit = hasActiveRoleFit(player.id, activeEffects);
    const compat = getPositionCompatibility(player.position, slotPos, roleFit);
    const effOvr = getEffectiveOvr(player, slotPos, activeEffects);
    const healthyBonus = isPlayerKnocked(player) ? 0 : 200;
    // Strict lexicographical priority:
    // 1) Total effective OVR (including active boosts, role fit, and -12% knock penalty)
    // 2) Lower out-of-position penalty
    // 3) Healthy preference over knocked + stamina tie-breaker
    return (
      effOvr * 1_000_000 +
      (100 - compat.penaltyPct) * 100 +
      healthyBonus +
      Math.min(100, Math.max(0, Math.round(player.stamina)))
    );
  };

  let starterIds: string[];

  if (availablePlayers.length >= slots.length) {
    const cost = slots.map((slot) =>
      availablePlayers.map((player) => MAX_SCORE - scoreSlotPlayer(slot.position, player))
    );
    const assignedPlayerIdx = solveMinAssignment(cost, slots.length, availablePlayers.length);
    starterIds = assignedPlayerIdx.map((pIdx) => availablePlayers[pIdx].id);
  } else {
    // Fewer than 11 available players: assign each available player to their optimal slot
    const cost = availablePlayers.map((player) =>
      slots.map((slot) => MAX_SCORE - scoreSlotPlayer(slot.position, player))
    );
    const assignedSlotIdx = solveMinAssignment(cost, availablePlayers.length, slots.length);
    const bySlot = new Array<string | null>(slots.length).fill(null);
    assignedSlotIdx.forEach((slotIdx, pIdx) => {
      if (slotIdx >= 0) bySlot[slotIdx] = availablePlayers[pIdx].id;
    });
    starterIds = bySlot.filter((id): id is string => id !== null);
  }

  const starterSet = new Set(starterIds);
  const benchIds = allSorted.filter((p) => !starterSet.has(p.id)).map((p) => p.id);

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
  initialBudget = DEFAULT_INITIAL_BUDGET,
  existingShortNames: string[] = []
): { clubs: Club[]; players: Player[] } {
  const rng = createSeededRng(`bots_${seed}`);
  const localUsed = usedNames ?? new Set<string>();
  const usedNamesSet = new Set(existingClubNames.map((n) => n.trim().toLowerCase()));
  const usedShortsSet = new Set(existingShortNames.map((s) => s.trim().toUpperCase()));
  const clubs: Club[] = [];
  const players: Player[] = [];

  // Fisher-Yates shuffle of the 30-club bot pool so every league gets a fresh, varied set of rivals
  const shuffledPool = [...BOT_CLUBS];
  for (let i = shuffledPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffledPool[i], shuffledPool[j]] = [shuffledPool[j], shuffledPool[i]];
  }

  let cursor = 0;
  for (let i = 0; i < neededCount; i++) {
    while (
      cursor < shuffledPool.length &&
      (usedNamesSet.has(shuffledPool[cursor].name.toLowerCase()) ||
        usedShortsSet.has(shuffledPool[cursor].short.toUpperCase()))
    ) {
      cursor++;
    }
    const preset = shuffledPool[cursor % shuffledPool.length];
    const isOverflow = cursor >= shuffledPool.length;
    const suffix = isOverflow ? ` ${i + 1}` : '';
    const clubName = `${preset.name}${suffix}`;
    let shortName = preset.short;
    if (usedShortsSet.has(shortName.toUpperCase())) {
      shortName = `${preset.short.slice(0, 2)}${(i + 1) % 10}`.toUpperCase();
    }
    usedNamesSet.add(clubName.toLowerCase());
    usedShortsSet.add(shortName.toUpperCase());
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
      shortName,
      primaryColor: preset.p,
      secondaryColor: preset.s,
      crest: { ...preset.crest },
      crestShape: preset.crest.shape,
      crestPattern: preset.crest.pattern,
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

/**
 * Generates a complete double round-robin (ida y vuelta) league calendar using standard Berger tables:
 * - Deterministic per-season Fisher-Yates draw + global polarity flip (`leagueSeed + season`)
 *   with collision guard against the previous season (`season - 1`).
 * - Exact Berger pairings with a 3-round cyclic offset on Leg 1 (for N >= 6) so no club has a break
 *   on (J1, J2) or (Jm-1, Jm); combined with a strictly mirrored Leg 2 (`J(m+r) = flip(Jr)`), this
 *   guarantees every club plays `floor((N-1)/2)` or `ceil((N-1)/2)` home matches per leg and NEVER
 *   exceeds 2 consecutive home or 2 consecutive away matches across the entire season (including
 *   the half-season boundary).
 * - Display order of matches *within* each round is deterministically shuffled so the pivot club
 *   does not always sit in row 1, without ever altering home/away roles or round order.
 */
function buildBergerLeg1(
  teams: string[],
  flipGlobal: boolean
): { home: string; away: string }[][] {
  const n = teams.length;
  const m = n - 1;
  const half = n / 2;
  const pivot = teams[n - 1];

  const rawRounds: { home: string; away: string }[][] = [];
  for (let r = 0; r < m; r++) {
    const k = (r * half) % m;
    const roundPairs: { home: string; away: string }[] = [];

    // Match 0: rotating team vs pivot (strict alternation)
    const pHome = r % 2 === 0 ? teams[k] : pivot;
    const pAway = r % 2 === 0 ? pivot : teams[k];
    if (pHome !== 'BYE' && pAway !== 'BYE') {
      roundPairs.push(flipGlobal ? { home: pAway, away: pHome } : { home: pHome, away: pAway });
    }

    // Remaining matches: j = 1 .. half - 1
    for (let j = 1; j < half; j++) {
      const h = teams[(k + j) % m];
      const a = teams[(k - j + m) % m];
      if (h !== 'BYE' && a !== 'BYE') {
        roundPairs.push(flipGlobal ? { home: a, away: h } : { home: h, away: a });
      }
    }

    rawRounds.push(roundPairs);
  }

  // Cyclic shift by 3 rounds (for m >= 5, i.e., N >= 6) eliminates breaks at (0, 1) and (m-2, m-1)
  // so mirroring Leg 1 -> Leg 2 preserves max consecutive H/A streak <= 2 across the seam.
  const roundShift = m >= 5 ? 3 : 0;
  return Array.from({ length: m }, (_, r) => rawRounds[(r + roundShift) % m]);
}

function drawBergerOrder(
  baseIds: string[],
  leagueSeed: string,
  season: number,
  salt = 0
): { teams: string[]; flipGlobal: boolean; rng: () => number } {
  const seed = `${leagueSeed}:season:${season}:schedule${salt > 0 ? `:r${salt}` : ''}`;
  const rng = createSeededRng(seed);
  const teams = [...baseIds];
  // Deterministic Fisher-Yates shuffle
  for (let i = teams.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = teams[i];
    teams[i] = teams[j];
    teams[j] = tmp;
  }
  const flipGlobal = rng() < 0.5;
  return { teams, flipGlobal, rng };
}

function getRound1Signature(leg1: { home: string; away: string }[][]): string {
  const r1 = leg1[0] ?? [];
  return r1
    .map((p) => `${p.home}>${p.away}`)
    .sort()
    .join('|');
}

export function generateRoundRobinSchedule(
  clubIds: string[],
  season: number,
  matchesPerDay: 1 | 2,
  firstMatchTimeMs: number,
  matchHours?: string[],
  leagueSeed?: string
): MatchRecord[] {
  const baseIds = [...clubIds].sort();
  if (baseIds.length % 2 !== 0) {
    baseIds.push('BYE');
  }
  const n = baseIds.length;
  const singleLegRounds = n - 1;
  const resolvedSeed = leagueSeed ?? 'golclub_default';

  let draw = drawBergerOrder(baseIds, resolvedSeed, season, 0);
  let leg1Rounds = buildBergerLeg1(draw.teams, draw.flipGlobal);

  // Anti-collision guard: guarantee season N never repeats season N-1's draw or Round 1 pairings
  if (season > 1 && n >= 4) {
    const prevDraw = drawBergerOrder(baseIds, resolvedSeed, season - 1, 0);
    const prevLeg1 = buildBergerLeg1(prevDraw.teams, prevDraw.flipGlobal);
    const prevOrderKey = `${prevDraw.teams.join(',')}|${prevDraw.flipGlobal ? '1' : '0'}`;
    const prevR1Sig = getRound1Signature(prevLeg1);

    for (let salt = 1; salt <= 8; salt++) {
      const curOrderKey = `${draw.teams.join(',')}|${draw.flipGlobal ? '1' : '0'}`;
      const curR1Sig = getRound1Signature(leg1Rounds);
      if (curOrderKey !== prevOrderKey && curR1Sig !== prevR1Sig) break;
      draw = drawBergerOrder(baseIds, resolvedSeed, season, salt);
      leg1Rounds = buildBergerLeg1(draw.teams, draw.flipGlobal);
    }
  }

  // Shuffle only display listing order *within* each round so pivot isn't always row 1
  const firstLeg: { round: number; home: string; away: string }[] = [];
  for (let r = 0; r < singleLegRounds; r++) {
    const roundPairs = [...leg1Rounds[r]];
    for (let i = roundPairs.length - 1; i > 0; i--) {
      const j = Math.floor(draw.rng() * (i + 1));
      const tmp = roundPairs[i];
      roundPairs[i] = roundPairs[j];
      roundPairs[j] = tmp;
    }
    for (const pair of roundPairs) {
      firstLeg.push({ round: r + 1, home: pair.home, away: pair.away });
    }
  }

  // Strictly mirrored second leg: J(m+1) inverts J1, ..., J(2m) inverts Jm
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

  const demoTotalRounds = 18;
  const demoSponsorDef = DYNAMIC_SPONSOR_CATALOG[1]; // Estrella Sureña (Lv1+, short 6 rounds)
  const demoUserDynamicSponsor = {
    id: demoSponsorDef.id,
    name: demoSponsorDef.name,
    sector: demoSponsorDef.sector,
    minStadiumLevel: demoSponsorDef.minStadiumLevel,
    durationTier: demoSponsorDef.durationTier,
    seasonPayout: demoSponsorDef.seasonPayout,
    perRoundPayout: Math.round(demoSponsorDef.seasonPayout / demoTotalRounds),
    bonusPayout: demoSponsorDef.bonusPayout,
    signedSeason: season,
    signedRound: 1,
    durationRounds: 6,
    roundsRemaining: 6,
    missionKind: demoSponsorDef.missionKind,
    missionDescription: demoSponsorDef.missionDescription,
    missionTarget: demoSponsorDef.missionTargetShort,
    missionProgress: 0,
    missionRoundsTracked: 0,
  };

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
    crest: {
      shape: 'classic',
      pattern: 'sash',
      accentColor: 'gold',
      stars: 1,
      crown: 'none',
      frame: 'none',
      doubleBorder: true,
      textBanner: 'ribbon',
      emblem: 'ball',
    },
    crestShape: 'classic',
    crestPattern: 'sash',
    budget: DEFAULT_INITIAL_BUDGET,
    stadiumLevel: 2,
    ticketPrice: 'normal',
    fanHappiness: 74,
    sponsors: [{ ...SPONSOR_CATALOG[1], signedSeason: season }],
    dynamicSponsors: [demoUserDynamicSponsor],
    tactics: {
      formation: '4-3-3',
      mentality: 'balanced',
      starterIds: userLineup.starterIds,
      benchIds: userLineup.benchIds,
    },
    standing: { played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, points: 0 },
  };

  // 3 friendly human rivals so Daily Training Leaderboard & Direct Offers shine immediately
  const friendPresets: {
    id: string;
    name: string;
    club: string;
    short: string;
    p: string;
    s: string;
    crest: ClubCrestConfig;
    form: FormationId;
  }[] = [
    {
      id: 'club_carlos',
      name: 'Carlos',
      club: 'Rayo Oficina CF',
      short: 'ROF',
      p: '#B91C1C',
      s: '#FFFFFF',
      crest: {
        shape: 'spanish',
        pattern: 'stripes',
        accentColor: 'gold',
        stars: 0,
        crown: 'royal',
        frame: 'none',
        doubleBorder: true,
        textBanner: 'horizontal',
        emblem: 'bolt',
      },
      form: '4-4-2',
    },
    {
      id: 'club_ana',
      name: 'Ana',
      club: 'Estrella Verde FC',
      short: 'EVF',
      p: '#0F766E',
      s: '#FEF08A',
      crest: {
        shape: 'medallion',
        pattern: 'sash_inv',
        accentColor: 'gold',
        stars: 2,
        crown: 'none',
        frame: 'laurel',
        doubleBorder: true,
        textBanner: 'none',
        emblem: 'none',
      },
      form: '4-2-3-1',
    },
    {
      id: 'club_luis',
      name: 'Luis',
      club: 'Real Café Unido',
      short: 'RCU',
      p: '#1D4ED8',
      s: '#F8FAFC',
      crest: {
        shape: 'english',
        pattern: 'half_v',
        accentColor: 'silver',
        stars: 0,
        crown: 'mural',
        frame: 'none',
        doubleBorder: true,
        textBanner: 'capsule',
        emblem: 'none',
      },
      form: '3-5-2',
    },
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
      crest: { ...fp.crest },
      crestShape: fp.crest.shape,
      crestPattern: fp.crest.pattern,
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
    firstMatchMs,
    undefined,
    demoSeed
  );
  const totalRounds = (clubs.length - 1) * 2;

  // Seed realistic friend scores in Round 1 training so ranking competition is immediately clear
  const round1TrainingKey = getTrainingRoundKey(season, 1);
  const minigameScores = [
    { clubId: 'club_carlos', date: round1TrainingKey, type: 'regate' as const, bestScore: 260, attemptsUsed: 2 },
    { clubId: 'club_ana', date: round1TrainingKey, type: 'regate' as const, bestScore: 310, attemptsUsed: 3 },
    { clubId: 'club_carlos', date: round1TrainingKey, type: 'ataque' as const, bestScore: 420, attemptsUsed: 2 },
    { clubId: 'club_ana', date: round1TrainingKey, type: 'porteria' as const, bestScore: 380, attemptsUsed: 3 },
    { clubId: 'club_luis', date: round1TrainingKey, type: 'pases' as const, bestScore: 290, attemptsUsed: 1 },
    { clubId: 'club_ana', date: round1TrainingKey, type: 'defensa' as const, bestScore: 340, attemptsUsed: 2 },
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

  const baseDemo: LeagueState = {
    id: 'demo_liga_oficina',
    name: 'Liga de la Oficina T1',
    inviteCode: 'GOL-OFI26',
    adminId: userId,
    status: 'active',
    matchVisualMode: '25d',
    maxTeams: 10,
    matchesPerDay: 2,
    matchHours: ['13:00', '20:00'],
    marketSize: 16,
    initialBudget: DEFAULT_INITIAL_BUDGET,
    ...DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS,
    ...DEFAULT_NEW_LEAGUE_ECONOMY_MODULES,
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

  return {
    ...baseDemo,
    featuredMatchId: selectFeaturedMatchId(baseDemo, 1),
  };
}
