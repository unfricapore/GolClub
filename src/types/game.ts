export type PositionLine = 'POR' | 'DEF' | 'MED' | 'DEL';
export type Position =
  | 'POR'
  | 'DFC'
  | 'LI'
  | 'LD'
  | 'MCD'
  | 'MC'
  | 'MCO'
  | 'MI'
  | 'MD'
  | 'EI'
  | 'ED'
  | 'DC';
export type PlayerTier = 'bronze' | 'silver' | 'gold' | 'diamond';
export type FormationId = '4-4-2' | '4-3-3' | '3-5-2' | '5-3-2' | '4-2-3-1';
export type Mentality = 'defensive' | 'balanced' | 'offensive';
export type TicketPriceLevel = 'low' | 'normal' | 'high' | 'abusive';
export type MinigameType = 'regate' | 'ataque' | 'defensa' | 'pases' | 'porteria';
export type LeagueStatus = 'lobby' | 'active' | 'offseason';
export type LeagueGameMode = 'classic' | 'arcade';
export type MatchVisualMode = '2d' | '25d';
export type LeagueStructure = 'draft' | 'divisions';
export type DivisionSize = 10 | 12;
export type HumanStartDivision = 'first' | 'second';
export type ClubDivision = 1 | 2;
export type SeasonSlotType = 'league' | 'cup' | 'europe';
export type ArcadeRoundPhase = 'prep' | 'live' | 'idle';

export interface SeasonSlot {
  index: number;
  type: SeasonSlotType;
  roundNumber: number;
  label: string;
  scheduledAt?: number;
}
export type CrestShape =
  | 'classic'
  | 'spanish'
  | 'baroque'
  | 'english'
  | 'medallion'
  | 'italian'
  | 'hexagon'
  | 'diamond'
  | 'banner'
  | 'gothic'
  | 'winged'
  | 'octagon'
  | 'eagle'
  | 'modern'
  | 'laurel_medallion'
  | 'french'
  | 'nordic'
  | 'south_american'
  | 'vertex'
  | 'ribbon_shield';

export type CrestPattern =
  | 'solid'
  | 'half_v'
  | 'half_h'
  | 'stripes'
  | 'pinstripes'
  | 'hoops'
  | 'sash'
  | 'sash_inv'
  | 'cross'
  | 'nordic_cross'
  | 'saltire'
  | 'quarters'
  | 'checker'
  | 'chevron'
  | 'double_chevron'
  | 'center_bar'
  | 'thirds_h'
  | 'rays'
  | 'diamonds'
  | 'chief_stripes';

export type CrestAccentColor = 'gold' | 'silver' | 'black' | 'bronze' | 'secondary';
export type CrestStars = 0 | 1 | 2 | 3 | 4 | 5;
export type CrestCrown = 'none' | 'royal' | 'mural' | 'modern';
export type CrestFrame = 'none' | 'laurel' | 'wings';
export type CrestTextBanner = 'horizontal' | 'ribbon' | 'diagonal' | 'capsule' | 'top_chief' | 'none';
export type CrestEmblem =
  | 'none'
  | 'ball'
  | 'tower'
  | 'bolt'
  | 'lion'
  | 'eagle'
  | 'anchor'
  | 'flame'
  | 'sun';

export interface ClubCrestConfig {
  shape: CrestShape;
  pattern: CrestPattern;
  accentColor: CrestAccentColor;
  stars: CrestStars;
  crown: CrestCrown;
  frame: CrestFrame;
  doubleBorder: boolean;
  textBanner: CrestTextBanner;
  emblem: CrestEmblem;
}
export type TabId = 'dashboard' | 'league' | 'stadium' | 'club' | 'squad' | 'training' | 'market';
export type CountryCode =
  | 'ES'
  | 'AR'
  | 'BR'
  | 'PT'
  | 'FR'
  | 'IT'
  | 'DE'
  | 'EN'
  | 'NL'
  | 'CO'
  | 'UY'
  | 'MX'
  | 'CL'
  | 'HR'
  | 'BE'
  | 'MA'
  | 'SE'
  | 'DK'
  | 'JP'
  | 'US'
  | 'NG'
  | 'SN'
  | 'PL'
  | 'CH';

export interface PlayerStats {
  atk: number; // Ataque (1-99)
  def: number; // Defensa (1-99)
  gk: number;  // Portería (1-99)
  pas: number; // Pases (1-99)
  dri: number; // Regate (1-99)
}

export type StatKey = keyof PlayerStats;

export type PlayerProgressionSource = 'match' | 'training' | 'age' | 'consumable' | 'dilemma';
export type PlayerHealthStatus = 'healthy' | 'knock' | 'injured';
export type SuspensionReason = 'red_direct' | 'double_yellow' | 'yellow_accumulation';

export interface PlayerProgressionEvent {
  season: number;
  round: number; // 0 for season-end aging
  source: PlayerProgressionSource;
  statKey: keyof PlayerStats;
  delta: number;
  ovrBefore: number;
  ovrAfter: number;
  matchRating?: number;
}

export interface PlayerProgression {
  baseOvr: number;
  statDeltas: PlayerStats;
  events: PlayerProgressionEvent[];
}

export interface Player {
  id: string;
  ownerClubId: string | null;
  name: string;
  nationality: CountryCode;
  age: number;
  position: Position;
  avatarSeed: string;
  stats: PlayerStats;
  ovr: number;
  tier: PlayerTier;
  marketValue: number;
  seasonSalary: number;
  stamina: number; // 0-100
  isForSale: boolean;
  cpuOfferAmount: number | null;
  progression?: PlayerProgression;
  // Medical & disciplinary status (compact optional fields for retrocompatibility)
  healthStatus?: PlayerHealthStatus; // default 'healthy'
  injuryType?: string; // e.g. 'Esguince de tobillo'
  injuryRoundsRemaining?: number; // 0 when healthy/knock, >= 1 when injured
  yellowCardsSeason?: number; // 0..4 (resets to 0 upon 5th yellow -> 1-round suspension)
  suspensionRoundsRemaining?: number; // 0 when available, >= 1 when suspended
  suspensionReason?: SuspensionReason;
  /** True when the veteran has announced this is their final season before retiring. */
  retiringAfterSeason?: boolean;
  /** True when this player is the club's untradeable Franchise Star ("Jugador Insignia"). */
  isFranchisePlayer?: boolean;
  /** True when this player is currently under a protected 1-season Draft Rookie contract (50% salary, untradeable). */
  isRookie?: boolean;
  /** Seasons remaining on Rookie protection (1 when drafted; decrements to 0 at next offseason). */
  rookieSeasonsLeft?: number;
  /** Global pick number (#1, #2, ...) if drafted in an end-of-season Draft. */
  draftPickNumber?: number;
}

export type PackType = 'basic' | 'elite' | 'legendary' | 'franchise';

export type PackSource = 'franchise_start' | 'season_champion' | 'season_podium';

export interface PendingPack {
  id: string;
  type: PackType;
  source: PackSource;
  season: number;
  label: string;
  createdAt: number;
}

export type ConsumableRarity = 'bronze' | 'silver' | 'gold' | 'diamond';

export type ConsumableCategory =
  | 'performance'
  | 'energy_single'
  | 'energy_squad'
  | 'medical'
  | 'discipline'
  | 'position'
  | 'special';

export type ConsumableResultContext = 'loss' | 'draw' | 'win_bot' | 'win_human';

export type ConsumableDefId =
  | 'perf_stat_bronze'
  | 'ene1_bronze'
  | 'med_knock_bronze'
  | 'disc_yellows_bronze'
  | 'pos_role_1p_bronze'
  | 'perf_ovr_silver'
  | 'ene1_silver'
  | 'enesq_silver'
  | 'med_physio_silver'
  | 'disc_appeal_silver'
  | 'pos_role_3p_silver'
  | 'spec_tactic_silver'
  | 'perf_perm_stat_gold'
  | 'ene1_gold'
  | 'enesq_gold'
  | 'med_specialist_gold'
  | 'disc_partial_pardon_gold'
  | 'spec_double_prog_gold'
  | 'perf_perm_ovr_diamond'
  | 'enesq_full_diamond'
  | 'med_miracle_diamond'
  | 'disc_full_pardon_diamond'
  | 'pos_perm_diamond';

export interface ConsumableItem {
  id: string;
  defId: ConsumableDefId;
  rarity: ConsumableRarity;
  category: ConsumableCategory;
  targetStat?: StatKey;
  createdMatchday?: number;
}

export interface PendingConsumablePack {
  id: string;
  season: number;
  matchday: number;
  resultContext: ConsumableResultContext;
  revealedChoices?: ConsumableItem[];
}

export type ActivePlayerConsumableEffect = {
  id: string;
  defId: ConsumableDefId;
  kind: 'stat_boost' | 'ovr_boost' | 'role_fit' | 'double_progression';
  playerId: string;
  targetStat?: StatKey;
  amount?: number;
  remainingMatches: number;
};

export type ActiveTeamConsumableEffect = {
  id: string;
  defId: ConsumableDefId;
  kind: 'master_plan';
  remainingMatches: number;
};

export type ActiveConsumableEffect =
  | ActivePlayerConsumableEffect
  | ActiveTeamConsumableEffect;

/**
 * Extensible pack reward union (player packs and consumable drops).
 */
export type PackRewardItem =
  | {
      kind: 'player';
      player: Player;
    }
  | {
      kind: 'consumable';
      consumable: ConsumableItem;
    };

export type ClubMailCategory =
  | 'retirement_notice'
  | 'youth_promotion'
  | 'consumable_pack'
  | 'dilemma'
  | 'sponsor'
  | 'system';

export type EconomyModuleKey =
  | 'dynamicTicketingEnabled'
  | 'dynamicSponsorsEnabled'
  | 'extraRevenueEnabled'
  | 'bankLoansEnabled'
  | 'clubStaffEnabled'
  | 'randomDilemmasEnabled';

export interface LeagueEconomyModules {
  dynamicTicketingEnabled: boolean;
  dynamicSponsorsEnabled: boolean;
  extraRevenueEnabled: boolean;
  bankLoansEnabled: boolean;
  clubStaffEnabled: boolean;
  randomDilemmasEnabled: boolean;
}

export type MatchAppealTier = 'cold' | 'normal' | 'big' | 'club_day';

export interface MatchAppealFactor {
  label: string;
  delta: number;
}

export interface MatchAppealBreakdown {
  score: number; // 0..100
  tier: MatchAppealTier;
  tierLabel: string;
  factors: MatchAppealFactor[];
  isBoycott: boolean;
  isFeaturedTv: boolean;
}

export type SponsorDurationTier = 'short' | 'medium' | 'season';

export type SponsorMissionKind =
  | 'end_happiness_min'          // #1 Bambo: afición >= 65% al terminar
  | 'home_wins'                  // #2 Estrella Sureña: 2 victorias como local
  | 'goals_scored_stretch'       // #3 Telemasa: 9+ (corta) / 15+ (larga) goles
  | 'u23_starters_ratio'         // #4 Cacaolux: 2+ titulares <23 en 60% de jornadas
  | 'clean_sheets'               // #5 Pumex: 3 porterías a cero
  | 'zero_red_cards'             // #6 Decatlonis: 0 tarjetas rojas en todo el tramo
  | 'unbeaten_streak'            // #7 UbiEats: 4 partidos seguidos sin perder
  | 'points_vs_top3_or_human'    // #8 MoviSat: puntuar 2 veces vs Top 3 o humano
  | 'win_streak'                 // #9 Pirello: 3 victorias consecutivas
  | 'wins_by_2plus'              // #10 Soundify: 2 victorias por +2 o más goles
  | 'finish_top_half'            // #11 Banco Cantabria: acabar mitad superior
  | 'away_wins'                  // #12 DXL: ganar 3 partidos como visitante
  | 'finish_podium'              // #13 Fly Ibérica: acabar Top 3
  | 'wins_vs_human_or_tv'        // #14 PlayZone: ganar 2 partidos vs humano o Partidazo TV
  | 'avg_goals_per_match'        // #15 Toro Rojo: media >= 2.0 goles en el tramo
  | 'wins_and_clean_sheets'      // #16 Rakutek: 6 victorias y 3 porterías a cero
  | 'lead_rounds_and_top2'       // #17 Qatir: liderar 5 jornadas y acabar campeón/subcampeón
  | 'podium_happiness_and_star'; // #18 Adidax: Top 3 + afición media >= 75% + 1 Oro/Diamante titular

export interface DynamicSponsorContract {
  id: string;
  name: string;
  sector: string;
  minStadiumLevel: number;
  durationTier: SponsorDurationTier;
  /** Annualized fixed payout already incorporating Marketing Director bonus locked at signing. */
  seasonPayout: number;
  /** Fixed payout per round locked at signing. */
  perRoundPayout: number;
  bonusPayout: number;
  signedSeason: number;
  signedRound: number;
  durationRounds: number;
  roundsRemaining: number;
  missionKind: SponsorMissionKind;
  missionDescription: string;
  missionTarget: number;
  missionSecondaryTarget?: number;
  missionProgress: number;
  missionSecondaryProgress?: number;
  missionRoundsTracked: number;
  missionHappinessSum?: number;
  missionCurrentStreak?: number;
  missionBestStreak?: number;
  missionFailed?: boolean;
  missionCompleted?: boolean;
  bonusPaid?: boolean;
}

export type BankId = 'bank_caja_vecinal' | 'bank_cantabria' | 'bank_bbvia' | 'bank_prestige';

export type BankRateStatus = 'favorable' | 'standard' | 'high';

export interface ClubLoan {
  id: string;
  bankId: BankId;
  bankName: string;
  principal: number;
  interestRatePct: number;
  totalRepayable: number;
  totalInstallments: number;
  remainingInstallments: number;
  installmentAmount: number;
  remainingPrincipal: number;
  remainingInterest: number;
  takenSeason: number;
  takenRound: number;
}

export type StaffRole =
  | 'fitnessCoach'
  | 'chiefScout'
  | 'chiefMedic'
  | 'marketingDirector'
  | 'youthDirector'
  | 'assistantCoach';

export interface ClubStaffState {
  fitnessCoach: number;
  chiefScout: number;
  chiefMedic: number;
  marketingDirector: number;
  youthDirector: number;
  assistantCoach: number;
}

export interface YouthTrialState {
  id: string;
  season: number;
  round: number;
  trigger: 'season_start' | 'hire' | 'midseason' | 'demo';
  candidates: Player[];
}

export interface ScoutPrivateOffer {
  id: string;
  season: number;
  round: number;
  player: Player;
  price: number;
  expiresAfterRound: number;
}

export type DilemmaCategory =
  | 'board'
  | 'finance'
  | 'dressing_room'
  | 'fans_press'
  | 'scouting_youth'
  | 'medical_fitness'
  | 'stadium'
  | 'federation_travel';

export interface ActiveDilemmaEffect {
  id: string;
  dilemmaId: string;
  kind:
    | 'team_perf_pct'
    | 'home_perf_pct'
    | 'away_perf_pct'
    | 'home_atk_pas_pct'
    | 'def_perf_pct'
    | 'player_perf_pct'
    | 'injury_risk_pct'
    | 'card_risk_pct'
    | 'ticket_revenue_pct'
    | 'attendance_pct'
    | 'merch_bonus_pct'
    | 'infiltrated_knock'
    | 'bonus_progression';
  amount: number; // Percentage delta (e.g. +4, -3, -25) or relapse pct (55)
  remainingMatches: number;
  playerId?: string;
  homeOnly?: boolean;
  awayOnly?: boolean;
}

export type PendingDilemmaBetKind =
  | 'win_bonus_loss_happy'      // #1 Prima del Presidente
  | 'goals_2plus_vs_0'          // #2 Exigencia de Juego Vistoso
  | 'clean_sheet_vs_concede2'   // #7 Bonificación por Portería a Cero
  | 'sub_starts_promise'        // #16 Suplente pide minutos
  | 'heated_press_conference';  // #24 Rueda de Prensa Caliente

export interface PendingDilemmaBet {
  id: string;
  dilemmaId: string;
  kind: PendingDilemmaBetKind;
  season: number;
  round: number;
  playerId?: string;
  playerName?: string;
  rivalName?: string;
}

export interface ClubDilemmaOptionView {
  id: string;
  label: string;
  summary: string;
  cost?: number;
}

export interface ClubDilemmaMailData {
  dilemmaId: string;
  category: DilemmaCategory;
  season: number;
  round: number;
  options: ClubDilemmaOptionView[];
  defaultOptionId: string;
  context?: {
    starPlayerId?: string;
    youngPlayerId?: string;
    veteranPlayerId?: string;
    subPlayerId?: string;
    injuredPlayerId?: string;
    rivalClubId?: string;
    rivalName?: string;
  };
  resolvedOptionId?: string;
  resolvedSummary?: string;
  autoResolved?: boolean;
}

export interface ClubMailClaimedPackSummary {
  playerName: string;
  ovr: number;
  position: Position;
  tier: PlayerTier;
}

export interface ClubMailMessage {
  id: string;
  category: ClubMailCategory;
  season: number;
  round: number;
  senderName: string;
  senderRole: string;
  senderAvatarSeed?: string;
  senderPlayerId?: string;
  subject: string;
  body: string;
  createdAt: number;
  /** Optional linked pack reward delivered inside this official mail. */
  packId?: string;
  packType?: PackType;
  claimedSummary?: ClubMailClaimedPackSummary;
  /** Optional linked post-match 1-of-3 consumable pack ID (auto-cleaned on completion). */
  consumablePackId?: string;
  /** Optional interactive Club Dilemma payload ("estilo Reigns"). */
  dilemma?: ClubDilemmaMailData;
}

export interface SponsorContract {
  id: string;
  name: string;
  tagline: string;
  seasonPayout: number;
  minStadiumLevel: number;
  signedSeason: number;
}

export interface TacticsConfig {
  formation: FormationId;
  mentality: Mentality;
  starterIds: string[]; // 11 player IDs ordered by formation slots
  benchIds: string[];
}

export interface ClubStanding {
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
}

export interface Club {
  id: string;
  userId: string | null;
  managerName: string;
  isBot: boolean;
  isSimulatedFriend?: boolean; // Used in local demo mode so daily training & offers feel alive
  status: 'pending' | 'approved';
  clubName: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  crest?: ClubCrestConfig;
  /** Legacy fields kept synced for retrocompatibility */
  crestShape?: CrestShape;
  crestPattern?: CrestPattern;
  budget: number;
  stadiumLevel: number; // 1..10
  ticketPrice: TicketPriceLevel;
  fanHappiness: number; // 0..100
  sponsors: SponsorContract[];
  tactics: TacticsConfig;
  standing: ClubStanding;
  /** Division tier in Divisions Mode (1 = 1ª División, 2 = 2ª División; defaults to 1). */
  division?: ClubDivision;
  /** Season number when this club joined the league (anti-rookie safeguard for Bot scaling; defaults to 1). */
  joinedSeason?: number;
  mailbox?: ClubMailMessage[]; // Persistent official club messages (capped at 25 permanent + pending consumable packs)
  pendingPacks?: PendingPack[]; // Unopened player packs awaiting atomic claim
  consumables?: ConsumableItem[]; // Locker inventory (max 10; human clubs only)
  pendingConsumablePacks?: PendingConsumablePack[]; // Post-match 1-of-3 consumable packs awaiting choice
  activeConsumableEffects?: ActiveConsumableEffect[]; // Active temporary match boosts (max 3; human clubs only)
  // Economy & Club Management modular fields (omitted on wire when empty/default)
  dynamicSponsors?: DynamicSponsorContract[];
  loan?: ClubLoan | null;
  staff?: ClubStaffState;
  youthTrial?: YouthTrialState | null;
  youthTrialTriggersDone?: string[]; // e.g. ["s1_start", "s1_mid"]
  nextYouthTrialOvrBonus?: number; // From dilemma #38 (+2 min OVR on next trial)
  scoutPrivateOffer?: ScoutPrivateOffer | null;
  seenDilemmaIds?: string[];
  roundsSinceLastDilemma?: number;
  activeDilemmaEffects?: ActiveDilemmaEffect[];
  pendingDilemmaBets?: PendingDilemmaBet[];
}

export interface MinigameDailyScore {
  clubId: string;
  date: string; // Round cycle key "T{season}-J{round}" (legacy saves may hold YYYY-MM-DD until migrated)
  type: MinigameType;
  bestScore: number;
  attemptsUsed: number; // 0..3
}

export interface MarketBid {
  id: string;
  playerId: string;
  clubId: string;
  amount: number;
  createdAt: number;
}

export interface TransferOffer {
  id: string;
  playerId: string;
  fromClubId: string;
  toClubId: string;
  amount: number;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: number;
}

export type TransferKind = 'market_buy' | 'cpu_sale' | 'direct_transfer';

export interface TransferBidSummary {
  clubId: string;
  clubName: string;
  managerName?: string;
  isBot?: boolean;
  amount: number;
  won: boolean;
  insufficientFunds?: boolean;
}

export interface TransferHistoryEntry {
  id: string;
  kind: TransferKind;
  season: number;
  round: number;
  createdAt: number;
  amount: number;
  playerId: string;
  playerName: string;
  playerNationality?: CountryCode;
  playerAge?: number;
  playerPosition: Position;
  playerOvr: number;
  playerTier: PlayerTier;
  playerAvatarSeed: string;
  fromClubId: string | null; // null => Mercado Libre
  fromClubName: string;
  fromShortName?: string;
  fromPrimaryColor?: string;
  fromSecondaryColor?: string;
  toClubId: string | null; // null => CPU / Mercado
  toClubName: string;
  toShortName?: string;
  toPrimaryColor?: string;
  toSecondaryColor?: string;
  bids?: TransferBidSummary[]; // Present on market_buy when 2+ clubs competed in the blind auction
}

export type MatchEventKind =
  | 'kickoff'
  | 'possession'
  | 'shot_missed'
  | 'shot_saved'
  | 'goal'
  | 'penalty_goal'
  | 'penalty_missed'
  | 'yellow_card'
  | 'red_card'
  | 'foul'
  | 'injury'
  | 'substitution'
  | 'halftime'
  | 'fulltime';

export interface MatchEvent {
  minute: number;
  kind: MatchEventKind;
  team: 'home' | 'away' | 'neutral';
  ballZone: number; // -1 (home box) to +1 (away box)
  ballY: number;    // 0.1 to 0.9
  playerId?: string;
  playerName?: string;
  assistPlayerId?: string;
  assistPlayerName?: string;
  keeperId?: string;
  keeperName?: string;
  subInPlayerId?: string;
  subInPlayerName?: string;
  slotIndex?: number;
  isPenalty?: boolean;
  isSecondYellow?: boolean;
  suspensionRounds?: number;
  isKnock?: boolean;
  injuryType?: string;
  injuryRounds?: number;
  forcedSub?: boolean;
  text: string;
  homeScore: number;
  awayScore: number;
}

export interface MatchTeamStats {
  possessionPct: number;
  shots: number;
  shotsOnTarget: number;
  fouls: number;
  yellowCards: number;
  redCards: number;
  penaltiesWon: number;
  penaltiesScored: number;
  saves: number;
}

export interface MatchPlayerRating {
  playerId: string;
  clubId: string;
  name: string;
  nationality?: CountryCode;
  age?: number;
  position: Position;
  avatarSeed: string;
  ovr: number;
  tier: PlayerTier;
  goals: number;
  assists: number;
  saves: number;
  yellowCards: number;
  redCard: boolean;
  injured: boolean;
  knocked?: boolean;
  penaltyMissed: boolean;
  minutesPlayed?: number; // 0..90
  minuteIn?: number;      // e.g. 52 if subbed in
  minuteOut?: number;     // e.g. 52 if subbed off / sent off
  rating: number; // 3.0..10.0 rounded to 1 decimal
}

export interface MatchAnalytics {
  homeStats: MatchTeamStats;
  awayStats: MatchTeamStats;
  playerRatings: MatchPlayerRating[];
  mvpPlayerId: string;
}

export interface MatchEconomicsBreakdown {
  clubId: string;
  gateReceipts: number;
  attendance: number;
  sponsorIncome: number;
  salaryExpense: number;
  merchandisingIncome?: number;
  tvBonusIncome?: number;
  loanPaymentExpense?: number;
  sponsorMissionBonus?: number;
  matchAppeal?: number;
  netBalance: number;
  fanHappinessDelta: number;
}

export interface MatchForfeitInfo {
  homeForfeit: boolean;
  awayForfeit: boolean;
  homeAvailable: number;
  awayAvailable: number;
  reason: string;
}

export interface MatchRecord {
  id: string;
  season: number;
  round: number;
  /** Division identifier in Divisions Mode (1 = 1ª División, 2 = 2ª División; omitted => 1). */
  division?: ClubDivision;
  /** Index inside `league.seasonSlots` (omitted when 1:1 with `round - 1`). */
  slotIndex?: number;
  homeClubId: string;
  awayClubId: string;
  scheduledAt: number; // Epoch ms
  status: 'scheduled' | 'live' | 'finished';
  homeScore: number;
  awayScore: number;
  timeline: MatchEvent[];
  lineups?: {
    home: (string | null)[];
    away: (string | null)[];
  };
  forfeit?: MatchForfeitInfo;
  analytics?: MatchAnalytics;
  economics?: {
    home: MatchEconomicsBreakdown;
    away: MatchEconomicsBreakdown;
  };
}

export interface FeedEvent {
  id: string;
  category: 'transfer' | 'training' | 'match' | 'league' | 'stadium';
  message: string;
  createdAt: number;
}

export interface ChampionRecord {
  season: number;
  clubId?: string;
  clubName: string;
  shortName?: string;
  primaryColor?: string;
  secondaryColor?: string;
  managerName: string;
  points: number;
  topScorerName?: string;
  topScorerGoals?: number;
}

export interface SecondDivisionChampionRecord {
  season: number;
  clubId?: string;
  clubName: string;
  shortName?: string;
  primaryColor?: string;
  secondaryColor?: string;
  managerName: string;
  points: number;
  promotedClubNames?: string[];
  relegatedClubNames?: string[];
}

export interface ArchivedClubRef {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  crest: ClubCrestConfig;
  division: ClubDivision;
  isBot: boolean;
  managerName?: string;
}

export type ArchivedStandingZone = 'champion' | 'europe' | 'promoted' | 'relegated';

export interface ArchivedStandingRow {
  division: ClubDivision;
  position: number;
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
  zone?: ArchivedStandingZone;
}

export interface ArchivedMatchGoal {
  minute: number;
  clubId: string;
  scorerName: string;
  assistName?: string;
  isPenalty?: boolean;
}

export interface ArchivedMatch {
  id: string;
  division: ClubDivision;
  homeClubId: string;
  awayClubId: string;
  homeScore: number;
  awayScore: number;
  forfeit?: boolean;
  penaltyShootout?: { home: number; away: number };
  goals: ArchivedMatchGoal[];
  mvpName?: string;
}

export interface ArchivedRound {
  round: number;
  matches: ArchivedMatch[];
}

export interface ArchivedTopScorer {
  division: ClubDivision;
  playerName: string;
  clubId: string;
  position: Position;
  nationality: CountryCode;
  age: number;
  ovr: number;
  tier: PlayerTier;
  avatarSeed: string;
  goals: number;
  matchesScored: number;
}

export interface SeasonArchive {
  version: 1;
  season: number;
  archivedAt: number;
  leagueStructure: LeagueStructure;
  divisionSize?: DivisionSize;
  clubs: ArchivedClubRef[];
  standings: ArchivedStandingRow[];
  promotionsRelegations?: {
    promotedClubIds: string[];
    relegatedClubIds: string[];
  };
  rounds: ArchivedRound[];
  topScorers: ArchivedTopScorer[];
  /** Optional Phase 2 slots for National Cup & European Competition archives */
  nationalCup?: unknown;
  europeanCup?: unknown;
}

export type DraftFormat = 'single_turn' | 'snake_rounds';
export type DraftTurnDurationHours = 1 | 12 | 24;
export type PostDraftMarketRotations = 0 | 2 | 3;
export type DraftLotteryWeightMode = 'equal' | 'soft_weighted';
export type DraftAutoPickStrategy = 'highest_star' | 'spread_talent' | 'weakest_position';

export interface DraftProspect {
  id: string;
  cost: 1 | 2 | 3 | 4 | 5;
  player: Player;
  pickedByClubId?: string;
  pickNumber?: number;
}

export interface DraftLotteryEntry {
  clubId: string;
  finishPos: number;
  oddsFirstPickPct: number;
  blockedFirstPick?: boolean;
  drawnPick: number;
}

export interface DraftLotteryResult {
  weightMode: DraftLotteryWeightMode;
  entries: DraftLotteryEntry[];
}

export interface DraftPickLogEntry {
  pickNumber: number;
  round: number;
  clubId: string;
  prospectId: string;
  playerName: string;
  position: Position;
  ovr: number;
  cost: 1 | 2 | 3 | 4 | 5;
  isAutoPick?: boolean;
  unusedStarsCash?: number;
}

export interface DraftClubQueue {
  prospectIds: string[];
  strategy: DraftAutoPickStrategy;
}

export interface DraftState {
  status: 'active';
  season: number;
  format: DraftFormat;
  turnDurationHours: DraftTurnDurationHours;
  round: number;
  direction: 1 | -1;
  /** Ordered club IDs for Round 1 (Lottery 6★ result followed by reverse standings 5★ -> 4★ -> 3★). */
  turnOrder: string[];
  /** Index inside `turnOrder` (0..N-1) corresponding to `activeClubId`. */
  turnCursor: number;
  activeClubId: string;
  turnDeadline: number;
  lotteryResult: DraftLotteryResult;
  pool: DraftProspect[];
  /** Remaining star budget per clubId (0..6). */
  clubBudgets: Record<string, number>;
  /** Initial star budget granted per clubId (3..6) for UI display and audit. */
  clubInitialBudgets: Record<string, number>;
  /** Number of prospects already drafted by each clubId (0..MAX_PICKS_PER_CLUB). */
  clubPickCounts: Record<string, number>;
  /** Club IDs that have finished their draft (completed single_turn, voluntarily passed, or hit 0★ / max picks). */
  doneClubIds: string[];
  /** Human-editable priority queues & auto-pick strategies keyed by clubId. */
  queues: Record<string, DraftClubQueue>;
  picksLog: DraftPickLogEntry[];
  /** Cash already credited to clubs for unused stars during the draft (for consolidated Draft Acta mail). */
  cashAwardedByClubId?: Record<string, number>;
}

export interface PreseasonMarketState {
  totalRotations: PostDraftMarketRotations;
  currentRotation: number;
  readyClubIds: string[];
}

export interface LeagueState {
  id: string;
  name: string;
  inviteCode: string;
  adminId: string;
  status: LeagueStatus;
  gameMode?: LeagueGameMode; // 'classic' (scheduled daily + training) | 'arcade' (ready-check + fast matches + match stat progression)
  matchVisualMode?: MatchVisualMode; // '2d' (classic top-down tokens, 1 min Arcade / 6 min Classic) | '25d' (pixel-art stadium, 2 min Arcade / 6 min Classic)
  /** Exclusive competition structure: 'draft' (single table + Draft Room) vs 'divisions' (1ª & 2ª División, no Draft). */
  leagueStructure?: LeagueStructure;
  /** Teams per division when `leagueStructure === 'divisions'` (10 => 20 total / 18 rounds, 12 => 24 total / 22 rounds). */
  divisionSize?: DivisionSize;
  /** Season 1 Lobby placement for human managers in Divisions Mode ('first' = 1ª Div., 'second' = 2ª Div.). */
  humanStartDivision?: HumanStartDivision;
  /** Phase 2 placeholders (always false until Phase 2 UI/engine ships). */
  nationalCupEnabled?: boolean;
  europeanCupEnabled?: boolean;
  /** Unified season calendar slots (Phase 1: all type 'league'; Phase 2 interleaves 'cup' and 'europe'). */
  seasonSlots?: SeasonSlot[];
  /** Current 0-based index into `seasonSlots` (kept synced 1:1 with `currentRound - 1` in Phase 1). */
  currentSlotIndex?: number;
  arcadeReadyClubIds?: string[]; // Human club IDs marked Ready for current Arcade phase (prep -> kickoff OR live -> settle)
  maxTeams: number;        // 10..20 in Draft mode; 20 (10+10) or 24 (12+12) in Divisions mode
  matchesPerDay: 1 | 2;
  matchHours: string[];    // e.g. ["20:00"] or ["13:00", "20:00"]
  marketSize: number;      // 10..50
  initialBudget?: number;  // Default €2.500.000
  /** When true, launching Season 1 grants every club an untradeable Franchise Star (82-86 OVR, 19-22y). */
  franchisePlayerEnabled?: boolean;
  // End-of-season Draft & Post-Draft Market settings (true/single_turn/1h/2rot on new leagues; false/0 on legacy)
  draftEnabled?: boolean;
  draftFormat?: DraftFormat;
  draftTurnDurationHours?: DraftTurnDurationHours;
  postDraftMarketRotations?: PostDraftMarketRotations;
  /** Minimal persistent anti-repeat tracker: club ID that won Pick #1 in the most recent Draft. */
  lastDraftFirstPickClubId?: string;
  /** Transient active Draft Room state (removed from Firestore upon Draft completion). */
  draftState?: DraftState;
  /** Transient Post-Draft Market Window state (removed upon closing rotation K / K). */
  preseasonMarketState?: PreseasonMarketState;
  // 6 Modular Economy & Club Management flags (editable only in lobby T1; true on new leagues, false on legacy migration)
  dynamicTicketingEnabled?: boolean;
  dynamicSponsorsEnabled?: boolean;
  extraRevenueEnabled?: boolean;
  bankLoansEnabled?: boolean;
  clubStaffEnabled?: boolean;
  randomDilemmasEnabled?: boolean;
  /** Match ID selected as "Partidazo TV" for the current round (when extraRevenueEnabled === true). */
  featuredMatchId?: string;
  stateVersion: number;    // Monotonic optimistic concurrency version (starts at 1)
  currentSeason: number;
  totalRounds: number;
  currentRound: number;
  activeDate: string;      // YYYY-MM-DD
  clubs: Club[];
  players: Player[];
  minigameScores: MinigameDailyScore[];
  marketBids: MarketBid[];
  transferOffers: TransferOffer[];
  transferHistory: TransferHistoryEntry[];
  matches: MatchRecord[];
  feed: FeedEvent[];
  champions: ChampionRecord[];
  /** Historical 2ª División champions & promotion/relegation log (kept separate from 1ª División titles). */
  secondDivisionChampions?: SecondDivisionChampionRecord[];
  lastTrainingResolvedDate?: string;
  lastSettledTrainingKey?: string; // Idempotency guard: "T{season}-J{round}"
}

export interface UserProfile {
  uid: string;
  username: string;
  email: string | null;
  avatarSeed: string;
  isDemo: boolean;
}
