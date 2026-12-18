import type {
  ConsumableCategory,
  ConsumableDefId,
  ConsumableItem,
  ConsumableRarity,
  ConsumableResultContext,
  Position,
  StatKey,
} from '../types/game';
import { ENERGY_BALANCE } from './careerBalance';

/**
 * ============================================================================
 * FOOTBITO — CENTRALIZED POST-MATCH CONSUMABLES CATALOG, ODDS & VISUAL BALANCE
 * ============================================================================
 * - 1-of-3 Pick format (each pack rolls 3 distinct defIds; user keeps 1, discards 2)
 * - Strictly NO money/economic consumables
 * - All energy consumables scale dynamically from ENERGY_BALANCE.FULL_MATCH_ENERGY_DRAIN
 */

export const CONSUMABLE_PACK_CHOICES = 3;
export const CONSUMABLE_LOCKER_LIMIT = 10;
export const MAX_TEMP_CONSUMABLES_PER_MATCH = 3;
export const MAX_PERFORMANCE_BOOST_PER_PLAYER = 1;

export type ConsumableTargetScope = 'player' | 'team';

export interface ConsumableDefinition {
  defId: ConsumableDefId;
  name: string;
  rarity: ConsumableRarity;
  category: ConsumableCategory;
  targetScope: ConsumableTargetScope;
  /** Weight within its rarity tier (weights within each rarity sum to 100). */
  tierWeight: number;
  /** Sprite path inside public/consumables/ */
  iconSrc: string;
  /** True for temporary match effects that occupy 1 of the 3 match slots. */
  isTemporary: boolean;
  /** True for performance/progression boosts capped at 1 per player (stat_boost, ovr_boost, double_progression). */
  countsForPlayerPerfLimit?: boolean;
  /** Requires rolling a targetStat (Chispa de Stat, Sesión Magistral). */
  requiresTargetStat?: boolean;
  /** Duration in matches for temporary effects. */
  durationMatches?: number;
  /** Energy multiplier relative to ENERGY_BALANCE.FULL_MATCH_ENERGY_DRAIN (0.5, 1, 2, 4). */
  energyDrainMultiplier?: number;
  /** True for Puesta a Punto Total (restores entire squad to 100%). */
  restoresFullEnergy?: boolean;
  /** Numeric magnitude for stat boost (+3), OVR boost (+2/+1), injury rounds (-1/-3), cards (-2), suspension (-1/-2). */
  amount?: number;
  description: string;
}

export const CONSUMABLE_CATEGORY_META: Readonly<
  Record<ConsumableCategory, { label: string; shortLabel: string }>
> = {
  performance: { label: 'Rendimiento', shortLabel: 'RENDIMIENTO' },
  energy_single: { label: 'Energía 1J', shortLabel: 'ENERGÍA 1J' },
  energy_squad: { label: 'Energía Plantilla', shortLabel: 'ENERGÍA EQUIPO' },
  medical: { label: 'Enfermería', shortLabel: 'ENFERMERÍA' },
  discipline: { label: 'Disciplina', shortLabel: 'DISCIPLINA' },
  position: { label: 'Posición', shortLabel: 'POSICIÓN' },
  special: { label: 'Especial', shortLabel: 'ESPECIAL' },
};

export const CONSUMABLE_RARITY_META: Readonly<
  Record<
    ConsumableRarity,
    {
      label: string;
      accent: string;
      glow: string;
      core: string;
      particles: readonly string[];
      ribbonTextColor: string;
      ribbonBevelShadow: string;
      frameSrc: string;
      badgeBg: string;
      badgeText: string;
    }
  >
> = {
  bronze: {
    label: 'Bronce',
    accent: '#D88A56',
    glow: '#D88A56',
    core: '#FDE6CE',
    particles: ['#E69F5C', '#F7E8D9', '#D88A56'],
    ribbonTextColor: '#2A1804',
    ribbonBevelShadow: '0 1px 0 rgba(254, 215, 170, 0.45)',
    frameSrc: '/consumables/consumable-frame-bronze.webp',
    badgeBg: 'rgba(180, 106, 60, 0.22)',
    badgeText: '#F2B082',
  },
  silver: {
    label: 'Plata',
    accent: '#CBD5E1',
    glow: '#CBD5E1',
    core: '#FFFFFF',
    particles: ['#E2E8F0', '#94A3B8', '#FFFFFF'],
    ribbonTextColor: '#0F172A',
    ribbonBevelShadow: '0 1px 0 rgba(255, 255, 255, 0.5)',
    frameSrc: '/consumables/consumable-frame-silver.webp',
    badgeBg: 'rgba(148, 163, 184, 0.22)',
    badgeText: '#E2E8F0',
  },
  gold: {
    label: 'Oro',
    accent: '#FACC15',
    glow: '#FACC15',
    core: '#FEF9C3',
    particles: ['#FDE047', '#F59E0B', '#FFFFFF'],
    ribbonTextColor: '#2A1804',
    ribbonBevelShadow: '0 1px 0 rgba(254, 249, 195, 0.5)',
    frameSrc: '/consumables/consumable-frame-gold.webp',
    badgeBg: 'rgba(234, 179, 8, 0.22)',
    badgeText: '#FDE047',
  },
  diamond: {
    label: 'Diamante',
    accent: '#38BDF8',
    glow: '#38BDF8',
    core: '#E0F7FF',
    particles: ['#7DD3FC', '#38BDF8', '#FFFFFF'],
    ribbonTextColor: '#0F172A',
    ribbonBevelShadow: '0 1px 0 rgba(224, 247, 255, 0.55)',
    frameSrc: '/consumables/consumable-frame-diamond.webp',
    badgeBg: 'rgba(56, 189, 248, 0.22)',
    badgeText: '#7DD3FC',
  },
};

export const CONSUMABLE_STAT_SHORT_LABELS: Readonly<Record<StatKey, string>> = {
  atk: 'ATQ',
  def: 'DEF',
  pas: 'PAS',
  dri: 'REG',
  gk: 'POR',
};

/**
 * Stat roll weights when generating Chispa de Stat or Sesión Magistral (sum = 100).
 */
export const CONSUMABLE_STAT_WEIGHTS: readonly { stat: StatKey; weight: number }[] = [
  { stat: 'atk', weight: 23 },
  { stat: 'def', weight: 23 },
  { stat: 'pas', weight: 22 },
  { stat: 'dri', weight: 22 },
  { stat: 'gk', weight: 10 },
] as const;

/**
 * Dynamically computes energy recovery percentage from ENERGY_BALANCE.FULL_MATCH_ENERGY_DRAIN.
 * With FULL_MATCH_ENERGY_DRAIN = 3.5:
 * - 0.5x -> +2%
 * - 1.0x -> +4%
 * - 2.0x -> +7%
 * - 4.0x -> +14%
 */
export function getConsumableEnergyGainPct(drainMultiplier: number): number {
  return Math.ceil(ENERGY_BALANCE.FULL_MATCH_ENERGY_DRAIN * drainMultiplier);
}

/**
 * Closed bidirectional map for Permanent Position Conversion (Diamond).
 * Strictly limited to: MCD <-> MC, MC <-> MCO, MD <-> ED, MI <-> EI.
 * POR, DFC, LI, LD, and DC are never eligible.
 */
export const PERMANENT_POSITION_CONVERSION_MAP: Readonly<
  Partial<Record<Position, readonly Position[]>>
> = {
  MCD: ['MC'],
  MC: ['MCD', 'MCO'],
  MCO: ['MC'],
  MD: ['ED'],
  ED: ['MD'],
  MI: ['EI'],
  EI: ['MI'],
};

export function getPermanentConversionTargets(position: Position): readonly Position[] {
  return PERMANENT_POSITION_CONVERSION_MAP[position] ?? [];
}

/**
 * Definitive catalog of the 23 consumables (7 categories x 4 rarities).
 */
export const CONSUMABLE_CATALOG: readonly ConsumableDefinition[] = [
  // ======================== BRONZE (weights = 100) ========================
  {
    defId: 'perf_stat_bronze',
    name: 'Chispa de Stat',
    rarity: 'bronze',
    category: 'performance',
    targetScope: 'player',
    tierWeight: 32,
    iconSrc: '/consumables/icon-perf-bronze.webp',
    isTemporary: true,
    countsForPlayerPerfLimit: true,
    requiresTargetStat: true,
    durationMatches: 1,
    amount: 3,
    description: 'Potencia +3 una estadística concreta de un futbolista durante el próximo partido.',
  },
  {
    defId: 'ene1_bronze',
    name: 'Recarga Rápida',
    rarity: 'bronze',
    category: 'energy_single',
    targetScope: 'player',
    tierWeight: 28,
    iconSrc: '/consumables/icon-ene1-bronze.webp',
    isTemporary: false,
    energyDrainMultiplier: 1,
    description: 'Recupera al instante el desgaste equivalente a 1 partido para un jugador.',
  },
  {
    defId: 'pos_role_1p_bronze',
    name: 'Ajuste de Rol',
    rarity: 'bronze',
    category: 'position',
    targetScope: 'player',
    tierWeight: 16,
    iconSrc: '/consumables/icon-pos-bronze.webp',
    isTemporary: true,
    durationMatches: 1,
    description: 'Anula la penalización del -5% (misma línea) para un jugador durante 1 partido.',
  },
  {
    defId: 'med_knock_bronze',
    name: 'Vendaje Rápido',
    rarity: 'bronze',
    category: 'medical',
    targetScope: 'player',
    tierWeight: 12,
    iconSrc: '/consumables/icon-med-bronze.webp',
    isTemporary: false,
    description: 'Elimina al instante el estado Tocado (-12% OVR y riesgo de recaída) de un futbolista.',
  },
  {
    defId: 'disc_yellows_bronze',
    name: 'Recurso Menor',
    rarity: 'bronze',
    category: 'discipline',
    targetScope: 'player',
    tierWeight: 12,
    iconSrc: '/consumables/icon-disc-bronze.webp',
    isTemporary: false,
    amount: 2,
    description: 'Reduce en 2 las tarjetas amarillas acumuladas de un jugador (mínimo 0).',
  },

  // ======================== SILVER (weights = 100) ========================
  {
    defId: 'perf_ovr_silver',
    name: 'Estado de Gracia',
    rarity: 'silver',
    category: 'performance',
    targetScope: 'player',
    tierWeight: 22,
    iconSrc: '/consumables/icon-perf-silver.webp',
    isTemporary: true,
    countsForPlayerPerfLimit: true,
    durationMatches: 1,
    amount: 2,
    description: 'Suma +2 OVR (+2 en todas las estadísticas) a un jugador durante el próximo partido.',
  },
  {
    defId: 'ene1_silver',
    name: 'Sesión de Descanso',
    rarity: 'silver',
    category: 'energy_single',
    targetScope: 'player',
    tierWeight: 18,
    iconSrc: '/consumables/icon-ene1-silver.webp',
    isTemporary: false,
    energyDrainMultiplier: 2,
    description: 'Recupera al instante el desgaste equivalente a 2 partidos para un jugador.',
  },
  {
    defId: 'enesq_silver',
    name: 'Estiramiento Grupal',
    rarity: 'silver',
    category: 'energy_squad',
    targetScope: 'team',
    tierWeight: 14,
    iconSrc: '/consumables/icon-enesq-silver.webp',
    isTemporary: false,
    energyDrainMultiplier: 0.5,
    description: 'Recupera energía a toda la plantilla al instante (0,5× desgaste de partido).',
  },
  {
    defId: 'pos_role_3p_silver',
    name: 'Ajuste de Rol',
    rarity: 'silver',
    category: 'position',
    targetScope: 'player',
    tierWeight: 12,
    iconSrc: '/consumables/icon-pos-silver.webp',
    isTemporary: true,
    durationMatches: 3,
    description: 'Anula la penalización del -5% (misma línea) para un jugador durante 3 partidos.',
  },
  {
    defId: 'spec_tactic_silver',
    name: 'Plan Maestro',
    rarity: 'silver',
    category: 'special',
    targetScope: 'team',
    tierWeight: 12,
    iconSrc: '/consumables/icon-spec-silver.webp',
    isTemporary: true,
    durationMatches: 1,
    description:
      'Anula la penalización de tu mentalidad Ofensiva (+9% ATQ / 0% DEF) o Defensiva (+9% DEF / 0% ATQ) en el próximo partido.',
  },
  {
    defId: 'med_physio_silver',
    name: 'Fisioterapia',
    rarity: 'silver',
    category: 'medical',
    targetScope: 'player',
    tierWeight: 11,
    iconSrc: '/consumables/icon-med-silver.webp',
    isTemporary: false,
    amount: 1,
    description: 'Reduce en 1 jornada la lesión activa de un jugador (queda sano al llegar a 0).',
  },
  {
    defId: 'disc_appeal_silver',
    name: 'Apelación',
    rarity: 'silver',
    category: 'discipline',
    targetScope: 'player',
    tierWeight: 11,
    iconSrc: '/consumables/icon-disc-silver.webp',
    isTemporary: false,
    amount: 1,
    description: 'Reduce en 1 jornada la sanción activa de un futbolista.',
  },

  // ======================== GOLD (weights = 100) ========================
  {
    defId: 'perf_perm_stat_gold',
    name: 'Sesión Magistral',
    rarity: 'gold',
    category: 'performance',
    targetScope: 'player',
    tierWeight: 24,
    iconSrc: '/consumables/icon-perf-gold.webp',
    isTemporary: false,
    requiresTargetStat: true,
    amount: 1,
    description: 'Mejora permanentemente en +1 una estadística concreta (con desbordamiento >99).',
  },
  {
    defId: 'ene1_gold',
    name: 'Recuperación Pro',
    rarity: 'gold',
    category: 'energy_single',
    targetScope: 'player',
    tierWeight: 18,
    iconSrc: '/consumables/icon-ene1-gold.webp',
    isTemporary: false,
    energyDrainMultiplier: 4,
    description: 'Recupera al instante el desgaste equivalente a 4 partidos para un jugador.',
  },
  {
    defId: 'spec_double_prog_gold',
    name: 'Doble Progresión',
    rarity: 'gold',
    category: 'special',
    targetScope: 'player',
    tierWeight: 17,
    iconSrc: '/consumables/icon-spec-gold.webp',
    isTemporary: true,
    countsForPlayerPerfLimit: true,
    durationMatches: 1,
    description:
      'Si el jugador logra subir stat esta jornada (partido o entreno), ignora la penalización 30+ y suma +1 adicional garantizado.',
  },
  {
    defId: 'enesq_gold',
    name: 'Jornada Regenerativa',
    rarity: 'gold',
    category: 'energy_squad',
    targetScope: 'team',
    tierWeight: 15,
    iconSrc: '/consumables/icon-enesq-gold.webp',
    isTemporary: false,
    energyDrainMultiplier: 1,
    description: 'Recupera energía a toda la plantilla al instante (1× desgaste de partido).',
  },
  {
    defId: 'med_specialist_gold',
    name: 'Médico Especialista',
    rarity: 'gold',
    category: 'medical',
    targetScope: 'player',
    tierWeight: 13,
    iconSrc: '/consumables/icon-med-gold.webp',
    isTemporary: false,
    amount: 3,
    description: 'Reduce en 3 jornadas la lesión activa de un jugador (queda sano al llegar a 0).',
  },
  {
    defId: 'disc_partial_pardon_gold',
    name: 'Indulto Parcial',
    rarity: 'gold',
    category: 'discipline',
    targetScope: 'player',
    tierWeight: 13,
    iconSrc: '/consumables/icon-disc-gold.webp',
    isTemporary: false,
    amount: 2,
    description: 'Reduce en 2 jornadas la sanción disciplinaria activa de un futbolista.',
  },

  // ======================== DIAMOND (weights = 100) ========================
  {
    defId: 'perf_perm_ovr_diamond',
    name: 'Salto de Calidad',
    rarity: 'diamond',
    category: 'performance',
    targetScope: 'player',
    tierWeight: 35,
    iconSrc: '/consumables/icon-perf-diamond.webp',
    isTemporary: false,
    amount: 1,
    description:
      'Sube permanentemente +1 OVR real a un jugador (<99 OVR), repartiendo lo justo en sus stats clave.',
  },
  {
    defId: 'enesq_full_diamond',
    name: 'Puesta a Punto Total',
    rarity: 'diamond',
    category: 'energy_squad',
    targetScope: 'team',
    tierWeight: 22,
    iconSrc: '/consumables/icon-enesq-diamond.webp',
    isTemporary: false,
    restoresFullEnergy: true,
    description: 'Restaura al instante el 100% de energía a todos los jugadores de la plantilla.',
  },
  {
    defId: 'med_miracle_diamond',
    name: 'Alta Milagrosa',
    rarity: 'diamond',
    category: 'medical',
    targetScope: 'player',
    tierWeight: 20,
    iconSrc: '/consumables/icon-med-diamond.webp',
    isTemporary: false,
    description: 'Cura al instante cualquier lesión activa, incluida una lesión de fin de temporada.',
  },
  {
    defId: 'disc_full_pardon_diamond',
    name: 'Indulto Total',
    rarity: 'diamond',
    category: 'discipline',
    targetScope: 'player',
    tierWeight: 13,
    iconSrc: '/consumables/icon-disc-diamond.webp',
    isTemporary: false,
    description: 'Elimina toda sanción activa y deja en 0 las tarjetas amarillas del futbolista.',
  },
  {
    defId: 'pos_perm_diamond',
    name: 'Reconversión Perm.',
    rarity: 'diamond',
    category: 'position',
    targetScope: 'player',
    tierWeight: 10,
    iconSrc: '/consumables/icon-pos-diamond.webp',
    isTemporary: false,
    description:
      'Cambia de forma permanente la posición natural de un futbolista compatible (MCD↔MC↔MCO, MD↔ED, MI↔EI).',
  },
] as const;

export const CONSUMABLE_DEF_MAP: Readonly<Record<ConsumableDefId, ConsumableDefinition>> =
  CONSUMABLE_CATALOG.reduce(
    (acc, def) => {
      acc[def.defId] = def;
      return acc;
    },
    {} as Record<ConsumableDefId, ConsumableDefinition>
  );

export const CONSUMABLES_BY_RARITY: Readonly<
  Record<ConsumableRarity, readonly ConsumableDefinition[]>
> = {
  bronze: CONSUMABLE_CATALOG.filter((d) => d.rarity === 'bronze'),
  silver: CONSUMABLE_CATALOG.filter((d) => d.rarity === 'silver'),
  gold: CONSUMABLE_CATALOG.filter((d) => d.rarity === 'gold'),
  diamond: CONSUMABLE_CATALOG.filter((d) => d.rarity === 'diamond'),
};

/**
 * Rarity drop probabilities per post-match result context (all rows sum to 100).
 */
export const CONSUMABLE_RARITY_ODDS: Readonly<
  Record<ConsumableResultContext, Readonly<Record<ConsumableRarity, number>>>
> = {
  loss: { bronze: 62, silver: 26, gold: 10, diamond: 2 },
  draw: { bronze: 57, silver: 29, gold: 11.5, diamond: 2.5 },
  win_bot: { bronze: 50, silver: 32, gold: 14.5, diamond: 3.5 },
  win_human: { bronze: 46, silver: 34, gold: 16, diamond: 4 },
};

export const RESULT_CONTEXT_LABELS: Readonly<Record<ConsumableResultContext, string>> = {
  loss: 'Derrota',
  draw: 'Empate',
  win_bot: 'Victoria vs. Bot IA',
  win_human: 'Victoria vs. Rival Humano',
};

const RARITY_ORDER: readonly ConsumableRarity[] = ['bronze', 'silver', 'gold', 'diamond'] as const;

export function rollConsumableRarity(
  resultContext: ConsumableResultContext,
  rng: () => number
): ConsumableRarity {
  const odds = CONSUMABLE_RARITY_ODDS[resultContext];
  let roll = rng() * 100;
  for (const rarity of RARITY_ORDER) {
    roll -= odds[rarity];
    if (roll <= 0) return rarity;
  }
  return 'bronze';
}

export function rollConsumableTargetStat(rng: () => number): StatKey {
  let roll = rng() * 100;
  for (const entry of CONSUMABLE_STAT_WEIGHTS) {
    roll -= entry.weight;
    if (roll <= 0) return entry.stat;
  }
  return 'atk';
}

function rollDefInRarity(
  rarity: ConsumableRarity,
  excludedDefIds: ReadonlySet<ConsumableDefId>,
  rng: () => number
): ConsumableDefinition | null {
  const candidates = CONSUMABLES_BY_RARITY[rarity].filter((d) => !excludedDefIds.has(d.defId));
  if (candidates.length === 0) return null;
  const totalWeight = candidates.reduce((acc, d) => acc + d.tierWeight, 0);
  let roll = rng() * totalWeight;
  for (const def of candidates) {
    roll -= def.tierWeight;
    if (roll <= 0) return def;
  }
  return candidates[candidates.length - 1];
}

/**
 * Generates `CONSUMABLE_PACK_CHOICES` (3) distinct-defId consumables for a post-match pack.
 * Guarantees 0 duplicate `defId`s within the same pack for real tactical variety.
 */
export function rollConsumablePackChoices(
  resultContext: ConsumableResultContext,
  packId: string,
  matchday: number,
  rng: () => number
): ConsumableItem[] {
  const chosenDefIds = new Set<ConsumableDefId>();
  const items: ConsumableItem[] = [];

  for (let i = 0; i < CONSUMABLE_PACK_CHOICES; i++) {
    const rolledRarity = rollConsumableRarity(resultContext, rng);
    let def = rollDefInRarity(rolledRarity, chosenDefIds, rng);

    if (!def) {
      // Fallback to any remaining rarity if all defs in rolledRarity were already picked
      for (const fallbackRarity of RARITY_ORDER) {
        def = rollDefInRarity(fallbackRarity, chosenDefIds, rng);
        if (def) break;
      }
    }
    if (!def) break;

    chosenDefIds.add(def.defId);
    const targetStat = def.requiresTargetStat ? rollConsumableTargetStat(rng) : undefined;
    items.push({
      id: `cons_${packId}_${i + 1}`,
      defId: def.defId,
      rarity: def.rarity,
      category: def.category,
      ...(targetStat ? { targetStat } : {}),
      createdMatchday: matchday,
    });
  }

  return items;
}

/**
 * Resolves the top-left badge text, ribbon title, bottom effect pill text, and category label
 * dynamically (always coupling energy percentages to ENERGY_BALANCE.FULL_MATCH_ENERGY_DRAIN).
 */
export function getConsumableDisplayLabels(item: Pick<ConsumableItem, 'defId' | 'targetStat'>): {
  name: string;
  badgeText: string;
  effectPill: string;
  categoryLabel: string;
  description: string;
  iconSrc: string;
  rarity: ConsumableRarity;
} {
  const def = CONSUMABLE_DEF_MAP[item.defId];
  const statLabel = item.targetStat ? CONSUMABLE_STAT_SHORT_LABELS[item.targetStat] : 'ATQ';
  const categoryLabel = CONSUMABLE_CATEGORY_META[def.category].shortLabel;

  let badgeText = '';
  let effectPill = '';

  switch (def.defId) {
    case 'perf_stat_bronze':
      badgeText = `+3 ${statLabel}`;
      effectPill = `+3 ${statLabel} (1 PARTIDO)`;
      break;
    case 'ene1_bronze': {
      const pct = getConsumableEnergyGainPct(def.energyDrainMultiplier ?? 1);
      badgeText = '+1× ENE';
      effectPill = `+${pct}% ENERGÍA (1J)`;
      break;
    }
    case 'med_knock_bronze':
      badgeText = 'TOCADO';
      effectPill = 'QUITA TOCADO';
      break;
    case 'disc_yellows_bronze':
      badgeText = '-2 AMAR.';
      effectPill = '-2 AMARILLAS';
      break;
    case 'pos_role_1p_bronze':
      badgeText = '1 PART.';
      effectPill = 'ANULA -5% (1P)';
      break;
    case 'perf_ovr_silver':
      badgeText = '+2 OVR';
      effectPill = '+2 OVR (1 PARTIDO)';
      break;
    case 'ene1_silver': {
      const pct = getConsumableEnergyGainPct(def.energyDrainMultiplier ?? 2);
      badgeText = '+2× ENE';
      effectPill = `+${pct}% ENERGÍA (1J)`;
      break;
    }
    case 'enesq_silver': {
      const pct = getConsumableEnergyGainPct(def.energyDrainMultiplier ?? 0.5);
      badgeText = 'EQUIPO';
      effectPill = `+${pct}% PLANTILLA`;
      break;
    }
    case 'med_physio_silver':
      badgeText = '-1 JOR.';
      effectPill = '-1 JOR. LESIÓN';
      break;
    case 'disc_appeal_silver':
      badgeText = '-1 JOR.';
      effectPill = '-1 JOR. SANCIÓN';
      break;
    case 'pos_role_3p_silver':
      badgeText = '3 PART.';
      effectPill = 'ANULA -5% (3P)';
      break;
    case 'spec_tactic_silver':
      badgeText = 'TÁCTICA';
      effectPill = 'ANULA PENALIZ. TÁCTICA';
      break;
    case 'perf_perm_stat_gold':
      badgeText = '+1 PERM.';
      effectPill = `+1 ${statLabel} PERMANENTE`;
      break;
    case 'ene1_gold': {
      const pct = getConsumableEnergyGainPct(def.energyDrainMultiplier ?? 4);
      badgeText = '+4× ENE';
      effectPill = `+${pct}% ENERGÍA (1J)`;
      break;
    }
    case 'enesq_gold': {
      const pct = getConsumableEnergyGainPct(def.energyDrainMultiplier ?? 1);
      badgeText = 'EQUIPO';
      effectPill = `+${pct}% PLANTILLA`;
      break;
    }
    case 'med_specialist_gold':
      badgeText = '-3 JOR.';
      effectPill = '-3 JOR. LESIÓN';
      break;
    case 'disc_partial_pardon_gold':
      badgeText = '-2 JOR.';
      effectPill = '-2 JOR. SANCIÓN';
      break;
    case 'spec_double_prog_gold':
      badgeText = '×2 PROG.';
      effectPill = '+1 PROG. · SIN PEN. 30+';
      break;
    case 'perf_perm_ovr_diamond':
      badgeText = '+1 OVR';
      effectPill = '+1 OVR PERMANENTE';
      break;
    case 'enesq_full_diamond':
      badgeText = '100% EQ.';
      effectPill = '100% ENERGÍA PLANTILLA';
      break;
    case 'med_miracle_diamond':
      badgeText = 'CURA';
      effectPill = 'CURA CUALQUIER LESIÓN';
      break;
    case 'disc_full_pardon_diamond':
      badgeText = 'LIMPIA';
      effectPill = 'SIN SANCIÓN NI AMARILLAS';
      break;
    case 'pos_perm_diamond':
      badgeText = 'POSICIÓN';
      effectPill = 'CAMBIO POSICIÓN PERM.';
      break;
  }

  return {
    name: def.name,
    badgeText,
    effectPill,
    categoryLabel,
    description: def.description,
    iconSrc: def.iconSrc,
    rarity: def.rarity,
  };
}

export function getConsumableRarityRank(rarity: ConsumableRarity): number {
  switch (rarity) {
    case 'diamond':
      return 3;
    case 'gold':
      return 2;
    case 'silver':
      return 1;
    default:
      return 0;
  }
}

export const MASTER_PLAN_BALANCED_ERROR =
  'Cambia tu mentalidad a Ofensiva o Defensiva para aprovechar Plan Maestro';
