import type {
  ActiveDilemmaEffect,
  DilemmaCategory,
  PendingDilemmaBetKind,
  StaffRole,
} from '../types/game';

/**
 * ============================================================================
 * FOOTBITO — 58 RANDOM CLUB DILEMMAS ("ESTILO REIGNS") + ORGANIC CADENCE CURVE
 * ============================================================================
 */

export const DILEMMA_CADENCE_PROBABILITY: Readonly<Record<number, number>> = {
  0: 0,
  1: 0,
  2: 0.18,
  3: 0.42,
  4: 0.72,
  5: 1.0,
};

export function getDilemmaTriggerProbability(roundsSinceLastDilemma: number): number {
  const safe = Math.max(0, Math.floor(roundsSinceLastDilemma));
  if (safe >= 5) return 1.0;
  return DILEMMA_CADENCE_PROBABILITY[safe] ?? 0;
}

export const DILEMMA_CATEGORY_META: Readonly<
  Record<DilemmaCategory, { label: string; senderName: string; senderRole: string }>
> = {
  board: {
    label: 'Presidencia y Directiva',
    senderName: 'Presidencia del Club',
    senderRole: 'Junta Directiva',
  },
  finance: {
    label: 'Finanzas y Comercial',
    senderName: 'Dirección Comercial',
    senderRole: 'Finanzas y Patrocinios',
  },
  dressing_room: {
    label: 'Vestuario y Jugadores',
    senderName: 'Capitán del Vestuario',
    senderRole: 'Primer Equipo',
  },
  fans_press: {
    label: 'Afición y Prensa',
    senderName: 'Jefe de Prensa',
    senderRole: 'Comunicación y Grada',
  },
  scouting_youth: {
    label: 'Ojeo y Cantera',
    senderName: 'Secretaría Técnica',
    senderRole: 'Ojeo y Equipo B',
  },
  medical_fitness: {
    label: 'Médicos y Físico',
    senderName: 'Servicios Médicos',
    senderRole: 'Preparación y Salud',
  },
  stadium: {
    label: 'Estadio e Infraestructura',
    senderName: 'Jefe de Operaciones',
    senderRole: 'Estadio y Césped',
  },
  federation_travel: {
    label: 'Federación y Viajes',
    senderName: 'Delegado de Equipo',
    senderRole: 'Logística y Competición',
  },
};

export interface DilemmaConditions {
  isHome?: boolean;
  isAway?: boolean;
  rivalHumanOrTop3?: boolean;
  minLossStreak?: number;
  hasKnock?: boolean;
  hasEligibleSub?: boolean;
  hasVeteranAndYoung?: boolean; // veteran >= 31 & young <= 22
  minVeteranAge?: number; // e.g. >= 32
  hasUnder23?: boolean;
  requiresStaffRole?: { role: StaffRole; minLevel: number };
  requiresExtraRevenue?: boolean;
}

export type DilemmaEnergyTarget =
  | 'all'
  | 'starters'
  | 'subs'
  | 'star'
  | 'veteran'
  | 'random3'
  | 'randomStarter'
  | 'random2Starters';

export interface DilemmaTempEffectSpec {
  kind: ActiveDilemmaEffect['kind'];
  amount: number;
  durationMatches: number;
  targetPlayer?: 'star' | 'young' | 'veteran' | 'sub' | 'injured' | 'randomStarter' | 'random2Players';
  homeOnly?: boolean;
  awayOnly?: boolean;
  requiresExtraRevenue?: boolean;
}

export interface DilemmaEffectBundle {
  budgetDelta?: number; // Net cash change (positive income or additional expense beyond option cost)
  happinessDelta?: number;
  energyDelta?: { target: DilemmaEnergyTarget; amount: number }[];
  statBoostImmediate?: {
    target: 'young' | 'allUnder23';
    mode: 'primary' | 'random';
    amount: number;
  };
  signYouthPlayer?: {
    age: number;
    minOvr: number;
    maxOvr: number;
    label: string;
  };
  nextYouthTrialOvrBonus?: number;
  healKnockOnRest?: boolean; // #42 Option B: reserve injured/knocked player
  tempEffects?: DilemmaTempEffectSpec[];
  bet?: PendingDilemmaBetKind;
  /** Alternative cash bonus applied automatically when `extraRevenueEnabled === false` (e.g. #14, #27). */
  noMerchBudgetFallback?: number;
  outcomeText?: string;
}

export interface DilemmaRollSpec {
  chance: number; // 0..1 probability of success branch
  success: DilemmaEffectBundle;
  failure: DilemmaEffectBundle;
}

export interface DilemmaOptionDef {
  id: string;
  label: string;
  summary: string;
  /** Alternative UI summary when `extraRevenueEnabled === false`. */
  summaryNoMerch?: string;
  /** Upfront euro cost deducted immediately (blocked if club.budget < cost or budget < 0). */
  cost?: number;
  immediate?: DilemmaEffectBundle;
  roll?: DilemmaRollSpec;
}

export interface DilemmaDefinition {
  id: string;
  number: number; // 1..58
  category: DilemmaCategory;
  title: string;
  bodyTemplate: string;
  conditions?: DilemmaConditions;
  defaultOptionId: string;
  options: readonly DilemmaOptionDef[];
}

export const DILEMMAS_CATALOG: readonly DilemmaDefinition[] = [
  // ==========================================================================
  // 1. PRESIDENCIA Y DIRECTIVA (7 eventos: #1 - #7)
  // ==========================================================================
  {
    id: 'dil_01_president_bonus',
    number: 1,
    category: 'board',
    title: 'Prima del Presidente (Partido Clave)',
    bodyTemplate:
      'El presidente baja al vestuario antes del duelo ante {rivalName} y ofrece una prima extraordinaria si conseguís la victoria hoy.',
    conditions: { rivalHumanOrTop3: true },
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Aceptar el reto',
        summary: '+4% rendimiento hoy; si ganas +€350K y +8 felicidad; si pierdes -4 felicidad.',
        immediate: {
          tempEffects: [{ kind: 'team_perf_pct', amount: 4, durationMatches: 1 }],
          bet: 'win_bonus_loss_happy',
          outcomeText: 'Vestuario motivado (+4% rendimiento hoy). Prima activa según resultado.',
        },
      },
      {
        id: 'b',
        label: 'Declinar la prima',
        summary: 'Sin presión extra ni primas (0).',
        immediate: { outcomeText: 'Has optado por la normalidad sin prima extraordinaria.' },
      },
    ],
  },
  {
    id: 'dil_02_attacking_show',
    number: 2,
    category: 'board',
    title: 'Exigencia de Juego Vistoso',
    bodyTemplate:
      'La directiva quiere ver fútbol ofensivo y goles en el partido de hoy frente a {rivalName}.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Prometer goles',
        summary: 'Si marcas 2+ goles hoy: +€250K y +5 felicidad; si te quedas a 0: -5 felicidad.',
        immediate: {
          bet: 'goals_2plus_vs_0',
          outcomeText: 'Has prometido goles a la directiva. El marcador dictará sentencia.',
        },
      },
      {
        id: 'b',
        label: 'Priorizar el resultado',
        summary: '-2 felicidad de la grada.',
        immediate: {
          happinessDelta: -2,
          outcomeText: 'Discurso pragmático: -2 felicidad.',
        },
      },
    ],
  },
  {
    id: 'dil_03_board_gala',
    number: 3,
    category: 'board',
    title: 'Cena de Gala de la Junta',
    bodyTemplate:
      'La junta directiva celebra su cena anual con socios VIP y patrocinadores la noche antes del encuentro.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Asistir con titulares',
        summary: '+€220K en donaciones VIP, -4% energía al XI titular.',
        immediate: {
          budgetDelta: 220_000,
          energyDelta: [{ target: 'starters', amount: -4 }],
          outcomeText: 'Noche brillante con donantes (+€220K), pero el XI acusa -4% energía.',
        },
      },
      {
        id: 'b',
        label: 'Enviar solo a suplentes',
        summary: '+€70K en donaciones, sin cansancio en el XI.',
        immediate: {
          budgetDelta: 70_000,
          outcomeText: 'Representación correcta (+€70K) y titulares descansados.',
        },
      },
    ],
  },
  {
    id: 'dil_04_express_audit',
    number: 4,
    category: 'board',
    title: 'Auditoría Express',
    bodyTemplate:
      'Un auditor externo detecta un posible margen de ahorro fiscal en las cuentas del club, aunque exige honorarios por adelantado.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Contratar asesoría (-€120K)',
        summary: '70% recuperas +€340K; 30% recuperas solo +€50K.',
        cost: 120_000,
        roll: {
          chance: 0.7,
          success: {
            budgetDelta: 340_000,
            outcomeText: '¡Auditoría exitosa! Hacienda devuelve +€340K al club (+€220K netos).',
          },
          failure: {
            budgetDelta: 50_000,
            outcomeText: 'Deducción mínima aprobada: solo recuperas +€50K (-€70K netos).',
          },
        },
      },
      {
        id: 'b',
        label: 'No tocar nada',
        summary: 'Sin riesgo ni desembolso (0).',
        immediate: { outcomeText: 'Cuentas intactas sin auditoría externa.' },
      },
    ],
  },
  {
    id: 'dil_05_losing_streak_ultimatum',
    number: 5,
    category: 'board',
    title: 'Ultimátum tras Mala Racha',
    bodyTemplate:
      'Tras encadenar varias derrotas, la junta exige una reacción inmediata del equipo en el próximo partido.',
    conditions: { minLossStreak: 2 },
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Concentración cerrada (-€100K)',
        summary: '+3% rendimiento hoy y +4% energía a toda la plantilla.',
        cost: 100_000,
        immediate: {
          energyDelta: [{ target: 'all', amount: 4 }],
          tempEffects: [{ kind: 'team_perf_pct', amount: 3, durationMatches: 1 }],
          outcomeText: 'Concentración ejemplar: +3% rendimiento hoy y +4% energía grupal.',
        },
      },
      {
        id: 'b',
        label: 'Calma y confianza',
        summary: '+2 felicidad, sin coste.',
        immediate: {
          happinessDelta: 2,
          outcomeText: 'Mensaje sereno respaldado por el club (+2 felicidad).',
        },
      },
    ],
  },
  {
    id: 'dil_06_investor_visit',
    number: 6,
    category: 'board',
    title: 'Viaje Institucional de Inversor',
    bodyTemplate:
      'Un empresario interesado en apoyar el proyecto deportivo quiere visitar las instalaciones del club esta semana.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Recibirle con honores (-€90K)',
        summary: '+€220K de aportación (+€130K netos) y +4 felicidad.',
        cost: 90_000,
        immediate: {
          budgetDelta: 220_000,
          happinessDelta: 4,
          outcomeText: 'El inversor queda impresionado: aporta +€220K y +4 felicidad.',
        },
      },
      {
        id: 'b',
        label: 'Reunión telemática',
        summary: '+€40K de colaboración puntual.',
        immediate: {
          budgetDelta: 40_000,
          outcomeText: 'Videollamada cordial cerrada con +€40K de patrocinio menor.',
        },
      },
    ],
  },
  {
    id: 'dil_07_clean_sheet_bonus',
    number: 7,
    category: 'board',
    title: 'Bonificación por Portería a Cero',
    bodyTemplate:
      'El presidente quiere ver solidez atrás ante {rivalName} y propone una apuesta directa sobre vuestra defensa.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Aceptar apuesta defensiva',
        summary: '+3% DEF hoy; si dejas portería a cero +€300K; si encajas 2+ goles -4 felicidad.',
        immediate: {
          tempEffects: [{ kind: 'def_perf_pct', amount: 3, durationMatches: 1 }],
          bet: 'clean_sheet_vs_concede2',
          outcomeText: 'Cerrojo activado (+3% DEF hoy). Prima de +€300K si mantenéis la puerta a cero.',
        },
      },
      {
        id: 'b',
        label: 'Rechazar apuesta',
        summary: 'Sin cambios (0).',
        immediate: { outcomeText: 'Has declinado la bonificación defensiva.' },
      },
    ],
  },

  // ==========================================================================
  // 2. FINANZAS Y COMERCIAL (8 eventos: #8 - #15)
  // ==========================================================================
  {
    id: 'dil_08_flash_ad_spot',
    number: 8,
    category: 'finance',
    title: 'Spot Publicitario Relámpago',
    bodyTemplate:
      'Una marca nacional quiere grabar hoy mismo un anuncio exprés protagonizado por {starName}.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Grabar hoy',
        summary: '+€280K a caja, -6% energía a {starName}.',
        immediate: {
          budgetDelta: 280_000,
          energyDelta: [{ target: 'star', amount: -6 }],
          outcomeText: 'Anuncio rodado (+€280K), aunque {starName} acusa -6% energía.',
        },
      },
      {
        id: 'b',
        label: 'Priorizar descanso',
        summary: '+2% energía a {starName}.',
        immediate: {
          energyDelta: [{ target: 'star', amount: 2 }],
          outcomeText: '{starName} descansa en casa y recupera +2% energía.',
        },
      },
    ],
  },
  {
    id: 'dil_09_sleeve_sponsor',
    number: 9,
    category: 'finance',
    title: 'Patrocinio en la Manga (1 partido)',
    bodyTemplate:
      'Dos empresas compiten a última hora por lucir su logotipo en la manga de la camiseta durante la jornada de hoy.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Marca polémica',
        summary: '+€320K, pero -5 felicidad de la grada.',
        immediate: {
          budgetDelta: 320_000,
          happinessDelta: -5,
          outcomeText: 'Ingreso rápido (+€320K), con críticas en la grada (-5 felicidad).',
        },
      },
      {
        id: 'b',
        label: 'Marca local querida',
        summary: '+€120K y +4 felicidad.',
        immediate: {
          budgetDelta: 120_000,
          happinessDelta: 4,
          outcomeText: 'Acuerdo aplaudido por el barrio: +€120K y +4 felicidad.',
        },
      },
    ],
  },
  {
    id: 'dil_10_dressing_room_doc',
    number: 10,
    category: 'finance',
    title: 'Documental de Vestuario',
    bodyTemplate:
      'Una plataforma de streaming ofrece pagar por grabar la charla previa y la intimidad del vestuario hoy.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Abrir cámaras',
        summary: '+€260K y +6 felicidad, pero -2% rendimiento hoy por distracción.',
        immediate: {
          budgetDelta: 260_000,
          happinessDelta: 6,
          tempEffects: [{ kind: 'team_perf_pct', amount: -2, durationMatches: 1 }],
          outcomeText: 'Gran repercusión (+€260K, +6 felicidad), pero ligera distracción (-2% hoy).',
        },
      },
      {
        id: 'b',
        label: 'Vestuario blindado',
        summary: '+2% rendimiento hoy por máxima concentración.',
        immediate: {
          tempEffects: [{ kind: 'team_perf_pct', amount: 2, durationMatches: 1 }],
          outcomeText: 'Vestuario 100% enchufado para el choque (+2% rendimiento hoy).',
        },
      },
    ],
  },
  {
    id: 'dil_11_televised_friendly',
    number: 11,
    category: 'finance',
    title: 'Partido Amistoso Televisado',
    bodyTemplate:
      'Una cadena deportiva propone un amistoso benéfico exprés televisado antes de la jornada liguera.',
    defaultOptionId: 'c',
    options: [
      {
        id: 'a',
        label: 'Jugarlo con titulares',
        summary: '+€350K, -6% energía a toda la plantilla.',
        immediate: {
          budgetDelta: 350_000,
          energyDelta: [{ target: 'all', amount: -6 }],
          outcomeText: 'Taquillazo televisivo (+€350K), pero la plantilla acusa -6% energía.',
        },
      },
      {
        id: 'b',
        label: 'Jugarlo con suplentes',
        summary: '+€140K, -5% energía solo a suplentes.',
        immediate: {
          budgetDelta: 140_000,
          energyDelta: [{ target: 'subs', amount: -5 }],
          outcomeText: 'Minutos para el banquillo (+€140K, -5% energía a suplentes).',
        },
      },
      {
        id: 'c',
        label: 'Cancelar amistoso',
        summary: 'Sin ingresos ni desgaste (0).',
        immediate: { outcomeText: 'Amistoso descartado para priorizar la liga.' },
      },
    ],
  },
  {
    id: 'dil_12_retro_jerseys',
    number: 12,
    category: 'finance',
    title: 'Lote de Camisetas Retro',
    bodyTemplate:
      'Tu proveedor textil ofrece producir una tirada limitada de camisetas conmemorativas de los años 90.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Invertir €180K',
        summary: '65% éxito (+€420K y +4 felicidad); 35% flojo (+€110K).',
        cost: 180_000,
        roll: {
          chance: 0.65,
          success: {
            budgetDelta: 420_000,
            happinessDelta: 4,
            outcomeText: '¡Agotadas en horas! Ingresas +€420K (+€240K netos) y +4 felicidad.',
          },
          failure: {
            budgetDelta: 110_000,
            outcomeText: 'Ventas discretas: recuperas +€110K (-€70K netos).',
          },
        },
      },
      {
        id: 'b',
        label: 'No arriesgar',
        summary: 'Sin desembolso ni riesgo (0).',
        immediate: { outcomeText: 'Has descartado la edición limitada.' },
      },
    ],
  },
  {
    id: 'dil_13_school_event',
    number: 13,
    category: 'finance',
    title: 'Acto Comercial con Escuelas',
    bodyTemplate:
      'Los colegios de la ciudad invitan al club a una jornada deportiva con patrocinadores locales.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Enviar a 3 jugadores',
        summary: '+€90K, +7 felicidad, -3% energía a 3 futbolistas.',
        immediate: {
          budgetDelta: 90_000,
          happinessDelta: 7,
          energyDelta: [{ target: 'random3', amount: -3 }],
          outcomeText: 'Éxito total en las escuelas: +€90K, +7 felicidad y -3% energía a 3 jugadores.',
        },
      },
      {
        id: 'b',
        label: 'Donar material (-€60K)',
        summary: '+5 felicidad, sin cansancio.',
        cost: 60_000,
        immediate: {
          happinessDelta: 5,
          outcomeText: 'Donación muy agradecida: +5 felicidad y plantilla fresca.',
        },
      },
    ],
  },
  {
    id: 'dil_14_charity_auction',
    number: 14,
    category: 'finance',
    title: 'Subasta Benéfica de Camisetas Firmadas',
    bodyTemplate:
      'Una fundación local organiza una subasta solidaria y solicita colaboración directa de la entidad.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Donar lote y aportar €80K',
        summary: '+10 felicidad y +15% merchandising durante 2 jornadas.',
        summaryNoMerch: '+10 felicidad y +€130K de prestigio institucional.',
        cost: 80_000,
        immediate: {
          happinessDelta: 10,
          tempEffects: [
            {
              kind: 'merch_bonus_pct',
              amount: 15,
              durationMatches: 2,
              requiresExtraRevenue: true,
            },
          ],
          noMerchBudgetFallback: 130_000,
          outcomeText: 'Gesto solidario ejemplar: +10 felicidad y gran impulso de imagen.',
        },
      },
      {
        id: 'b',
        label: 'Solo camisetas firmadas',
        summary: '+4 felicidad sin coste.',
        immediate: {
          happinessDelta: 4,
          outcomeText: 'Buen detalle del vestuario (+4 felicidad).',
        },
      },
    ],
  },
  {
    id: 'dil_15_betting_house',
    number: 15,
    category: 'finance',
    title: 'Oferta de Casa de Apuestas',
    bodyTemplate:
      'Una casa de apuestas ofrece una suma muy jugosa por patrocinar vuestra jornada, pero las peñas ya amenazan con protestas.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Aceptar oferta',
        summary: '+€420K inmediatos, pero -10 felicidad.',
        immediate: {
          budgetDelta: 420_000,
          happinessDelta: -10,
          outcomeText: 'Caja reforzada (+€420K), pero fuerte malestar en la afición (-10 felicidad).',
        },
      },
      {
        id: 'b',
        label: 'Rechazar públicamente',
        summary: '+6 felicidad de la afición.',
        immediate: {
          happinessDelta: 6,
          outcomeText: 'Las peñas celebran los valores del club (+6 felicidad).',
        },
      },
    ],
  },

  // ==========================================================================
  // 3. VESTUARIO Y JUGADORES (8 eventos: #16 - #23)
  // ==========================================================================
  {
    id: 'dil_16_sub_wants_minutes',
    number: 16,
    category: 'dressing_room',
    title: 'Suplente Pide Minutos',
    bodyTemplate:
      '{subName} llama a la puerta de tu despacho pidiendo ser titular en el próximo partido para demostrar su nivel.',
    conditions: { hasEligibleSub: true },
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Prometerle titularidad',
        summary:
          'Si sale titular hoy: +6% rendimiento personal y bonus progresión; si no juega titular: -5% rendimiento 2 jor.',
        immediate: {
          tempEffects: [
            { kind: 'player_perf_pct', amount: 6, durationMatches: 1, targetPlayer: 'sub' },
            { kind: 'bonus_progression', amount: 1, durationMatches: 1, targetPlayer: 'sub' },
          ],
          bet: 'sub_starts_promise',
          outcomeText: 'Promesa hecha a {subName}: alinéalo en el XI titular para cumplir tu palabra.',
        },
      },
      {
        id: 'b',
        label: 'Pedirle paciencia',
        summary: 'Sin compromisos ni penalizaciones (0).',
        immediate: { outcomeText: '{subName} acepta esperar su oportunidad.' },
      },
    ],
  },
  {
    id: 'dil_17_team_dinner',
    number: 17,
    category: 'dressing_room',
    title: 'Cena de Conjura del Vestuario',
    bodyTemplate:
      'El capitán propone una cena grupal de toda la plantilla para hacer piña antes de la jornada.',
    defaultOptionId: 'c',
    options: [
      {
        id: 'a',
        label: 'Paga el club (-€120K)',
        summary: '+4% energía a toda la plantilla y +2% rendimiento hoy.',
        cost: 120_000,
        immediate: {
          energyDelta: [{ target: 'all', amount: 4 }],
          tempEffects: [{ kind: 'team_perf_pct', amount: 2, durationMatches: 1 }],
          outcomeText: 'Gran ambiente de grupo: +4% energía a todos y +2% rendimiento hoy.',
        },
      },
      {
        id: 'b',
        label: 'Que pague la plantilla',
        summary: '+1% rendimiento hoy, -2 felicidad.',
        immediate: {
          happinessDelta: -2,
          tempEffects: [{ kind: 'team_perf_pct', amount: 1, durationMatches: 1 }],
          outcomeText: 'Conjura autofinanciada (+1% rendimiento hoy, -2 felicidad).',
        },
      },
      {
        id: 'c',
        label: 'Descanso temprano',
        summary: '+2% energía a toda la plantilla.',
        immediate: {
          energyDelta: [{ target: 'all', amount: 2 }],
          outcomeText: 'Todos a dormir pronto (+2% energía a la plantilla).',
        },
      },
    ],
  },
  {
    id: 'dil_18_veteran_mentoring',
    number: 18,
    category: 'dressing_room',
    title: 'Mentoría de Veterano',
    bodyTemplate:
      '{veteranName} se ofrece a quedarse tras el entrenamiento para dar una sesión técnica individual a {youngName}.',
    conditions: { hasVeteranAndYoung: true },
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Dar luz verde',
        summary: '{youngName} gana +1 inmediato en su stat principal; {veteranName} pierde -5% energía.',
        immediate: {
          statBoostImmediate: { target: 'young', mode: 'primary', amount: 1 },
          energyDelta: [{ target: 'veteran', amount: -5 }],
          outcomeText: 'Lección magistral: {youngName} sube +1 en su stat principal ({veteranName} -5% energía).',
        },
      },
      {
        id: 'b',
        label: 'Cuidar al veterano',
        summary: '+3% energía a {veteranName}.',
        immediate: {
          energyDelta: [{ target: 'veteran', amount: 3 }],
          outcomeText: '{veteranName} agradece el descanso (+3% energía).',
        },
      },
    ],
  },
  {
    id: 'dil_19_training_clash',
    number: 19,
    category: 'dressing_room',
    title: 'Roce en el Entrenamiento',
    bodyTemplate:
      'Dos futbolistas han tenido un enganchón serio durante el partidillo de entrenamiento y el ambiente está tenso.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Multa interna',
        summary: '+€60K a caja, ambos pierden -3% rendimiento hoy.',
        immediate: {
          budgetDelta: 60_000,
          tempEffects: [{ kind: 'player_perf_pct', amount: -3, durationMatches: 1, targetPlayer: 'random2Players' }],
          outcomeText: 'Sanción disciplinaria aplicada (+€60K), pero los implicados rinden -3% hoy.',
        },
      },
      {
        id: 'b',
        label: 'Mediar y abrazos',
        summary: '+2% rendimiento grupal hoy.',
        immediate: {
          tempEffects: [{ kind: 'team_perf_pct', amount: 2, durationMatches: 1 }],
          outcomeText: 'Tensión resuelta con liderazgo: el grupo sale unido (+2% rendimiento hoy).',
        },
      },
    ],
  },
  {
    id: 'dil_20_night_out',
    number: 20,
    category: 'dressing_room',
    title: 'Salida Nocturna',
    bodyTemplate:
      'Te avisan de que un titular fue visto trasnochando dos días antes del partido. Nadie en prensa lo sabe todavía.',
    defaultOptionId: 'a',
    options: [
      {
        id: 'a',
        label: 'Sanción económica',
        summary: '+€75K, ese jugador -4% rendimiento hoy, +4 felicidad por disciplina.',
        immediate: {
          budgetDelta: 75_000,
          happinessDelta: 4,
          tempEffects: [{ kind: 'player_perf_pct', amount: -4, durationMatches: 1, targetPlayer: 'randomStarter' }],
          outcomeText: 'Mano firme: +€75K, +4 felicidad y el titular sancionado rinde -4% hoy.',
        },
      },
      {
        id: 'b',
        label: 'Taparlo internamente',
        summary: 'Rinde normal hoy, pero 30% prob. de filtrarse (-5 felicidad).',
        roll: {
          chance: 0.7,
          success: {
            outcomeText: 'El asunto quedó de puertas adentro sin consecuencias.',
          },
          failure: {
            happinessDelta: -5,
            outcomeText: '¡Se filtró a la prensa! Malestar en la grada (-5 felicidad).',
          },
        },
      },
    ],
  },
  {
    id: 'dil_21_extra_video_session',
    number: 21,
    category: 'dressing_room',
    title: 'Sesión de Vídeo Extra',
    bodyTemplate:
      'Tu cuerpo técnico tiene listo un análisis exhaustivo de los automatismos de {rivalName}.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Sesión intensiva',
        summary: '+3% rendimiento hoy, -3% energía a toda la plantilla.',
        immediate: {
          energyDelta: [{ target: 'all', amount: -3 }],
          tempEffects: [{ kind: 'team_perf_pct', amount: 3, durationMatches: 1 }],
          outcomeText: 'Rival estudiado al milímetro (+3% rendimiento hoy, -3% energía).',
        },
      },
      {
        id: 'b',
        label: 'Charla breve',
        summary: '+1% rendimiento hoy, 0 desgaste.',
        immediate: {
          tempEffects: [{ kind: 'team_perf_pct', amount: 1, durationMatches: 1 }],
          outcomeText: 'Ajustes puntuales sin cargar piernas (+1% rendimiento hoy).',
        },
      },
    ],
  },
  {
    id: 'dil_22_veteran_tribute',
    number: 22,
    category: 'dressing_room',
    title: 'Homenaje al Veterano',
    bodyTemplate:
      '{veteranName} alcanza un hito histórico de partidos con el club y las peñas sugieren rendirle homenaje antes del pitido.',
    conditions: { minVeteranAge: 32 },
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Placa y acto (-€60K)',
        summary: '+7 felicidad y {veteranName} +6% rendimiento hoy.',
        cost: 60_000,
        immediate: {
          happinessDelta: 7,
          tempEffects: [{ kind: 'player_perf_pct', amount: 6, durationMatches: 1, targetPlayer: 'veteran' }],
          outcomeText: 'Ovación cerrada (+7 felicidad) y {veteranName} sale emocionado (+6% hoy).',
        },
      },
      {
        id: 'b',
        label: 'Mención por megafonía',
        summary: '+2 felicidad sin coste.',
        immediate: {
          happinessDelta: 2,
          outcomeText: 'Aplauso cariñoso de la grada (+2 felicidad).',
        },
      },
    ],
  },
  {
    id: 'dil_23_star_bonus_demand',
    number: 23,
    category: 'dressing_room',
    title: 'Estrella Pide Prima de Rendimiento',
    bodyTemplate:
      'El representante de {starName} solicita una prima puntual de motivación tras sus últimas actuaciones.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Pagar prima (-€150K)',
        summary: '{starName} +6% rendimiento durante 2 partidos.',
        cost: 150_000,
        immediate: {
          tempEffects: [{ kind: 'player_perf_pct', amount: 6, durationMatches: 2, targetPlayer: 'star' }],
          outcomeText: '{starName} sonríe y se enchufa al máximo (+6% rendimiento durante 2 partidos).',
        },
      },
      {
        id: 'b',
        label: 'Recordarle su contrato',
        summary: '{starName} -3% rendimiento durante 1 partido.',
        immediate: {
          tempEffects: [{ kind: 'player_perf_pct', amount: -3, durationMatches: 1, targetPlayer: 'star' }],
          outcomeText: '{starName} sale algo molesto (-3% rendimiento hoy).',
        },
      },
    ],
  },

  // ==========================================================================
  // 4. AFICIÓN Y PRENSA (8 eventos: #24 - #31)
  // ==========================================================================
  {
    id: 'dil_24_heated_press_conf',
    number: 24,
    category: 'fans_press',
    title: 'Rueda de Prensa Caliente',
    bodyTemplate:
      'Un periodista te provoca en directo insinuando que {rivalName} os pasa por encima en calidad y ambición.',
    conditions: { rivalHumanOrTop3: true },
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Calentar el choque',
        summary: 'Si ganas: +10 felicidad, +€200K y titular picante; si pierdes: -9 felicidad y zasca en el Muro.',
        immediate: {
          bet: 'heated_press_conference',
          outcomeText: '¡Declaraciones explosivas en portada! Todo se decide sobre el césped.',
        },
      },
      {
        id: 'b',
        label: 'Declaración diplomática',
        summary: '+2 felicidad.',
        immediate: {
          happinessDelta: 2,
          outcomeText: 'Respuesta elegante ante los micros (+2 felicidad).',
        },
      },
    ],
  },
  {
    id: 'dil_25_popular_tickets',
    number: 25,
    category: 'fans_press',
    title: 'Petición de Entradas Populares',
    bodyTemplate:
      'Las peñas solicitan una jornada de precios populares en casa para llenar las gradas y hacer ruido.',
    conditions: { isHome: true },
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Hacer caso a las peñas',
        summary: '+12 felicidad y +25% asistencia hoy, pero -30% recaudación de taquilla esta jornada.',
        immediate: {
          happinessDelta: 12,
          tempEffects: [
            { kind: 'attendance_pct', amount: 25, durationMatches: 1, homeOnly: true },
            { kind: 'ticket_revenue_pct', amount: -30, durationMatches: 1, homeOnly: true },
          ],
          outcomeText: '¡Gradas a rebosar (+12 felicidad) con descuento especial (-30% taquilla hoy)!',
        },
      },
      {
        id: 'b',
        label: 'Mantener política del club',
        summary: '-4 felicidad.',
        immediate: {
          happinessDelta: -4,
          outcomeText: 'Se mantienen las tarifas vigentes (-4 felicidad).',
        },
      },
    ],
  },
  {
    id: 'dil_26_giant_tifo',
    number: 26,
    category: 'fans_press',
    title: 'Tifo Gigante de las Peñas',
    bodyTemplate:
      'La grada de animación pide ayuda económica para desplegar un mosaico histórico antes del partido en casa.',
    conditions: { isHome: true },
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Financiarlo (-€110K)',
        summary: '+10 felicidad y +€60K en consumo/tienda del estadio hoy.',
        cost: 110_000,
        immediate: {
          budgetDelta: 60_000,
          happinessDelta: 10,
          outcomeText: 'Mosaico espectacular (+10 felicidad) y +€60K recuperados en el estadio.',
        },
      },
      {
        id: 'b',
        label: 'Declinar ayuda',
        summary: '-2 felicidad.',
        immediate: {
          happinessDelta: -2,
          outcomeText: 'Las peñas improvisan una pancarta menor (-2 felicidad).',
        },
      },
    ],
  },
  {
    id: 'dil_27_national_radio',
    number: 27,
    category: 'fans_press',
    title: 'Entrevista en Radio Nacional',
    bodyTemplate:
      'Te invitan en horario de máxima audiencia al programa nocturno líder de fútbol para hablar del proyecto.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Presumir de proyecto',
        summary: '+5 felicidad y +20% merchandising hoy.',
        summaryNoMerch: '+5 felicidad y +€80K de impacto comercial.',
        immediate: {
          happinessDelta: 5,
          tempEffects: [
            { kind: 'merch_bonus_pct', amount: 20, durationMatches: 1, requiresExtraRevenue: true },
          ],
          noMerchBudgetFallback: 80_000,
          outcomeText: 'Entrevista redonda: +5 felicidad y disparo de visibilidad.',
        },
      },
      {
        id: 'b',
        label: 'Perfil bajo',
        summary: 'Sin cambios (0).',
        immediate: { outcomeText: 'Declinas la entrevista para mantener perfil discreto.' },
      },
    ],
  },
  {
    id: 'dil_28_open_training',
    number: 28,
    category: 'fans_press',
    title: 'Entrenamiento a Puertas Abiertas',
    bodyTemplate:
      'Familias y aficionados piden poder presenciar la última sesión de entrenamiento en el estadio.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Abrir el estadio',
        summary: '+8 felicidad, -2% energía por firma de autógrafos.',
        immediate: {
          happinessDelta: 8,
          energyDelta: [{ target: 'all', amount: -2 }],
          outcomeText: 'Baño de masas (+8 felicidad) con ligero desgaste (-2% energía).',
        },
      },
      {
        id: 'b',
        label: 'Puerta cerrada',
        summary: '+2% rendimiento táctico hoy.',
        immediate: {
          tempEffects: [{ kind: 'team_perf_pct', amount: 2, durationMatches: 1 }],
          outcomeText: 'Jugadas ensayadas en secreto (+2% rendimiento hoy).',
        },
      },
    ],
  },
  {
    id: 'dil_29_pundit_criticism',
    number: 29,
    category: 'fans_press',
    title: 'Crítica de un Tertuliano Famoso',
    bodyTemplate:
      'Un conocido tertuliano ataca duramente en televisión el estilo de juego de tu equipo y tu gestión.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Responder con ironía en redes',
        summary: '55% viral positivo (+7 felicidad); 45% polémica (-4 felicidad).',
        roll: {
          chance: 0.55,
          success: {
            happinessDelta: 7,
            outcomeText: '¡Zasca viral! La afición aplaude tu respuesta (+7 felicidad).',
          },
          failure: {
            happinessDelta: -4,
            outcomeText: 'Polémica innecesaria en redes (-4 felicidad).',
          },
        },
      },
      {
        id: 'b',
        label: 'Hablar en el campo',
        summary: '+2% rendimiento hoy.',
        immediate: {
          tempEffects: [{ kind: 'team_perf_pct', amount: 2, durationMatches: 1 }],
          outcomeText: 'Silencio elegante y hambre competitiva (+2% rendimiento hoy).',
        },
      },
    ],
  },
  {
    id: 'dil_30_young_fan_day',
    number: 30,
    category: 'fans_press',
    title: 'Iniciativa "Día del Socio Joven"',
    bodyTemplate:
      'El club puede invitar a los colegios del barrio a las gradas laterales en este partido como local.',
    conditions: { isHome: true },
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Invitar colegios del barrio',
        summary: '+9 felicidad, -15% taquilla hoy y +10% merchandising 2 jornadas.',
        summaryNoMerch: '+9 felicidad y -15% taquilla hoy.',
        immediate: {
          happinessDelta: 9,
          tempEffects: [
            { kind: 'ticket_revenue_pct', amount: -15, durationMatches: 1, homeOnly: true },
            { kind: 'merch_bonus_pct', amount: 10, durationMatches: 2, requiresExtraRevenue: true },
          ],
          outcomeText: '¡Cantera de aficionados en la grada! +9 felicidad (-15% taquilla hoy).',
        },
      },
      {
        id: 'b',
        label: 'Dejarlo para otro día',
        summary: 'Sin cambios (0).',
        immediate: { outcomeText: 'Iniciativa pospuesta sin cambios.' },
      },
    ],
  },
  {
    id: 'dil_31_star_sale_rumors',
    number: 31,
    category: 'fans_press',
    title: 'Rumores de Venta de Estrella',
    bodyTemplate:
      'Varios medios especulan con que {starName} tiene las maletas hechas y podría abandonar el club pronto.',
    defaultOptionId: 'a',
    options: [
      {
        id: 'a',
        label: 'Desmentido oficial',
        summary: '+5 felicidad y {starName} +3% rendimiento hoy.',
        immediate: {
          happinessDelta: 5,
          tempEffects: [{ kind: 'player_perf_pct', amount: 3, durationMatches: 1, targetPlayer: 'star' }],
          outcomeText: 'Comunicado rotundo: +5 felicidad y {starName} motivado (+3% hoy).',
        },
      },
      {
        id: 'b',
        label: 'Guardar silencio',
        summary: '-4 felicidad.',
        immediate: {
          happinessDelta: -4,
          outcomeText: 'Los rumores inquietan a la grada (-4 felicidad).',
        },
      },
    ],
  },

  // ==========================================================================
  // 5. OJEO Y CANTERA (7 eventos: #32 - #38)
  // ==========================================================================
  {
    id: 'dil_32_blind_bargain',
    number: 32,
    category: 'scouting_youth',
    title: 'Chollo Clandestino (Ficha a Ciegas)',
    bodyTemplate:
      'Un ojeador regional te jura que ha visto a un chaval de 18 años brillar en un torneo de barrio, pero hay que cerrarlo ya sin informes.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Ficharlo a ciegas (-€220K)',
        summary: 'Se incorpora un joven de 18 años con OVR aleatorio (46–74).',
        cost: 220_000,
        immediate: {
          signYouthPlayer: { age: 18, minOvr: 46, maxOvr: 74, label: 'Chollo clandestino' },
        },
      },
      {
        id: 'b',
        label: 'Dejarlo pasar',
        summary: 'Sin coste ni riesgo (0).',
        immediate: { outcomeText: 'Has preferido no fichar sin informes técnicos.' },
      },
    ],
  },
  {
    id: 'dil_33_youth_tournament',
    number: 33,
    category: 'scouting_youth',
    title: 'Torneo Juvenil Internacional',
    bodyTemplate:
      'Invitan a tus jóvenes promesas (<23 años) a participar en un torneo amistoso de alto nivel técnico.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Pagar viaje (-€160K)',
        summary: 'Todos tus futbolistas <23 ganan +1 inmediato en una stat aleatoria.',
        cost: 160_000,
        immediate: {
          statBoostImmediate: { target: 'allUnder23', mode: 'random', amount: 1 },
          outcomeText: 'Experiencia internacional de oro: todos tus <23 suben +1 en una stat.',
        },
      },
      {
        id: 'b',
        label: 'No acudir',
        summary: 'Sin coste (0).',
        immediate: { outcomeText: 'Invitación declinada.' },
      },
    ],
  },
  {
    id: 'dil_34_official_camp',
    number: 34,
    category: 'scouting_youth',
    title: 'Campus Oficial de Fútbol',
    bodyTemplate:
      'Puedes abrir los campos anexos esta semana para organizar un campus infantil oficial del club.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Organizar campus',
        summary: '+€140K y +4 felicidad.',
        immediate: {
          budgetDelta: 140_000,
          happinessDelta: 4,
          outcomeText: 'Campus con plazas agotadas: +€140K y +4 felicidad.',
        },
      },
      {
        id: 'b',
        label: 'Reservar campos para el 1er equipo',
        summary: '+3% energía a los titulares.',
        immediate: {
          energyDelta: [{ target: 'starters', amount: 3 }],
          outcomeText: 'Recuperación tranquila para los titulares (+3% energía).',
        },
      },
    ],
  },
  {
    id: 'dil_35_rival_scout_stands',
    number: 35,
    category: 'scouting_youth',
    title: 'Ojeador Rival en la Grada',
    bodyTemplate:
      'Varios ojeadores importantes estarán hoy en el palco siguiendo de cerca a tu joven {youngName}.',
    conditions: { hasUnder23: true },
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Darle galones',
        summary: '{youngName} +5% rendimiento hoy y doble opción de progresión.',
        immediate: {
          tempEffects: [
            { kind: 'player_perf_pct', amount: 5, durationMatches: 1, targetPlayer: 'young' },
            { kind: 'bonus_progression', amount: 1, durationMatches: 1, targetPlayer: 'young' },
          ],
          outcomeText: '{youngName} sale a comerse el césped (+5% rendimiento y bonus progresión).',
        },
      },
      {
        id: 'b',
        label: 'Protegerle de la presión',
        summary: 'Sin cambios (0).',
        immediate: { outcomeText: 'Mantienes a {youngName} aislado de los focos.' },
      },
    ],
  },
  {
    id: 'dil_36_rival_dossier',
    number: 36,
    category: 'scouting_youth',
    title: 'Informe Confidencial sobre el Rival',
    bodyTemplate:
      'Un analista independiente te ofrece un dossier detallado sobre las debilidades a balón parado de {rivalName}.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Comprar informe (-€130K)',
        summary: '+3% rendimiento en el próximo partido.',
        cost: 130_000,
        immediate: {
          tempEffects: [{ kind: 'team_perf_pct', amount: 3, durationMatches: 1 }],
          outcomeText: 'Plan táctico afinado con el dossier (+3% rendimiento hoy).',
        },
      },
      {
        id: 'b',
        label: 'Confiar en tu cuerpo técnico',
        summary: 'Sin gasto (0).',
        immediate: { outcomeText: 'Confías en el análisis propio sin desembolso.' },
      },
    ],
  },
  {
    id: 'dil_37_free_prospect_trial',
    number: 37,
    category: 'scouting_youth',
    title: 'Promesa sin Equipo a Prueba',
    bodyTemplate:
      'Un agente ofrece a un futbolista libre de 20 años con buena proyección por una prima de fichaje reducida.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Firmarle contrato barato (-€140K)',
        summary: 'Incorpora un jugador de 20 años con 52–64 OVR.',
        cost: 140_000,
        immediate: {
          signYouthPlayer: { age: 20, minOvr: 52, maxOvr: 64, label: 'Promesa a prueba' },
        },
      },
      {
        id: 'b',
        label: 'Rechazar ofrecimiento',
        summary: 'Sin cambios (0).',
        immediate: { outcomeText: 'Has declinado incorporar al jugador a prueba.' },
      },
    ],
  },
  {
    id: 'dil_38_neighborhood_club_deal',
    number: 38,
    category: 'scouting_youth',
    title: 'Convenio con Club de Barrio',
    bodyTemplate:
      'Tu Director de Cantera propone firmar un convenio de captación con el club formativo más fuerte de la zona.',
    conditions: { requiresStaffRole: { role: 'youthDirector', minLevel: 1 } },
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Firmar convenio (-€150K)',
        summary: '+5 felicidad y sube +2 el OVR mínimo de tu próxima Prueba del Equipo B.',
        cost: 150_000,
        immediate: {
          happinessDelta: 5,
          nextYouthTrialOvrBonus: 2,
          outcomeText: 'Convenio sellado: +5 felicidad y +2 OVR mínimo en tu próxima Prueba del Equipo B.',
        },
      },
      {
        id: 'b',
        label: 'Rechazar convenio',
        summary: 'Sin gasto (0).',
        immediate: { outcomeText: 'Has pospuesto el convenio de cantera.' },
      },
    ],
  },

  // ==========================================================================
  // 6. MÉDICOS Y PREPARACIÓN FÍSICA (7 eventos: #39 - #45)
  // ==========================================================================
  {
    id: 'dil_39_cryotherapy',
    number: 39,
    category: 'medical_fitness',
    title: 'Clínica de Crioterapia Privada',
    bodyTemplate:
      'Una clínica deportiva ofrece una tarifa especial hoy para realizar una sesión grupal de crioterapia.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Contratarla (-€140K)',
        summary: '+8% energía a toda la plantilla.',
        cost: 140_000,
        immediate: {
          energyDelta: [{ target: 'all', amount: 8 }],
          outcomeText: 'Piernas nuevas: +8% energía para toda la plantilla.',
        },
      },
      {
        id: 'b',
        label: 'Sesión estándar',
        summary: '+2% energía a toda la plantilla.',
        immediate: {
          energyDelta: [{ target: 'all', amount: 2 }],
          outcomeText: 'Recuperación estándar (+2% energía).',
        },
      },
    ],
  },
  {
    id: 'dil_40_cold_outbreak',
    number: 40,
    category: 'medical_fitness',
    title: 'Plaga de Resfriado en el Vestuario',
    bodyTemplate:
      'Tres suplentes han amanecido con síntomas leves de resfriado y el médico advierte de posible contagio.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Protocolo médico estricto (-€90K)',
        summary: 'Evitas por completo el contagio.',
        cost: 90_000,
        immediate: {
          outcomeText: 'Aislamiento eficaz: ningún titular se ha contagiado.',
        },
      },
      {
        id: 'b',
        label: 'No gastar',
        summary: '50% prob. de que 2 titulares pierdan -8% energía hoy.',
        roll: {
          chance: 0.5,
          success: {
            outcomeText: '¡Suerte! El resfriado no afectó a ningún titular.',
          },
          failure: {
            energyDelta: [{ target: 'random2Starters', amount: -8 }],
            outcomeText: 'El virus se extendió: 2 titulares pierden -8% energía hoy.',
          },
        },
      },
    ],
  },
  {
    id: 'dil_41_guest_nutritionist',
    number: 41,
    category: 'medical_fitness',
    title: 'Nutricionista Deportivo Invitado',
    bodyTemplate:
      'Un especialista en nutrición de élite ofrece diseñar un menú personalizado de partido para el once.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Contratarlo (-€80K)',
        summary: '+4% energía al XI y -25% riesgo de lesión hoy.',
        cost: 80_000,
        immediate: {
          energyDelta: [{ target: 'starters', amount: 4 }],
          tempEffects: [{ kind: 'injury_risk_pct', amount: -25, durationMatches: 1 }],
          outcomeText: 'Preparación óptima: +4% energía al XI y -25% riesgo de lesión hoy.',
        },
      },
      {
        id: 'b',
        label: 'Dieta habitual',
        summary: 'Sin cambios (0).',
        immediate: { outcomeText: 'Se mantiene el menú habitual del club.' },
      },
    ],
  },
  {
    id: 'dil_42_risky_infiltration',
    number: 42,
    category: 'medical_fitness',
    title: 'Infiltración Arriesgada',
    bodyTemplate:
      '{injuredName} arrastra molestias (Tocado), pero pide infiltrarse para rendir al 100% en el encuentro de hoy.',
    conditions: { hasKnock: true },
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Infiltrarlo hoy',
        summary: 'Anula el -12% de Tocado hoy, pero sube al 55% su riesgo de recaída real.',
        immediate: {
          tempEffects: [
            { kind: 'infiltrated_knock', amount: 55, durationMatches: 1, targetPlayer: 'injured' },
          ],
          outcomeText: '{injuredName} jugará infiltrado sin penalización (-12% anulado), riesgo recaída 55%.',
        },
      },
      {
        id: 'b',
        label: 'Reservarlo',
        summary: 'Si descansa sin jugar hoy, sanará automáticamente.',
        immediate: {
          healKnockOnRest: true,
          outcomeText: 'Decisión prudente: si dejas a {injuredName} en el banquillo, volverá sano.',
        },
      },
    ],
  },
  {
    id: 'dil_43_warmup_strain',
    number: 43,
    category: 'medical_fitness',
    title: 'Sobrecarga en el Calentamiento',
    bodyTemplate:
      'Un titular habitual ha notado una ligera sobrecarga muscular en la víspera del partido.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Masaje intensivo (-€70K)',
        summary: 'Llega al partido sin pérdida de energía.',
        cost: 70_000,
        immediate: {
          energyDelta: [{ target: 'randomStarter', amount: 4 }],
          outcomeText: 'Fisioterapia exprés completada: el jugador llega en perfectas condiciones.',
        },
      },
      {
        id: 'b',
        label: 'Apretar los dientes',
        summary: 'Arranca hoy con -6% energía.',
        immediate: {
          energyDelta: [{ target: 'randomStarter', amount: -6 }],
          outcomeText: 'El futbolista aguanta, pero arranca con -6% energía.',
        },
      },
    ],
  },
  {
    id: 'dil_44_biomechanical_study',
    number: 44,
    category: 'medical_fitness',
    title: 'Estudio Biomecánico de Pisada',
    bodyTemplate:
      'Una universidad deportiva ofrece pagar al club a cambio de realizar pruebas biomecánicas de pisada a la plantilla.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Participar',
        summary: '+€80K y -15% riesgo de lesión hoy, -2% energía por las pruebas.',
        immediate: {
          budgetDelta: 80_000,
          energyDelta: [{ target: 'all', amount: -2 }],
          tempEffects: [{ kind: 'injury_risk_pct', amount: -15, durationMatches: 1 }],
          outcomeText: 'Acuerdo útil: +€80K, -15% riesgo de lesión hoy y -2% energía.',
        },
      },
      {
        id: 'b',
        label: 'Declinar',
        summary: 'Sin cambios (0).',
        immediate: { outcomeText: 'Has declinado participar en el estudio.' },
      },
    ],
  },
  {
    id: 'dil_45_rest_vs_double_session',
    number: 45,
    category: 'medical_fitness',
    title: 'Descanso Extra vs. Doble Sesión',
    bodyTemplate:
      'Tienes la tarde libre en el calendario de entrenamientos: toca elegir entre soltar piernas o apretar en la pizarra.',
    defaultOptionId: 'a',
    options: [
      {
        id: 'a',
        label: 'Día libre total',
        summary: '+6% energía a toda la plantilla, -1% rendimiento táctico hoy.',
        immediate: {
          energyDelta: [{ target: 'all', amount: 6 }],
          tempEffects: [{ kind: 'team_perf_pct', amount: -1, durationMatches: 1 }],
          outcomeText: 'Plantilla descansada (+6% energía), -1% chispa táctica hoy.',
        },
      },
      {
        id: 'b',
        label: 'Doble sesión táctica',
        summary: '+3% rendimiento hoy, -4% energía a toda la plantilla.',
        immediate: {
          energyDelta: [{ target: 'all', amount: -4 }],
          tempEffects: [{ kind: 'team_perf_pct', amount: 3, durationMatches: 1 }],
          outcomeText: 'Mecanismos pulidos (+3% rendimiento hoy), -4% energía grupal.',
        },
      },
    ],
  },

  // ==========================================================================
  // 7. ESTADIO E INFRAESTRUCTURA (7 eventos: #46 - #52)
  // ==========================================================================
  {
    id: 'dil_46_floodlight_failure',
    number: 46,
    category: 'stadium',
    title: 'Avería en una Torre de Focos',
    bodyTemplate:
      'Un fallo eléctrico deja a media potencia una de las torres de iluminación horas antes de jugar en casa.',
    conditions: { isHome: true },
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Reparación urgente (-€130K)',
        summary: 'Todo funciona perfecto y +2 felicidad.',
        cost: 130_000,
        immediate: {
          happinessDelta: 2,
          outcomeText: 'Focos reparados a tiempo (+2 felicidad).',
        },
      },
      {
        id: 'b',
        label: 'Solución provisional',
        summary: '-2% rendimiento local hoy y -4 felicidad.',
        immediate: {
          happinessDelta: -4,
          tempEffects: [{ kind: 'home_perf_pct', amount: -2, durationMatches: 1, homeOnly: true }],
          outcomeText: 'Iluminación deficiente: -2% rendimiento local hoy y -4 felicidad.',
        },
      },
    ],
  },
  {
    id: 'dil_47_stadium_concert',
    number: 47,
    category: 'stadium',
    title: 'Concierto Internacional en tu Estadio',
    bodyTemplate:
      'Una promotora quiere alquilar tu estadio para un gran concierto antes de tu próximo partido como local.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Alquilar el estadio',
        summary: '+€380K, pero el césped queda pesado (-3% ataque/pases en tu próximo partido en casa).',
        immediate: {
          budgetDelta: 380_000,
          tempEffects: [{ kind: 'home_atk_pas_pct', amount: -3, durationMatches: 1, homeOnly: true }],
          outcomeText: 'Gran ingreso (+€380K), aunque el césped acusará -3% ataque/pases en casa.',
        },
      },
      {
        id: 'b',
        label: 'Proteger el césped',
        summary: '+2% rendimiento en casa.',
        immediate: {
          tempEffects: [{ kind: 'home_perf_pct', amount: 2, durationMatches: 1, homeOnly: true }],
          outcomeText: 'Alfombra impecable: +2% rendimiento en tu próximo partido en casa.',
        },
      },
    ],
  },
  {
    id: 'dil_48_hybrid_turf',
    number: 48,
    category: 'stadium',
    title: 'Tratamiento de Césped Híbrido',
    bodyTemplate:
      'Los jardineros proponen aplicar un tratamiento especial de refuerzo y drenaje al terreno de juego.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Aplicar tratamiento (-€120K)',
        summary: '+2% rendimiento en tus próximos 2 partidos en casa y -20% riesgo de lesión hoy.',
        cost: 120_000,
        immediate: {
          tempEffects: [
            { kind: 'home_perf_pct', amount: 2, durationMatches: 2, homeOnly: true },
            { kind: 'injury_risk_pct', amount: -20, durationMatches: 1 },
          ],
          outcomeText: 'Césped de nivel Champions: +2% en 2 partidos en casa y -20% lesiones hoy.',
        },
      },
      {
        id: 'b',
        label: 'Mantenimiento estándar',
        summary: 'Sin gasto (0).',
        immediate: { outcomeText: 'Se mantiene el cuidado habitual del terreno de juego.' },
      },
    ],
  },
  {
    id: 'dil_49_stadium_bars',
    number: 49,
    category: 'stadium',
    title: 'Reforma de los Bares del Estadio',
    bodyTemplate:
      'Modernizar las barras y puntos de bebida del estadio agilizaría las colas y elevaría la recaudación de los días de partido.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Mejorar barras (-€150K)',
        summary: '+12% taquilla extra en tus próximos 3 partidos en casa.',
        cost: 150_000,
        immediate: {
          tempEffects: [{ kind: 'ticket_revenue_pct', amount: 12, durationMatches: 3, homeOnly: true }],
          outcomeText: 'Reforma completada: +12% recaudación en tus próximos 3 partidos en casa.',
        },
      },
      {
        id: 'b',
        label: 'Dejarlos igual',
        summary: 'Sin gasto (0).',
        immediate: { outcomeText: 'Has pospuesto la reforma de hostelería.' },
      },
    ],
  },
  {
    id: 'dil_50_torrential_rain',
    number: 50,
    category: 'stadium',
    title: 'Lluvia Torrencial Prevista',
    bodyTemplate:
      'La previsión anuncia un aguacero intenso justo antes del pitido inicial en tu estadio.',
    conditions: { isHome: true },
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Alquilar lonas y bombeo (-€80K)',
        summary: 'Campo en buen estado y aforo normal.',
        cost: 80_000,
        immediate: {
          outcomeText: 'Drenaje impecable: el partido se disputa con normalidad y sin bajas en grada.',
        },
      },
      {
        id: 'b',
        label: 'Jugar en barrizal',
        summary: '-10% asistencia hoy y partido más físico (+15% tarjetas).',
        immediate: {
          tempEffects: [
            { kind: 'attendance_pct', amount: -10, durationMatches: 1, homeOnly: true },
            { kind: 'card_risk_pct', amount: 15, durationMatches: 1 },
          ],
          outcomeText: 'Césped encharcado: -10% asistencia hoy y duelo muy físico.',
        },
      },
    ],
  },
  {
    id: 'dil_51_safety_inspection',
    number: 51,
    category: 'stadium',
    title: 'Inspección de Seguridad en Gradas',
    bodyTemplate:
      'Los inspectores municipales exigen reforzar varias barandillas en el fondo norte antes de abrir al 100%.',
    conditions: { isHome: true },
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Reforma inmediata (-€110K)',
        summary: '100% del aforo disponible sin restricciones.',
        cost: 110_000,
        immediate: {
          outcomeText: 'Barandillas certificadas: estadio operativo al 100% de aforo.',
        },
      },
      {
        id: 'b',
        label: 'Aplazar obra',
        summary: '-15% aforo en tu próximo partido en casa.',
        immediate: {
          tempEffects: [{ kind: 'attendance_pct', amount: -15, durationMatches: 1, homeOnly: true }],
          outcomeText: 'Sector acordonado: -15% asistencia en tu próximo partido como local.',
        },
      },
    ],
  },
  {
    id: 'dil_52_vip_boxes',
    number: 52,
    category: 'stadium',
    title: 'Zona VIP Corporativa',
    bodyTemplate:
      'Varias empresas de la ciudad piden habilitar palcos VIP temporales para el partido de hoy en tu estadio.',
    conditions: { isHome: true },
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Habilitar zona VIP (-€70K)',
        summary: '+€210K de ingreso en el partido (+€140K netos).',
        cost: 70_000,
        immediate: {
          budgetDelta: 210_000,
          outcomeText: 'Palcos vendidos al completo: +€210K brutos (+€140K netos).',
        },
      },
      {
        id: 'b',
        label: 'Mantener localidades normales',
        summary: '+3 felicidad de la afición.',
        immediate: {
          happinessDelta: 3,
          outcomeText: 'La grada agradece priorizar a los socios (+3 felicidad).',
        },
      },
    ],
  },

  // ==========================================================================
  // 8. FEDERACIÓN, ARBITRAJE Y VIAJES (6 eventos: #53 - #58)
  // ==========================================================================
  {
    id: 'dil_53_air_strike_travel',
    number: 53,
    category: 'federation_travel',
    title: 'Huelga de Controladores / Viaje Largo',
    bodyTemplate:
      'Una huelga aérea complica el desplazamiento para vuestro partido como visitante ante {rivalName}.',
    conditions: { isAway: true },
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Fletar vuelo chárter (-€140K)',
        summary: 'El equipo llega sin fatiga al partido.',
        cost: 140_000,
        immediate: {
          outcomeText: 'Desplazamiento impecable en chárter: 0 fatiga en el grupo.',
        },
      },
      {
        id: 'b',
        label: 'Viajar en autobús',
        summary: '-5% energía a toda la plantilla hoy.',
        immediate: {
          energyDelta: [{ target: 'all', amount: -5 }],
          outcomeText: 'Paliza de carretera: -5% energía a toda la plantilla.',
        },
      },
    ],
  },
  {
    id: 'dil_54_strict_referee',
    number: 54,
    category: 'federation_travel',
    title: 'Árbitro Riguroso Designado',
    bodyTemplate:
      'El comité designa para hoy al colegiado más tarjetero del campeonato.',
    defaultOptionId: 'a',
    options: [
      {
        id: 'a',
        label: 'Charla de temple',
        summary: '-35% probabilidad de tarjetas hoy, -1% intensidad defensiva.',
        immediate: {
          tempEffects: [
            { kind: 'card_risk_pct', amount: -35, durationMatches: 1 },
            { kind: 'def_perf_pct', amount: -1, durationMatches: 1 },
          ],
          outcomeText: 'Cabeza fría: -35% riesgo de tarjetas hoy (-1% DEF).',
        },
      },
      {
        id: 'b',
        label: 'Intensidad habitual',
        summary: 'Riesgo normal de tarjetas, +2% DEF hoy.',
        immediate: {
          tempEffects: [{ kind: 'def_perf_pct', amount: 2, durationMatches: 1 }],
          outcomeText: 'Sin concesiones atrás (+2% DEF hoy).',
        },
      },
    ],
  },
  {
    id: 'dil_55_municipal_grant',
    number: 55,
    category: 'federation_travel',
    title: 'Subvención Municipal al Deporte',
    bodyTemplate:
      'El ayuntamiento aprueba una partida extraordinaria de ayudas para los clubes deportivos de la ciudad.',
    defaultOptionId: 'a',
    options: [
      {
        id: 'a',
        label: 'Ingresar a caja',
        summary: '+€200K directos al presupuesto.',
        immediate: {
          budgetDelta: 200_000,
          outcomeText: 'Subvención ingresada íntegramente (+€200K).',
        },
      },
      {
        id: 'b',
        label: 'Destinar parte a afición/peñas',
        summary: '+€70K y +9 felicidad.',
        immediate: {
          budgetDelta: 70_000,
          happinessDelta: 9,
          outcomeText: 'Gran gesto social: +€70K a caja y +9 felicidad.',
        },
      },
    ],
  },
  {
    id: 'dil_56_federation_fee_error',
    number: 56,
    category: 'federation_travel',
    title: 'Error Administrativo de la Federación',
    bodyTemplate:
      'La federación os reclama una tasa administrativa dudosa de €120K por trámites de licencias.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Recurrir con abogados (-€40K)',
        summary: '70% ganas y pagas €0; 30% pierdes y abonas los €120K.',
        cost: 40_000,
        roll: {
          chance: 0.7,
          success: {
            outcomeText: '¡Recurso ganado! La federación retira la reclamación (ahorras €80K).',
          },
          failure: {
            budgetDelta: -120_000,
            outcomeText: 'Recurso desestimado: toca abonar los €120K de la tasa.',
          },
        },
      },
      {
        id: 'b',
        label: 'Pagar y zanjar (-€120K)',
        summary: 'Cierras el expediente sin riesgo.',
        cost: 120_000,
        immediate: {
          outcomeText: 'Tasa abonada (-€120K). Expediente cerrado sin sobresaltos.',
        },
      },
    ],
  },
  {
    id: 'dil_57_luxury_away_hotel',
    number: 57,
    category: 'federation_travel',
    title: 'Hotel de Concentración de Lujo',
    bodyTemplate:
      'Un hotel 5 estrellas cercano al estadio de {rivalName} ofrece alojar al equipo en la previa del choque fuera de casa.',
    conditions: { isAway: true },
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Hotel 5 estrellas (-€110K)',
        summary: '+4% energía y +2% rendimiento fuera hoy.',
        cost: 110_000,
        immediate: {
          energyDelta: [{ target: 'all', amount: 4 }],
          tempEffects: [{ kind: 'away_perf_pct', amount: 2, durationMatches: 1, awayOnly: true }],
          outcomeText: 'Descanso de lujo: +4% energía y +2% rendimiento visitante hoy.',
        },
      },
      {
        id: 'b',
        label: 'Hotel estándar',
        summary: 'Sin coste extra (0).',
        immediate: { outcomeText: 'Alojamiento estándar sin gastos extra.' },
      },
    ],
  },
  {
    id: 'dil_58_league_gala',
    number: 58,
    category: 'federation_travel',
    title: 'Invitación a Gala de la Liga',
    bodyTemplate:
      'La organización de la liga invita a una representación de tu club a la gala oficial de patrocinadores.',
    defaultOptionId: 'b',
    options: [
      {
        id: 'a',
        label: 'Acudir con escudo y representante',
        summary: '+€100K y +4 felicidad.',
        immediate: {
          budgetDelta: 100_000,
          happinessDelta: 4,
          outcomeText: 'Gran presencia institucional: +€100K y +4 felicidad.',
        },
      },
      {
        id: 'b',
        label: 'Excusar asistencia por entreno',
        summary: '+2% energía a toda la plantilla.',
        immediate: {
          energyDelta: [{ target: 'all', amount: 2 }],
          outcomeText: 'Jornada tranquila centrada en el verde (+2% energía).',
        },
      },
    ],
  },
] as const;

export const DILEMMA_MAP: Readonly<Record<string, DilemmaDefinition>> = Object.fromEntries(
  DILEMMAS_CATALOG.map((d) => [d.id, d])
);
