import type {
  Club,
  ClubCrestConfig,
  CrestAccentColor,
  CrestCrown,
  CrestEmblem,
  CrestFrame,
  CrestPattern,
  CrestShape,
  CrestStars,
  CrestTextBanner,
} from '../types/game';

export const CREST_SHAPES: readonly { id: CrestShape; label: string; pointedBottom?: boolean }[] = [
  { id: 'classic', label: 'Clásico' },
  { id: 'spanish', label: 'Español' },
  { id: 'baroque', label: 'Barroco' },
  { id: 'english', label: 'Inglés' },
  { id: 'medallion', label: 'Medallón' },
  { id: 'italian', label: 'Italiano' },
  { id: 'hexagon', label: 'Hexágono' },
  { id: 'diamond', label: 'Diamante', pointedBottom: true },
  { id: 'banner', label: 'Estandarte' },
  { id: 'gothic', label: 'Gótico' },
  { id: 'winged', label: 'Alado' },
  { id: 'octagon', label: 'Octógono' },
  { id: 'eagle', label: 'Águila' },
  { id: 'modern', label: 'Moderno', pointedBottom: true },
  { id: 'laurel_medallion', label: 'Laureado' },
  { id: 'french', label: 'Francés' },
  { id: 'nordic', label: 'Nórdico', pointedBottom: true },
  { id: 'south_american', label: 'Sudamericano' },
  { id: 'vertex', label: 'Vértice' },
  { id: 'ribbon_shield', label: 'Cinta' },
] as const;

export const CREST_PATTERNS: readonly { id: CrestPattern; label: string }[] = [
  { id: 'solid', label: 'Liso' },
  { id: 'half_v', label: 'Mitad V' },
  { id: 'half_h', label: 'Mitad H' },
  { id: 'stripes', label: 'Bastones' },
  { id: 'pinstripes', label: 'Rayas Finas' },
  { id: 'hoops', label: 'Franjas H' },
  { id: 'sash', label: 'Banda Diag' },
  { id: 'sash_inv', label: 'Banda Inv' },
  { id: 'cross', label: 'Cruz' },
  { id: 'nordic_cross', label: 'Nórdica' },
  { id: 'saltire', label: 'Aspa X' },
  { id: 'quarters', label: 'Cuadrantes' },
  { id: 'checker', label: 'Ajedrez' },
  { id: 'chevron', label: 'Chevrón' },
  { id: 'double_chevron', label: 'Doble V' },
  { id: 'center_bar', label: 'Barra Central' },
  { id: 'thirds_h', label: 'Tercios H' },
  { id: 'rays', label: 'Rayos' },
  { id: 'diamonds', label: 'Rombos' },
  { id: 'chief_stripes', label: 'Jefe + Rayas' },
] as const;

export const CREST_ACCENT_OPTIONS: readonly {
  id: CrestAccentColor;
  label: string;
  hex: string | null;
}[] = [
  { id: 'gold', label: 'Oro', hex: '#D4AF37' },
  { id: 'silver', label: 'Plata', hex: '#F1F5F9' },
  { id: 'black', label: 'Negro', hex: '#14201A' },
  { id: 'bronze', label: 'Bronce', hex: '#CD7F32' },
  { id: 'secondary', label: 'Secundario', hex: null },
] as const;

export const CREST_CROWNS: readonly { id: CrestCrown; label: string }[] = [
  { id: 'none', label: 'Ninguna' },
  { id: 'royal', label: 'Real' },
  { id: 'mural', label: 'Mural' },
  { id: 'modern', label: 'Moderna' },
] as const;

export const CREST_FRAMES: readonly { id: CrestFrame; label: string }[] = [
  { id: 'none', label: 'Ninguno' },
  { id: 'laurel', label: 'Laurel' },
  { id: 'wings', label: 'Alas' },
] as const;

export const CREST_TEXT_BANNERS: readonly { id: CrestTextBanner; label: string }[] = [
  { id: 'horizontal', label: 'Banda H' },
  { id: 'ribbon', label: 'Cinta' },
  { id: 'diagonal', label: 'Diagonal' },
  { id: 'capsule', label: 'Cápsula' },
  { id: 'top_chief', label: 'Jefe Top' },
  { id: 'none', label: 'Sin Banda' },
] as const;

export const CREST_EMBLEMS: readonly { id: CrestEmblem; label: string }[] = [
  { id: 'none', label: 'Ninguno' },
  { id: 'ball', label: 'Balón' },
  { id: 'tower', label: 'Torre' },
  { id: 'bolt', label: 'Rayo' },
  { id: 'lion', label: 'León' },
  { id: 'eagle', label: 'Águila' },
  { id: 'anchor', label: 'Ancla' },
  { id: 'flame', label: 'Llama' },
  { id: 'sun', label: 'Sol' },
] as const;

export const CLUB_COLOR_PALETTE: readonly { hex: string; label: string }[] = [
  { hex: '#15803D', label: 'Verde Estadio' },
  { hex: '#65A30D', label: 'Verde Lima' },
  { hex: '#B91C1C', label: 'Rojo Carmesí' },
  { hex: '#7F1D1D', label: 'Granate' },
  { hex: '#1D4ED8', label: 'Azul Real' },
  { hex: '#1E3A8A', label: 'Azul Marino' },
  { hex: '#0284C7', label: 'Celeste' },
  { hex: '#EAB308', label: 'Amarillo Oro' },
  { hex: '#EA580C', label: 'Naranja' },
  { hex: '#7E22CE', label: 'Morado' },
  { hex: '#111827', label: 'Negro Carbón' },
  { hex: '#F8FAFC', label: 'Blanco Nieve' },
  { hex: '#0F766E', label: 'Turquesa' },
  { hex: '#DB2777', label: 'Rosa' },
  { hex: '#B45309', label: 'Dorado' },
  { hex: '#94A3B8', label: 'Gris Plata' },
] as const;

export const DEFAULT_CREST_SHAPE: CrestShape = 'classic';
export const DEFAULT_CREST_PATTERN: CrestPattern = 'solid';

export const DEFAULT_CLUB_CREST_CONFIG: ClubCrestConfig = {
  shape: DEFAULT_CREST_SHAPE,
  pattern: DEFAULT_CREST_PATTERN,
  accentColor: 'gold',
  stars: 0,
  crown: 'none',
  frame: 'none',
  doubleBorder: true,
  textBanner: 'horizontal',
  emblem: 'none',
};

const VALID_SHAPES = new Set<string>(CREST_SHAPES.map((s) => s.id));
const VALID_PATTERNS = new Set<string>(CREST_PATTERNS.map((p) => p.id));
const VALID_ACCENTS = new Set<string>(CREST_ACCENT_OPTIONS.map((a) => a.id));
const VALID_CROWNS = new Set<string>(CREST_CROWNS.map((c) => c.id));
const VALID_FRAMES = new Set<string>(CREST_FRAMES.map((f) => f.id));
const VALID_BANNERS = new Set<string>(CREST_TEXT_BANNERS.map((b) => b.id));
const VALID_EMBLEMS = new Set<string>(CREST_EMBLEMS.map((e) => e.id));

const LEGACY_SHAPE_MAP: Record<string, CrestShape> = {
  circle: 'medallion',
  oval: 'italian',
};

const LEGACY_PATTERN_MAP: Record<string, CrestPattern> = {
  'half-v': 'half_v',
  'half-h': 'half_h',
  diagonal: 'sash',
  checkered: 'checker',
};

export function normalizeCrestShape(value: unknown): CrestShape {
  if (typeof value !== 'string') return DEFAULT_CREST_SHAPE;
  if (VALID_SHAPES.has(value)) return value as CrestShape;
  if (value in LEGACY_SHAPE_MAP) return LEGACY_SHAPE_MAP[value];
  return DEFAULT_CREST_SHAPE;
}

export function normalizeCrestPattern(value: unknown): CrestPattern {
  if (typeof value !== 'string') return DEFAULT_CREST_PATTERN;
  if (VALID_PATTERNS.has(value)) return value as CrestPattern;
  if (value in LEGACY_PATTERN_MAP) return LEGACY_PATTERN_MAP[value];
  return DEFAULT_CREST_PATTERN;
}

export function isValidCrestShape(value: unknown): value is CrestShape {
  return typeof value === 'string' && VALID_SHAPES.has(value);
}

export function isValidCrestPattern(value: unknown): value is CrestPattern {
  return typeof value === 'string' && VALID_PATTERNS.has(value);
}

export function isValidCrestAccentColor(value: unknown): value is CrestAccentColor {
  return typeof value === 'string' && VALID_ACCENTS.has(value);
}

export function isValidCrestStars(value: unknown): value is CrestStars {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 5;
}

export function isValidCrestCrown(value: unknown): value is CrestCrown {
  return typeof value === 'string' && VALID_CROWNS.has(value);
}

export function isValidCrestFrame(value: unknown): value is CrestFrame {
  return typeof value === 'string' && VALID_FRAMES.has(value);
}

export function isValidCrestTextBanner(value: unknown): value is CrestTextBanner {
  return typeof value === 'string' && VALID_BANNERS.has(value);
}

export function isValidCrestEmblem(value: unknown): value is CrestEmblem {
  return typeof value === 'string' && VALID_EMBLEMS.has(value);
}

export function resolveAccentHex(accentColor: CrestAccentColor, secondaryColor: string): string {
  switch (accentColor) {
    case 'gold':
      return '#D4AF37';
    case 'silver':
      return '#F1F5F9';
    case 'black':
      return '#14201A';
    case 'bronze':
      return '#CD7F32';
    case 'secondary':
      return secondaryColor || '#FDE047';
  }
}

export function sanitizeClubCrestConfig(
  raw?: Partial<ClubCrestConfig> | null,
  legacyShape?: unknown,
  legacyPattern?: unknown
): ClubCrestConfig {
  const src = raw ?? {};
  const shape =
    src.shape !== undefined
      ? normalizeCrestShape(src.shape)
      : normalizeCrestShape(legacyShape);
  const pattern =
    src.pattern !== undefined
      ? normalizeCrestPattern(src.pattern)
      : normalizeCrestPattern(legacyPattern);
  const accentColor = isValidCrestAccentColor(src.accentColor)
    ? src.accentColor
    : DEFAULT_CLUB_CREST_CONFIG.accentColor;
  const stars = isValidCrestStars(src.stars)
    ? src.stars
    : DEFAULT_CLUB_CREST_CONFIG.stars;
  const crown = isValidCrestCrown(src.crown)
    ? src.crown
    : DEFAULT_CLUB_CREST_CONFIG.crown;
  const frame = isValidCrestFrame(src.frame)
    ? src.frame
    : DEFAULT_CLUB_CREST_CONFIG.frame;
  const doubleBorder =
    typeof src.doubleBorder === 'boolean'
      ? src.doubleBorder
      : DEFAULT_CLUB_CREST_CONFIG.doubleBorder;
  const textBanner = isValidCrestTextBanner(src.textBanner)
    ? src.textBanner
    : DEFAULT_CLUB_CREST_CONFIG.textBanner;
  const emblem = isValidCrestEmblem(src.emblem)
    ? src.emblem
    : DEFAULT_CLUB_CREST_CONFIG.emblem;

  return {
    shape,
    pattern,
    accentColor,
    stars,
    crown,
    frame,
    doubleBorder,
    textBanner,
    emblem,
  };
}

export function resolveClubCrestConfig(
  club?: Pick<Club, 'crest' | 'crestShape' | 'crestPattern'> | null
): ClubCrestConfig {
  if (!club) return { ...DEFAULT_CLUB_CREST_CONFIG };
  return sanitizeClubCrestConfig(club.crest, club.crestShape, club.crestPattern);
}

export function isClubCrestConfigEqual(a: ClubCrestConfig, b: ClubCrestConfig): boolean {
  return (
    a.shape === b.shape &&
    a.pattern === b.pattern &&
    a.accentColor === b.accentColor &&
    a.stars === b.stars &&
    a.crown === b.crown &&
    a.frame === b.frame &&
    a.doubleBorder === b.doubleBorder &&
    a.textBanner === b.textBanner &&
    a.emblem === b.emblem
  );
}

/**
 * Generates an aesthetically balanced random club crest (colors + modular details),
 * avoiding visual clutter (e.g. never stacking 5 stars + wings + crown + busy pattern all at once).
 */
export function buildBalancedRandomCrest(rng: () => number = Math.random): {
  primaryColor: string;
  secondaryColor: string;
  crest: ClubCrestConfig;
} {
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)];

  const darkOrRichColors = CLUB_COLOR_PALETTE.filter(
    (c) => c.hex !== '#F8FAFC' && c.hex !== '#94A3B8' && c.hex !== '#EAB308'
  );
  const brightContrastColors = [
    '#F8FAFC',
    '#EAB308',
    '#94A3B8',
    '#0284C7',
    '#65A30D',
    '#EA580C',
  ];

  const primaryColor = pick(darkOrRichColors).hex;
  let secondaryColor = pick(brightContrastColors);
  if (secondaryColor.toLowerCase() === primaryColor.toLowerCase()) {
    secondaryColor = '#F8FAFC';
  }

  const shape = pick(CREST_SHAPES).id;
  const pattern = pick(CREST_PATTERNS).id;
  const accentColor = pick<CrestAccentColor>(['gold', 'silver', 'gold', 'secondary', 'bronze', 'black']);
  const textBanner = pick<CrestTextBanner>([
    'horizontal',
    'ribbon',
    'diagonal',
    'capsule',
    'top_chief',
    'none',
  ]);

  // Tasteful ornament budget: at most 1-2 ornaments so crests look like authentic clubs
  const rollOrnament = rng();
  let crown: CrestCrown = 'none';
  let stars: CrestStars = 0;
  let frame: CrestFrame = 'none';
  let emblem: CrestEmblem = 'none';

  if (rollOrnament < 0.32) {
    crown = pick<CrestCrown>(['royal', 'mural', 'modern']);
    if (rng() < 0.35) stars = 1;
  } else if (rollOrnament < 0.68) {
    stars = pick<CrestStars>([1, 2, 3]);
    if (shape !== 'laurel_medallion' && shape !== 'winged' && rng() < 0.35) {
      frame = pick<CrestFrame>(['laurel', 'wings']);
    }
  } else if (shape !== 'laurel_medallion' && shape !== 'winged' && rng() < 0.4) {
    frame = pick<CrestFrame>(['laurel', 'wings']);
  }

  if (rng() < 0.55) {
    emblem = pick<CrestEmblem>(['ball', 'tower', 'bolt', 'lion', 'eagle', 'anchor', 'flame', 'sun']);
  }

  return {
    primaryColor,
    secondaryColor,
    crest: {
      shape,
      pattern,
      accentColor,
      stars,
      crown,
      frame,
      doubleBorder: rng() > 0.2,
      textBanner,
      emblem,
    },
  };
}

/**
 * The 8 canonical reference club crests from Resultados.jpg (for visual QA & showcase).
 */
export const REFERENCE_CREST_PRESETS: readonly {
  shortName: string;
  clubName: string;
  primaryColor: string;
  secondaryColor: string;
  crest: ClubCrestConfig;
}[] = [
  {
    shortName: 'RBB',
    clubName: 'Real Betis Barrio',
    primaryColor: '#15803D',
    secondaryColor: '#F8FAFC',
    crest: {
      shape: 'classic',
      pattern: 'stripes',
      accentColor: 'gold',
      stars: 1,
      crown: 'royal',
      frame: 'none',
      doubleBorder: true,
      textBanner: 'ribbon',
      emblem: 'none',
    },
  },
  {
    shortName: 'SOL',
    clubName: 'Deportivo Sol',
    primaryColor: '#1E3A8A',
    secondaryColor: '#991B1B',
    crest: {
      shape: 'spanish',
      pattern: 'chief_stripes',
      accentColor: 'gold',
      stars: 0,
      crown: 'none',
      frame: 'none',
      doubleBorder: true,
      textBanner: 'top_chief',
      emblem: 'ball',
    },
  },
  {
    shortName: 'NOR',
    clubName: 'Atlético Norte',
    primaryColor: '#111827',
    secondaryColor: '#EAB308',
    crest: {
      shape: 'octagon',
      pattern: 'checker',
      accentColor: 'gold',
      stars: 3,
      crown: 'none',
      frame: 'none',
      doubleBorder: true,
      textBanner: 'capsule',
      emblem: 'none',
    },
  },
  {
    shortName: 'COR',
    clubName: 'Sporting Corona',
    primaryColor: '#1D4ED8',
    secondaryColor: '#F8FAFC',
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
  },
  {
    shortName: 'EST',
    clubName: 'Estrella Clásica',
    primaryColor: '#7F1D1D',
    secondaryColor: '#38BDF8',
    crest: {
      shape: 'classic',
      pattern: 'quarters',
      accentColor: 'gold',
      stars: 0,
      crown: 'mural',
      frame: 'none',
      doubleBorder: false,
      textBanner: 'horizontal',
      emblem: 'none',
    },
  },
  {
    shortName: 'REY',
    clubName: 'Real Rayo',
    primaryColor: '#EAB308',
    secondaryColor: '#F8FAFC',
    crest: {
      shape: 'italian',
      pattern: 'rays',
      accentColor: 'gold',
      stars: 0,
      crown: 'modern',
      frame: 'none',
      doubleBorder: true,
      textBanner: 'diagonal',
      emblem: 'sun',
    },
  },
  {
    shortName: 'MAR',
    clubName: 'Unión Marítima',
    primaryColor: '#1E3A8A',
    secondaryColor: '#0284C7',
    crest: {
      shape: 'nordic',
      pattern: 'nordic_cross',
      accentColor: 'secondary',
      stars: 0,
      crown: 'none',
      frame: 'none',
      doubleBorder: true,
      textBanner: 'top_chief',
      emblem: 'anchor',
    },
  },
  {
    shortName: 'FOR',
    clubName: 'Fortaleza FC',
    primaryColor: '#B91C1C',
    secondaryColor: '#111827',
    crest: {
      shape: 'hexagon',
      pattern: 'chevron',
      accentColor: 'gold',
      stars: 4,
      crown: 'none',
      frame: 'none',
      doubleBorder: true,
      textBanner: 'none',
      emblem: 'bolt',
    },
  },
] as const;
