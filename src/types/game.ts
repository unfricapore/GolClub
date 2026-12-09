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
export type ArcadeRoundPhase = 'prep' | 'live' | 'idle';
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
export type TabId = 'dashboard' | 'league' | 'stadium' | 'squad' | 'training' | 'market';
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

export type PlayerProgressionSource = 'match' | 'training' | 'age' | 'consumable';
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
  | 'system';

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
  mailbox?: ClubMailMessage[]; // Persistent official club messages (capped at 25 permanent + pending consumable packs)
  pendingPacks?: PendingPack[]; // Unopened player packs awaiting atomic claim
  consumables?: ConsumableItem[]; // Locker inventory (max 10; human clubs only)
  pendingConsumablePacks?: PendingConsumablePack[]; // Post-match 1-of-3 consumable packs awaiting choice
  activeConsumableEffects?: ActiveConsumableEffect[]; // Active temporary match boosts (max 3; human clubs only)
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

export interface LeagueState {
  id: string;
  name: string;
  inviteCode: string;
  adminId: string;
  status: LeagueStatus;
  gameMode?: LeagueGameMode; // 'classic' (scheduled daily + training) | 'arcade' (ready-check + 1-min matches + match stat progression)
  arcadeReadyClubIds?: string[]; // Human club IDs marked Ready for current Arcade phase (prep -> kickoff OR live -> settle)
  maxTeams: number;        // 10..20
  matchesPerDay: 1 | 2;
  matchHours: string[];    // e.g. ["20:00"] or ["13:00", "20:00"]
  marketSize: number;      // 10..50
  initialBudget?: number;  // Default €2.500.000
  /** When true, launching Season 1 grants every club an untradeable Franchise Star (82-86 OVR, 19-22y). */
  franchisePlayerEnabled?: boolean;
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
