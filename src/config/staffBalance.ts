import type { ClubStaffState, StaffRole } from '../types/game';

/**
 * ============================================================================
 * FOOTBITO — CENTRALIZED CLUB STAFF BALANCE (6 PERMANENT EMPLOYEES, €0 UPKEEP)
 * ============================================================================
 */

export const DEFAULT_CLUB_STAFF: Readonly<ClubStaffState> = {
  fitnessCoach: 0,
  chiefScout: 0,
  chiefMedic: 0,
  marketingDirector: 0,
  youthDirector: 0,
  assistantCoach: 0,
};

export interface StaffRoleDefinition {
  role: StaffRole;
  name: string;
  subtitle: string;
  maxLevel: number;
  /** Zero recurring maintenance per round by design. */
  maintenanceCostPerRound: 0;
  /** One-time upgrade costs indexed from level 1 (index 0) to maxLevel (index maxLevel - 1). */
  levelCosts: readonly number[];
  /** Human-readable effect summary per level (index 0 => N1, ..., index maxLevel - 1 => Nmax). */
  levelDescriptions: readonly string[];
  /** Alternative level descriptions when `extraRevenueEnabled === false` (used by Marketing Director). */
  levelDescriptionsNoMerch?: readonly string[];
}

export const STAFF_CATALOG: readonly StaffRoleDefinition[] = [
  {
    role: 'fitnessCoach',
    name: 'Preparador Físico',
    subtitle: 'Resistencia y gestión de carga',
    maxLevel: 5,
    maintenanceCostPerRound: 0,
    levelCosts: [450_000, 900_000, 1_800_000, 3_200_000, 5_500_000],
    levelDescriptions: [
      'Reduce el desgaste de energía por partido en -10% (×0,90).',
      'Reduce el desgaste de energía por partido en -20% (×0,80).',
      'Reduce el desgaste de energía por partido en -30% (×0,70).',
      'Reduce el desgaste de energía por partido en -40% (×0,60).',
      'Reduce el desgaste de energía por partido en -50% (×0,50).',
    ],
  },
  {
    role: 'chiefScout',
    name: 'Ojeador Jefe',
    subtitle: 'Inteligencia de mercado y fichajes',
    maxLevel: 4,
    maintenanceCostPerRound: 0,
    levelCosts: [500_000, 1_400_000, 3_000_000, 5_500_000],
    levelDescriptions: [
      'Termómetro de Subastas en Mercado Diario (Tranquilo / Con interés / Caliente 🔥 sin revelar cifras).',
      'Negociador de Salarios: -12% salario anual en cada nuevo fichaje.',
      'Descuento en Fichajes (-5%): puja mínima desde el 95% y 5% de ahorro al ganar subastas o traspasos ante Bots IA.',
      'Agenda Privada: cada 3 jornadas genera 1 jugador exclusivo sin subasta visible solo para tu club.',
    ],
  },
  {
    role: 'chiefMedic',
    name: 'Jefe Médico',
    subtitle: 'Prevención clínica y recaídas',
    maxLevel: 5,
    maintenanceCostPerRound: 0,
    levelCosts: [400_000, 850_000, 1_700_000, 3_000_000, 5_000_000],
    levelDescriptions: [
      'Reduce la probabilidad de lesión o estado Tocado en partido en -8%.',
      'Reduce la probabilidad de lesión o estado Tocado en partido en -16%.',
      '-24% riesgo de lesión en partido y baja la recaída de Tocado del 30% al 22%.',
      '-32% riesgo de lesión en partido y mantiene la recaída de Tocado en 22%.',
      '-40% riesgo de lesión en partido y baja la recaída de Tocado al 15%.',
    ],
  },
  {
    role: 'marketingDirector',
    name: 'Director de Marketing',
    subtitle: 'Marca comercial y relación con la grada',
    maxLevel: 5,
    maintenanceCostPerRound: 0,
    levelCosts: [500_000, 1_100_000, 2_200_000, 3_800_000, 6_200_000],
    levelDescriptions: [
      '+15% ingresos de Merchandising y +4% fijo en nuevos patrocinadores.',
      '+30% ingresos de Merchandising y +8% fijo en nuevos patrocinadores.',
      '+45% Merchandising, +12% fijo en patrocinadores y -1 punto menos de caída de felicidad tras derrota.',
      '+60% Merchandising, +16% fijo en patrocinadores y amortigua -1 punto tras derrota.',
      '+75% Merchandising, +20% fijo en patrocinadores y amortigua -2 puntos de felicidad tras derrota.',
    ],
    levelDescriptionsNoMerch: [
      '+4% de pago fijo en los nuevos patrocinadores que firmes.',
      '+8% de pago fijo en los nuevos patrocinadores que firmes.',
      '+12% fijo en nuevos patrocinadores y -1 punto menos de caída de felicidad tras derrota.',
      '+16% fijo en nuevos patrocinadores y amortigua -1 punto tras derrota.',
      '+20% fijo en nuevos patrocinadores y amortigua -2 puntos de felicidad tras derrota.',
    ],
  },
  {
    role: 'youthDirector',
    name: 'Director de Cantera',
    subtitle: 'Pruebas del Equipo B (3 promesas → eliges 1 gratis)',
    maxLevel: 5,
    maintenanceCostPerRound: 0,
    levelCosts: [600_000, 1_300_000, 2_500_000, 4_200_000, 7_000_000],
    levelDescriptions: [
      'Pruebas del Equipo B (2/temp.): 3 jóvenes de 17–19 años entre 44–54 OVR (eliges 1 gratis).',
      'Pruebas del Equipo B (2/temp.): 3 jóvenes de 17–19 años entre 48–59 OVR (eliges 1 gratis).',
      'Pruebas del Equipo B (2/temp.): 3 jóvenes de 17–19 años entre 53–64 OVR (eliges 1 gratis).',
      'Pruebas del Equipo B (2/temp.): 3 jóvenes de 17–19 años entre 58–69 OVR (eliges 1 gratis).',
      'Pruebas del Equipo B (2/temp.): 3 jóvenes de 17–19 años entre 63–74 OVR (eliges 1 gratis).',
    ],
  },
  {
    role: 'assistantCoach',
    name: 'Segundo Entrenador',
    subtitle: 'Progresión juvenil, versatilidad e informes',
    maxLevel: 5,
    maintenanceCostPerRound: 0,
    levelCosts: [450_000, 950_000, 1_900_000, 3_400_000, 5_500_000],
    levelDescriptions: [
      'Sube la prob. de bonus +2 en jóvenes <23 del 30% al 35%.',
      'Bonus +2 en <23 al 40%, suaviza -5% misma línea a -4,5% e Informe Táctico de Bots IA en Previa.',
      'Bonus +2 en <23 al 45%, suaviza -5% misma línea a -4,0% + Informe Táctico de Bots IA.',
      'Bonus +2 en <23 al 50%, suaviza -5% misma línea a -3,5% + Informe Táctico de Bots IA.',
      'Bonus +2 en <23 al 55%, suaviza -5% misma línea a -3,0% + Informe Táctico de Bots IA.',
    ],
  },
] as const;

export const STAFF_MAP: Readonly<Record<StaffRole, StaffRoleDefinition>> = Object.fromEntries(
  STAFF_CATALOG.map((s) => [s.role, s])
) as Record<StaffRole, StaffRoleDefinition>;

export const STAFF_EFFECT_TABLES = {
  /** Multiplicative match stamina drain factor by Fitness Coach level (0..5). */
  fitnessDrainMultiplier: [1.0, 0.9, 0.8, 0.7, 0.6, 0.5] as const,

  /** Chief Scout discrete unlocks by level. */
  scout: {
    thermometerMinLevel: 1,
    salaryNegotiatorMinLevel: 2,
    salaryDiscountMultiplier: 0.88, // -12% annual salary on newly signed players
    transferDiscountMinLevel: 3,
    minBidRatio: 0.95, // allows bidding from 95% of marketValue
    transferPriceMultiplier: 0.95, // -5% final cost on winning market bids & Bot direct transfers
    privateAgendaMinLevel: 4,
    privateAgendaIntervalRounds: 3,
  },

  /** Chief Medic injury probability multiplier (0..5) and knock relapse probability (0..5). */
  medicInjuryRiskMultiplier: [1.0, 0.92, 0.84, 0.76, 0.68, 0.6] as const,
  medicKnockRelapseProb: [0.3, 0.3, 0.3, 0.22, 0.22, 0.15] as const,

  /** Marketing Director multipliers by level (0..5). */
  marketingMerchBonusPerLevel: 0.15, // +15% per level -> x1.75 at Lv5
  marketingSponsorFixedBonusPerLevel: 0.04, // +4% per level -> x1.20 at Lv5
  marketingLossHappinessCushion: [0, 0, 0, 1, 1, 2] as const, // reduces loss penalty by 0/0/0/1/1/2

  /** Youth Director trial OVR ranges [min, max] for levels 1..5 (index 0 unused). */
  youthTrialOvrRange: [
    [42, 52],
    [44, 54],
    [48, 59],
    [53, 64],
    [58, 69],
    [63, 74],
  ] as const,
  youthTrialCandidateCount: 3,
  youthTrialMinAge: 17,
  youthTrialMaxAge: 19,

  /** Assistant Coach U23 +2 bonus probability (0..5) & same-line penalty % (0..5). */
  assistantU23BonusProb: [0.3, 0.35, 0.4, 0.45, 0.5, 0.55] as const,
  assistantSameLinePenaltyPct: [5, 5, 4.5, 4, 3.5, 3] as const,
  assistantTacticalReportMinLevel: 2,
} as const;

export function getClubStaffLevel(
  staff: ClubStaffState | undefined,
  role: StaffRole,
  clubStaffEnabled = true
): number {
  if (!clubStaffEnabled || !staff) return 0;
  const maxLvl = STAFF_MAP[role].maxLevel;
  const raw = staff[role] ?? 0;
  return Math.max(0, Math.min(maxLvl, Math.floor(raw)));
}

export function getStaffNextUpgradeCost(
  staff: ClubStaffState | undefined,
  role: StaffRole
): number | null {
  const def = STAFF_MAP[role];
  const current = Math.max(0, Math.min(def.maxLevel, Math.floor(staff?.[role] ?? 0)));
  if (current >= def.maxLevel) return null;
  return def.levelCosts[current];
}

export function isClubStaffDefault(staff?: ClubStaffState): boolean {
  if (!staff) return true;
  return (
    (staff.fitnessCoach ?? 0) === 0 &&
    (staff.chiefScout ?? 0) === 0 &&
    (staff.chiefMedic ?? 0) === 0 &&
    (staff.marketingDirector ?? 0) === 0 &&
    (staff.youthDirector ?? 0) === 0 &&
    (staff.assistantCoach ?? 0) === 0
  );
}
