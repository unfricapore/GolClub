import type {
  ArcadeRoundPhase,
  Club,
  ClubCrestConfig,
  CrestPattern,
  CrestShape,
  FeedEvent,
  FormationId,
  LeagueGameMode,
  LeagueState,
  MarketBid,
  Mentality,
  MinigameType,
  Player,
  SponsorContract,
  TicketPriceLevel,
  TransferBidSummary,
  TransferHistoryEntry,
  TransferKind,
} from '../types/game';
import {
  agePlayerForNewSeason,
  applyTrainingDeltaToPlayer,
  calculateAttendanceAndGateReceipts,
  calculateDailyTrainingRanking,
  calculateMaxSponsorSlots,
  calculateProratedSalaryExpense,
  calculateProratedSponsorIncome,
  calculateStadiumUpgradeCost,
  calculateTopScorers,
  DEFAULT_INITIAL_BUDGET,
  formatExactMoney,
  formatMoney,
  generateCpuOffer,
  getClubAvailableBidBudget,
  getEffectiveOvr,
  getTierFromOvr,
  isClubCrestConfigEqual,
  MINIGAME_META,
  normalizeClubShortName,
  recordPlayerProgression,
  resolveClubCrestConfig,
  sanitizeClubCrestConfig,
  sortStandings,
  SPONSOR_CATALOG,
  STAT_SHORT_LABELS,
} from './calculations';
import {
  buildAutoLineup,
  createSeededRng,
  generateBotClubsAndPlayers,
  generateDailyMarketPlayers,
  generateInitialSquad,
  generateInviteCode,
  generateRoundRobinSchedule,
  getTodayIso,
} from './generators';
import {
  applyMatchSettlement,
  getClubStartingXISlots,
  simulateDeterministicMatch,
  type MatchPerformanceChange,
} from './matchSimulator';

function makeFeed(
  category: FeedEvent['category'],
  message: string,
  suffix = ''
): FeedEvent {
  return {
    id: `fd_${Date.now()}_${Math.floor(Math.random() * 100000)}${suffix}`,
    category,
    message,
    createdAt: Date.now(),
  };
}

function makeTransferEntry(params: {
  kind: TransferKind;
  season: number;
  round: number;
  amount: number;
  player: Player;
  fromClub?: Club | null;
  toClub?: Club | null;
  bids?: TransferBidSummary[];
  createdAt?: number;
  suffix?: string;
}): TransferHistoryEntry {
  const {
    kind,
    season,
    round,
    amount,
    player,
    fromClub,
    toClub,
    bids,
    createdAt = Date.now(),
    suffix = '',
  } = params;
  return {
    id: `tr_${createdAt}_${Math.floor(Math.random() * 100000)}${suffix}`,
    kind,
    season,
    round,
    createdAt,
    amount: Math.round(amount),
    playerId: player.id,
    playerName: player.name,
    playerNationality: player.nationality,
    playerAge: player.age,
    playerPosition: player.position,
    playerOvr: player.ovr,
    playerTier: getTierFromOvr(player.ovr),
    playerAvatarSeed: player.avatarSeed,
    fromClubId: fromClub?.id ?? null,
    fromClubName: fromClub?.clubName ?? 'Mercado Libre',
    fromShortName: fromClub?.shortName,
    fromPrimaryColor: fromClub?.primaryColor,
    fromSecondaryColor: fromClub?.secondaryColor,
    toClubId: toClub?.id ?? null,
    toClubName: toClub?.clubName ?? 'CPU / Mercado',
    toShortName: toClub?.shortName,
    toPrimaryColor: toClub?.primaryColor,
    toSecondaryColor: toClub?.secondaryColor,
    ...(bids && bids.length >= 2 ? { bids } : {}),
  };
}

function applyOrganicBotTraining(
  clubs: Club[],
  players: Player[],
  seed: string,
  disciplinesPerBot: number,
  chancePerBot = 1
): Player[] {
  const botClubIds = clubs.filter((c) => c.isBot && c.status === 'approved').map((c) => c.id);
  if (botClubIds.length === 0) return players;

  const rng = createSeededRng(`bot_train_${seed}`);
  const allTypes: MinigameType[] = ['regate', 'ataque', 'defensa', 'pases', 'porteria'];
  const botDisciplines = new Map<string, MinigameType[]>();

  for (const botId of botClubIds) {
    if (chancePerBot < 1 && rng() > chancePerBot) continue;
    const pool = [...allTypes];
    const picked: MinigameType[] = [];
    for (let i = 0; i < Math.min(disciplinesPerBot, pool.length); i++) {
      const idx = Math.floor(rng() * pool.length);
      picked.push(pool[idx]);
      pool.splice(idx, 1);
    }
    botDisciplines.set(botId, picked);
  }

  if (botDisciplines.size === 0) return players;

  return players.map((p) => {
    if (!p.ownerClubId) return p;
    const picked = botDisciplines.get(p.ownerClubId);
    if (!picked) return p;
    let updated = p;
    for (const type of picked) {
      updated = applyTrainingDeltaToPlayer(updated, type, 1, 0);
    }
    return updated;
  });
}

export function createNewLeagueLobby(params: {
  leagueName: string;
  gameMode?: LeagueGameMode;
  maxTeams: number;
  matchesPerDay: 1 | 2;
  matchHours?: string[];
  marketSize: number;
  initialBudget?: number;
  adminId: string;
  managerName: string;
  clubName: string;
  shortName?: string;
  primaryColor: string;
  secondaryColor: string;
  crest?: Partial<ClubCrestConfig>;
  crestShape?: CrestShape;
  crestPattern?: CrestPattern;
}): LeagueState {
  const gameMode: LeagueGameMode = params.gameMode === 'arcade' ? 'arcade' : 'classic';
  const maxTeams = Math.max(10, Math.min(20, Math.round(params.maxTeams)));
  const marketSize = Math.max(10, Math.min(50, Math.round(params.marketSize)));
  const initialBudget =
    params.initialBudget && params.initialBudget > 0
      ? Math.round(params.initialBudget)
      : DEFAULT_INITIAL_BUDGET;
  const leagueId = `lg_${Date.now().toString(36)}_${Math.floor(Math.random() * 9999)}`;
  const inviteCode = generateInviteCode(leagueId);
  const clubId = `club_${params.adminId}_${Date.now().toString(36)}`;
  const squad = generateInitialSquad(clubId, leagueId);
  const lineup = buildAutoLineup(squad, '4-4-2');
  const shortName = normalizeClubShortName(params.shortName || params.clubName, 'CLB');
  const crest = sanitizeClubCrestConfig(params.crest, params.crestShape, params.crestPattern);

  const adminClub: Club = {
    id: clubId,
    userId: params.adminId,
    managerName: params.managerName,
    isBot: false,
    status: 'approved',
    clubName: params.clubName.trim(),
    shortName,
    primaryColor: params.primaryColor,
    secondaryColor: params.secondaryColor,
    crest,
    crestShape: crest.shape,
    crestPattern: crest.pattern,
    budget: initialBudget,
    stadiumLevel: 1,
    ticketPrice: 'normal',
    fanHappiness: 70,
    sponsors: [{ ...SPONSOR_CATALOG[0], signedSeason: 1 }],
    tactics: {
      formation: '4-4-2',
      mentality: 'balanced',
      starterIds: lineup.starterIds,
      benchIds: lineup.benchIds,
    },
    standing: { played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, points: 0 },
  };

  return {
    id: leagueId,
    name: params.leagueName.trim(),
    inviteCode,
    adminId: params.adminId,
    status: 'lobby',
    gameMode,
    arcadeReadyClubIds: [],
    maxTeams,
    matchesPerDay: params.matchesPerDay,
    matchHours:
      params.matchHours && params.matchHours.length >= params.matchesPerDay
        ? params.matchHours.slice(0, params.matchesPerDay)
        : params.matchesPerDay === 2
          ? ['13:00', '20:00']
          : ['20:00'],
    marketSize,
    initialBudget,
    stateVersion: 1,
    currentSeason: 1,
    totalRounds: 0,
    currentRound: 0,
    activeDate: getTodayIso(),
    clubs: [adminClub],
    players: squad,
    minigameScores: [],
    marketBids: [],
    transferOffers: [],
    transferHistory: [],
    matches: [],
    feed: [
      makeFeed(
        'league',
        `${params.managerName} creó la liga "${params.leagueName.trim()}" (${gameMode === 'arcade' ? 'Modo Arcade · Ready-Check' : 'Modo Clásico'
        }, presupuesto inicial ${formatExactMoney(initialBudget)}). Código: ${inviteCode}.`
      ),
    ],
    champions: [],
  };
}

export function requestJoinLeague(
  league: LeagueState,
  userId: string,
  managerName: string,
  clubName: string,
  primaryColor: string,
  secondaryColor: string,
  options?: {
    shortName?: string;
    crest?: Partial<ClubCrestConfig>;
    crestShape?: CrestShape;
    crestPattern?: CrestPattern;
  }
): LeagueState {
  if (league.status === 'active') return league;
  if (league.clubs.some((c) => c.userId === userId)) return league;

  const clubId = `club_${userId}_${Date.now().toString(36)}`;
  const shortName = normalizeClubShortName(options?.shortName || clubName, 'MFC');
  const crest = sanitizeClubCrestConfig(options?.crest, options?.crestShape, options?.crestPattern);

  const pendingClub: Club = {
    id: clubId,
    userId,
    managerName,
    isBot: false,
    status: 'pending',
    clubName: clubName.trim(),
    shortName,
    primaryColor,
    secondaryColor,
    crest,
    crestShape: crest.shape,
    crestPattern: crest.pattern,
    budget: league.initialBudget ?? DEFAULT_INITIAL_BUDGET,
    stadiumLevel: 1,
    ticketPrice: 'normal',
    fanHappiness: 70,
    sponsors: [{ ...SPONSOR_CATALOG[0], signedSeason: league.currentSeason }],
    tactics: { formation: '4-4-2', mentality: 'balanced', starterIds: [], benchIds: [] },
    standing: { played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, points: 0 },
  };

  return {
    ...league,
    clubs: [...league.clubs, pendingClub],
    feed: [
      makeFeed('league', `${managerName} (${clubName.trim()}) solicitó unirse a la liga.`),
      ...league.feed,
    ].slice(0, 40),
  };
}

function collectUsedPlayerNames(players: Player[]): Set<string> {
  return new Set(players.map((p) => p.name.toLowerCase()));
}

export function approvePendingMember(league: LeagueState, clubId: string): LeagueState {
  const target = league.clubs.find((c) => c.id === clubId && c.status === 'pending');
  if (!target) return league;

  const usedNames = collectUsedPlayerNames(league.players);
  const squad = generateInitialSquad(clubId, `${league.id}_${league.currentSeason}`, usedNames);
  const lineup = buildAutoLineup(squad, '4-4-2');

  let clubs = league.clubs.map((c) =>
    c.id === clubId
      ? {
        ...c,
        status: 'approved' as const,
        tactics: { ...c.tactics, starterIds: lineup.starterIds, benchIds: lineup.benchIds },
      }
      : c
  );
  let players = [...league.players, ...squad];

  // In offseason, if league already reached maxTeams with bots, replace one bot automatically
  const approvedClubs = clubs.filter((c) => c.status === 'approved');
  if (approvedClubs.length > league.maxTeams) {
    const botToReplace = clubs.find((c) => c.isBot);
    if (botToReplace) {
      clubs = clubs.filter((c) => c.id !== botToReplace.id);
      players = players.filter((p) => p.ownerClubId !== botToReplace.id);
    }
  }

  return {
    ...league,
    clubs,
    players,
    feed: [
      makeFeed('league', `${target.managerName} fue aceptado con su club ${target.clubName}.`),
      ...league.feed,
    ].slice(0, 40),
  };
}

export function rejectOrRemoveMember(league: LeagueState, clubId: string): LeagueState {
  const target = league.clubs.find((c) => c.id === clubId);
  if (!target || target.userId === league.adminId) return league;

  // If season is active and club is approved, convert to Bot IA instead of breaking the schedule
  if (league.status === 'active' && target.status === 'approved' && !target.isBot) {
    return {
      ...league,
      clubs: league.clubs.map((c) =>
        c.id === clubId
          ? {
            ...c,
            isBot: true,
            userId: null,
            managerName: 'IA Bot',
          }
          : c
      ),
      arcadeReadyClubIds: (league.arcadeReadyClubIds ?? []).filter((id) => id !== clubId),
      transferOffers: league.transferOffers.map((o) =>
        o.status === 'pending' && (o.fromClubId === clubId || o.toClubId === clubId)
          ? { ...o, status: 'rejected' as const }
          : o
      ),
      feed: [
        makeFeed(
          'league',
          `${target.managerName} dejó de dirigir a ${target.clubName}. El club pasa a ser controlado por un Bot IA.`
        ),
        ...league.feed,
      ].slice(0, 40),
    };
  }

  return {
    ...league,
    clubs: league.clubs.filter((c) => c.id !== clubId),
    players: league.players.filter((p) => p.ownerClubId !== clubId),
    arcadeReadyClubIds: (league.arcadeReadyClubIds ?? []).filter((id) => id !== clubId),
    marketBids: league.marketBids.filter((b) => b.clubId !== clubId),
    transferOffers: league.transferOffers.filter(
      (o) => o.fromClubId !== clubId && o.toClubId !== clubId
    ),
    feed: [
      makeFeed('league', `${target.clubName} salió de la liga.`),
      ...league.feed,
    ].slice(0, 40),
  };
}

/**
 * Counts active approved real human managers (excludes AI Bots and demo simulated friends).
 */
export function countHumanManagers(league: LeagueState): number {
  return league.clubs.filter(
    (c) => c.status === 'approved' && !c.isBot && !c.isSimulatedFriend && Boolean(c.userId)
  ).length;
}

/**
 * Lists approved real human clubs other than the specified userId (eligible Admin successors).
 */
export function getOtherHumanClubs(league: LeagueState, excludeUserId: string): Club[] {
  return league.clubs.filter(
    (c) =>
      c.status === 'approved' &&
      !c.isBot &&
      !c.isSimulatedFriend &&
      Boolean(c.userId) &&
      c.userId !== excludeUserId
  );
}

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Allows any human manager to customize their own club identity ONLY during
 * preseason ('lobby') or between seasons ('offseason'). Strictly blocked in 'active'.
 */
export function updateClubIdentity(
  league: LeagueState,
  userId: string,
  updates: {
    clubName: string;
    shortName?: string;
    primaryColor: string;
    secondaryColor: string;
    crest?: Partial<ClubCrestConfig>;
    crestShape?: CrestShape;
    crestPattern?: CrestPattern;
  }
): LeagueState {
  if (league.status !== 'lobby' && league.status !== 'offseason') return league;

  const target = league.clubs.find((c) => c.userId === userId && !c.isBot);
  if (!target) return league;

  const cleanedName = updates.clubName.trim().slice(0, 32);
  if (cleanedName.length < 2) return league;

  const currentCrest = resolveClubCrestConfig(target);
  const nextShort = normalizeClubShortName(updates.shortName || cleanedName, target.shortName);
  const nextPrimary = HEX_COLOR_REGEX.test(updates.primaryColor)
    ? updates.primaryColor
    : target.primaryColor;
  const nextSecondary = HEX_COLOR_REGEX.test(updates.secondaryColor)
    ? updates.secondaryColor
    : target.secondaryColor;
  const nextCrest = sanitizeClubCrestConfig(
    updates.crest ? { ...currentCrest, ...updates.crest } : currentCrest,
    updates.crestShape ?? currentCrest.shape,
    updates.crestPattern ?? currentCrest.pattern
  );

  const unchanged =
    target.clubName === cleanedName &&
    target.shortName === nextShort &&
    target.primaryColor === nextPrimary &&
    target.secondaryColor === nextSecondary &&
  isClubCrestConfigEqual(currentCrest, nextCrest);
  if (unchanged) return league;

  const renamed = target.clubName !== cleanedName;
  const feedMsg = renamed
    ? `${target.managerName} renombró ${target.clubName} a ${cleanedName} (${nextShort}) y actualizó su escudo.`
    : `${target.managerName} actualizó el escudo e identidad visual de ${cleanedName} (${nextShort}).`;

  return {
    ...league,
    clubs: league.clubs.map((c) =>
      c.id === target.id
        ? {
          ...c,
          clubName: cleanedName,
          shortName: nextShort,
          primaryColor: nextPrimary,
          secondaryColor: nextSecondary,
          crest: nextCrest,
          crestShape: nextCrest.shape,
          crestPattern: nextCrest.pattern,
        }
        : c
    ),
    feed: [makeFeed('league', feedMsg), ...league.feed].slice(0, 40),
  };
}

/**
 * Atomically transfers the League Admin role from the current admin to another approved human club.
 */
export function transferLeagueAdmin(
  league: LeagueState,
  actorUserId: string,
  targetClubId: string
): LeagueState {
  if (league.adminId !== actorUserId) return league;
  const target = league.clubs.find(
    (c) =>
      c.id === targetClubId &&
      c.status === 'approved' &&
      !c.isBot &&
      !c.isSimulatedFriend &&
      Boolean(c.userId) &&
      c.userId !== actorUserId
  );
  if (!target || !target.userId) return league;

  const actorClub = league.clubs.find((c) => c.userId === actorUserId);
  return {
    ...league,
    adminId: target.userId,
    feed: [
      makeFeed(
        'league',
        `${actorClub?.managerName ?? 'El administrador'} transfirió la administración de la liga a ${target.managerName} (${target.clubName}).`
      ),
      ...league.feed,
    ].slice(0, 40),
  };
}

export interface LeaveLeagueResult {
  league: LeagueState;
  changed: boolean;
  shouldDeleteLeague: boolean;
  wasPending: boolean;
  convertedToBot: boolean;
  newAdminId: string | null;
}

/**
 * Safely removes a user from a league:
 * - Pending request: removes pending club entry.
 * - Lobby (pre-season): removes club & its players completely.
 * - Active / Offseason: converts club into an AI Bot (preserving squad, points, standings & calendar).
 * - Admin with other human managers: requires `transferAdminToClubId` to hand over Admin atomically first.
 * - Zero-human safeguard: flags `shouldDeleteLeague: true` if 0 real human managers remain.
 */
export function leaveLeague(
  league: LeagueState,
  userId: string,
  transferAdminToClubId?: string
): LeaveLeagueResult {
  const userClub = league.clubs.find((c) => c.userId === userId && !c.isBot);
  if (!userClub) {
    return {
      league,
      changed: false,
      shouldDeleteLeague: false,
      wasPending: false,
      convertedToBot: false,
      newAdminId: null,
    };
  }

  // Case 1: User only had a pending join request
  if (userClub.status === 'pending') {
    return {
      league: {
        ...league,
        clubs: league.clubs.filter((c) => c.id !== userClub.id),
      },
      changed: true,
      shouldDeleteLeague: false,
      wasPending: true,
      convertedToBot: false,
      newAdminId: null,
    };
  }

  // Case 2: Approved human member
  const otherHumans = getOtherHumanClubs(league, userId);
  let workingLeague = league;
  let newAdminId: string | null = null;

  if (league.adminId === userId && otherHumans.length > 0) {
    const successor = otherHumans.find((c) => c.id === transferAdminToClubId);
    if (!successor || !successor.userId) {
      // Admin MUST pick a human successor when other human managers exist
      return {
        league,
        changed: false,
        shouldDeleteLeague: false,
        wasPending: false,
        convertedToBot: false,
        newAdminId: null,
      };
    }
    workingLeague = transferLeagueAdmin(workingLeague, userId, successor.id);
    newAdminId = successor.userId;
  }

  const shouldDeleteLeague = otherHumans.length === 0;
  let convertedToBot = false;

  if (workingLeague.status === 'lobby') {
    workingLeague = {
      ...workingLeague,
      clubs: workingLeague.clubs.filter((c) => c.id !== userClub.id),
      players: workingLeague.players.filter((p) => p.ownerClubId !== userClub.id),
      arcadeReadyClubIds: (workingLeague.arcadeReadyClubIds ?? []).filter(
        (id) => id !== userClub.id
      ),
      marketBids: workingLeague.marketBids.filter((b) => b.clubId !== userClub.id),
      transferOffers: workingLeague.transferOffers.filter(
        (o) => o.fromClubId !== userClub.id && o.toClubId !== userClub.id
      ),
      feed: [
        makeFeed('league', `${userClub.managerName} (${userClub.clubName}) salió de la liga.`),
        ...workingLeague.feed,
      ].slice(0, 40),
    };
  } else {
    // Active season or offseason: convert club to AI Bot to keep calendar & standings intact
    convertedToBot = true;
    workingLeague = {
      ...workingLeague,
      clubs: workingLeague.clubs.map((c) =>
        c.id === userClub.id
          ? {
            ...c,
            isBot: true,
            userId: null,
            managerName: 'IA Bot',
          }
          : c
      ),
      arcadeReadyClubIds: (workingLeague.arcadeReadyClubIds ?? []).filter(
        (id) => id !== userClub.id
      ),
      transferOffers: workingLeague.transferOffers.map((o) =>
        o.status === 'pending' && (o.fromClubId === userClub.id || o.toClubId === userClub.id)
          ? { ...o, status: 'rejected' as const }
          : o
      ),
      feed: [
        makeFeed(
          'league',
          `${userClub.managerName} abandonó la liga. ${userClub.clubName} pasa a ser gestionado por un Bot IA para conservar el calendario.`
        ),
        ...workingLeague.feed,
      ].slice(0, 40),
    };
  }

  return {
    league: workingLeague,
    changed: true,
    shouldDeleteLeague: shouldDeleteLeague || countHumanManagers(workingLeague) === 0,
    wasPending: false,
    convertedToBot,
    newAdminId,
  };
}

/**
 * Starts the season from 'lobby' or 'offseason':
 * - Keeps approved clubs, discards unapproved pending requests
 * - Fills with AI bots up to at least 10 teams (and ensures an even count up to maxTeams)
 * - Generates double round-robin calendar & fresh daily market
 */
export function startLeagueSeason(league: LeagueState): LeagueState {
  const approved = league.clubs
    .filter((c) => c.status === 'approved')
    .map((c) => ({
      ...c,
      standing: { played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, points: 0 },
    }));

  // Ensure every approved club has a squad
  let players = league.players.filter((p) => p.ownerClubId !== null);
  const usedNames = collectUsedPlayerNames(players);
  const ensuredApproved = approved.map((c) => {
    const owned = players.filter((p) => p.ownerClubId === c.id);
    if (owned.length === 0) {
      const sq = generateInitialSquad(c.id, `s${league.currentSeason}`, usedNames);
      players = [...players, ...sq];
      const ln = buildAutoLineup(sq, c.tactics.formation);
      return {
        ...c,
        tactics: { ...c.tactics, starterIds: ln.starterIds, benchIds: ln.benchIds },
      };
    }
    return c;
  });

  const targetCount = Math.min(
    league.maxTeams,
    Math.max(10, ensuredApproved.length % 2 === 0 ? ensuredApproved.length : ensuredApproved.length + 1)
  );
  const botsNeeded = Math.max(0, targetCount - ensuredApproved.length);
  const botPack = generateBotClubsAndPlayers(
    botsNeeded,
    ensuredApproved.map((c) => c.clubName),
    league.currentSeason,
    `${league.id}_s${league.currentSeason}`,
    usedNames,
    league.initialBudget ?? DEFAULT_INITIAL_BUDGET
  );

  const finalClubs = [...ensuredApproved, ...botPack.clubs];
  const marketPlayers = generateDailyMarketPlayers(
    league.marketSize,
    `${league.id}_s${league.currentSeason}_${league.activeDate}`,
    usedNames
  );
  const finalPlayers = [...players, ...botPack.players, ...marketPlayers].map((p) => ({
    ...p,
    stamina: 100,
  }));

  const firstMatchMs = Date.now() + 30 * 60 * 1000;
  const matches = generateRoundRobinSchedule(
    finalClubs.map((c) => c.id),
    league.currentSeason,
    league.matchesPerDay,
    firstMatchMs,
    league.matchHours
  );
  const totalRounds = (finalClubs.length - 1) * 2;

  return {
    ...league,
    status: 'active',
    arcadeReadyClubIds: [],
    clubs: finalClubs,
    players: finalPlayers,
    matches,
    totalRounds,
    currentRound: 1,
    marketBids: [],
    transferOffers: [],
    feed: [
      makeFeed(
        'league',
        `¡Temporada ${league.currentSeason} en marcha! ${finalClubs.length} clubes (${botsNeeded} Bots IA añadidos) · ${totalRounds} jornadas.`
      ),
      ...league.feed,
    ].slice(0, 40),
  };
}

export function updateClubTactics(
  league: LeagueState,
  clubId: string,
  formation: FormationId,
  mentality: Mentality,
  starterIds: string[],
  benchIds: string[]
): LeagueState {
  return {
    ...league,
    clubs: league.clubs.map((c) =>
      c.id === clubId
        ? {
          ...c,
          tactics: { formation, mentality, starterIds, benchIds },
        }
        : c
    ),
  };
}

export function upgradeClubStadium(league: LeagueState, clubId: string): LeagueState {
  const club = league.clubs.find((c) => c.id === clubId);
  if (!club || club.stadiumLevel >= 10) return league;
  const cost = calculateStadiumUpgradeCost(club.stadiumLevel);
  if (club.budget < cost) return league;

  const nextLevel = club.stadiumLevel + 1;
  return {
    ...league,
    clubs: league.clubs.map((c) =>
      c.id === clubId ? { ...c, budget: c.budget - cost, stadiumLevel: nextLevel } : c
    ),
    feed: [
      makeFeed(
        'stadium',
        `${club.clubName} amplió su estadio al Nivel ${nextLevel} por ${formatMoney(cost)}.`
      ),
      ...league.feed,
    ].slice(0, 40),
  };
}

export function setClubTicketPrice(
  league: LeagueState,
  clubId: string,
  ticketPrice: TicketPriceLevel
): LeagueState {
  return {
    ...league,
    clubs: league.clubs.map((c) => (c.id === clubId ? { ...c, ticketPrice } : c)),
  };
}

export function signClubSponsor(
  league: LeagueState,
  clubId: string,
  sponsorId: string
): LeagueState {
  const club = league.clubs.find((c) => c.id === clubId);
  const catalogItem = SPONSOR_CATALOG.find((s) => s.id === sponsorId);
  if (!club || !catalogItem) return league;
  if (club.stadiumLevel < catalogItem.minStadiumLevel) return league;
  if (club.sponsors.some((s) => s.id === sponsorId)) return league;
  if (club.sponsors.length >= calculateMaxSponsorSlots(club.stadiumLevel)) return league;

  const contract: SponsorContract = {
    ...catalogItem,
    signedSeason: league.currentSeason,
  };

  return {
    ...league,
    clubs: league.clubs.map((c) =>
      c.id === clubId ? { ...c, sponsors: [...c.sponsors, contract] } : c
    ),
    feed: [
      makeFeed(
        'stadium',
        `${club.clubName} firmó con ${contract.name} (${formatMoney(contract.seasonPayout)} por temporada).`
      ),
      ...league.feed,
    ].slice(0, 40),
  };
}

export function recordMinigameAttempt(
  league: LeagueState,
  clubId: string,
  type: MinigameType,
  score: number
): LeagueState {
  const cleanScore = Math.max(0, Math.min(100_000, Math.round(score)));
  const date = league.activeDate;
  const existingIdx = league.minigameScores.findIndex(
    (s) => s.clubId === clubId && s.date === date && s.type === type
  );

  if (existingIdx >= 0) {
    const prev = league.minigameScores[existingIdx];
    if (prev.attemptsUsed >= 3) return league;
    const updated = {
      ...prev,
      bestScore: Math.max(prev.bestScore, cleanScore),
      attemptsUsed: prev.attemptsUsed + 1,
    };
    const nextScores = [...league.minigameScores];
    nextScores[existingIdx] = updated;
    return { ...league, minigameScores: nextScores };
  }

  return {
    ...league,
    minigameScores: [
      ...league.minigameScores,
      { clubId, date, type, bestScore: cleanScore, attemptsUsed: 1 },
    ],
  };
}

/**
 * Resolves the daily 23:59 training cutoff for all 5 disciplines among human clubs only,
 * applying +3/+1, +2, +1, 0, and shared -1 penalties (including 0-point ties),
 * posting notable updates to the social feed, and advancing the training day.
 */
export function resolveDailyTrainingCutoff(league: LeagueState): LeagueState {
  const humanClubs = league.clubs.filter((c) => !c.isBot && c.status === 'approved');
  const humanIds = humanClubs.map((c) => c.id);
  const clubById = new Map(humanClubs.map((c) => [c.id, c]));

  let players = [...league.players];
  const newFeeds: FeedEvent[] = [];
  const types: MinigameType[] = ['regate', 'ataque', 'defensa', 'pases', 'porteria'];

  for (const type of types) {
    const ranking = calculateDailyTrainingRanking(humanIds, league.minigameScores, league.activeDate, type);
    const meta = MINIGAME_META[type];

    const winners: string[] = [];
    const penalized: string[] = [];

    for (const entry of ranking) {
      if (entry.mainDelta !== 0 || entry.otherDelta !== 0) {
        players = players.map((p) => {
          if (p.ownerClubId !== entry.clubId) return p;
          const updated = applyTrainingDeltaToPlayer(p, type, entry.mainDelta, entry.otherDelta);
          return recordPlayerProgression(p, updated, {
            season: league.currentSeason,
            round: league.currentRound || 1,
            source: 'training',
            statKey: meta.statKey,
          });
        });
      }
      const club = clubById.get(entry.clubId);
      if (!club) continue;
      if (entry.mainDelta === 3) winners.push(club.managerName);
      if (entry.mainDelta < 0) penalized.push(club.managerName);
    }

    if (winners.length > 0) {
      newFeeds.push(
        makeFeed(
          'training',
          `${winners.join(', ')} quedó 1º en ${meta.name} (+3 ${meta.mainPositions.join('/')}, +1 resto).`,
          `_${type}_w`
        )
      );
    }
    if (penalized.length > 0) {
      newFeeds.push(
        makeFeed(
          'training',
          `${penalized.join(' y ')} cerraron últimos en ${meta.name} y pierden -1 en ${meta.statLabel}.`,
          `_${type}_p`
        )
      );
    }
  }

  // Organic Bot training progression (mid-table human manager equivalent)
  players = applyOrganicBotTraining(
    league.clubs,
    players,
    `${league.id}_${league.activeDate}`,
    2,
    1
  );

  // Advance activeDate by 1 day so players get fresh 3 attempts tomorrow
  const nextDateObj = new Date(`${league.activeDate}T12:00:00Z`);
  nextDateObj.setUTCDate(nextDateObj.getUTCDate() + 1);
  const nextDate = nextDateObj.toISOString().slice(0, 10);

  // Seed fresh simulated friend scores on the new day if demo friends exist
  const rng = createSeededRng(`sim_friends_${nextDate}`);
  const simFriendScores = humanClubs
    .filter((c) => c.isSimulatedFriend)
    .flatMap((c) =>
      types
        .filter(() => rng() > 0.3)
        .map((t) => ({
          clubId: c.id,
          date: nextDate,
          type: t,
          bestScore: Math.round(180 + rng() * 260),
          attemptsUsed: Math.min(3, Math.max(1, Math.round(1 + rng() * 2))),
        }))
    );

  return {
    ...league,
    players,
    activeDate: nextDate,
    lastTrainingResolvedDate: league.activeDate,
    minigameScores: [...league.minigameScores, ...simFriendScores],
    feed: [...newFeeds, ...league.feed].slice(0, 45),
  };
}

export function placeBlindMarketBid(
  league: LeagueState,
  clubId: string,
  playerId: string,
  amount: number
): LeagueState {
  const club = league.clubs.find((c) => c.id === clubId);
  const player = league.players.find((p) => p.id === playerId && p.ownerClubId === null);
  if (!club || !player) return league;
  const cleanAmount = Math.round(amount);
  const availableBudget = getClubAvailableBidBudget(club, league.marketBids, playerId);
  if (cleanAmount <= player.marketValue || cleanAmount > availableBudget) return league;

  const filtered = league.marketBids.filter(
    (b) => !(b.clubId === clubId && b.playerId === playerId)
  );

  return {
    ...league,
    marketBids: [
      ...filtered,
      {
        id: `bid_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
        playerId,
        clubId,
        amount: cleanAmount,
        createdAt: Date.now(),
      },
    ],
  };
}

export function cancelMarketBid(league: LeagueState, bidId: string, clubId: string): LeagueState {
  return {
    ...league,
    marketBids: league.marketBids.filter((b) => !(b.id === bidId && b.clubId === clubId)),
  };
}

/**
 * Generates realistic competitive blind bids from 2 to 4 AI Bot clubs before daily market close.
 * Bots target weakest or out-of-position starting XI slots (+4 OVR min upgrade), bid 100%-118%
 * of market value, respect their available budget and per-round wage sustainability.
 */
function generateBotMarketBids(
  league: LeagueState,
  clubs: Club[],
  players: Player[],
  existingBids: MarketBid[],
  rng: () => number
): MarketBid[] {
  const botClubs = clubs.filter((c) => c.isBot && c.status === 'approved');
  const freeAgents = players.filter((p) => p.ownerClubId === null);
  if (botClubs.length === 0 || freeAgents.length === 0) return [];

  // Shuffle bot clubs and pick 2..4 active bidders
  const shuffledBots = [...botClubs];
  for (let i = shuffledBots.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffledBots[i], shuffledBots[j]] = [shuffledBots[j], shuffledBots[i]];
  }
  const activeBotCount = Math.min(shuffledBots.length, 2 + Math.floor(rng() * 3));
  const chosenBots = shuffledBots.slice(0, activeBotCount);

  const totalRounds = Math.max(1, league.totalRounds || 18);
  const generatedBids: MarketBid[] = [];
  const now = Date.now();

  for (let bIdx = 0; bIdx < chosenBots.length; bIdx++) {
    const bot = chosenBots[bIdx];
    const botPlayers = players.filter((p) => p.ownerClubId === bot.id);
    const xiSlots = getClubStartingXISlots(bot, botPlayers);
    if (xiSlots.length === 0) continue;

    let availableBudget = getClubAvailableBidBudget(bot, [...existingBids, ...generatedBids]);
    const sponsorPerRound = calculateProratedSponsorIncome(bot.sponsors, totalRounds);
    const homeGate = calculateAttendanceAndGateReceipts(
      bot.stadiumLevel,
      bot.ticketPrice,
      bot.fanHappiness
    ).gateReceipts;
    const avgIncomePerRound = sponsorPerRound + Math.round(homeGate * 0.5);
    let currentSalaryPerRound = calculateProratedSalaryExpense(botPlayers, totalRounds);

    // Evaluate all free agents and find the best affordable +4 OVR upgrade
    const candidates: {
      player: Player;
      gain: number;
      coversOop: boolean;
      bidAmount: number;
      salaryDeltaPerRound: number;
      priority: number;
    }[] = [];

    for (const fa of freeAgents) {
      if (fa.marketValue >= availableBudget) continue;

      let bestGain = -Infinity;
      let bestCoversOop = false;
      for (const slot of xiSlots) {
        const eff = getEffectiveOvr(fa, slot.slotPosition);
        const gain = eff - slot.effectiveOvr;
        const improvesMore =
          gain > bestGain || (gain === bestGain && slot.compatibility.isOutOfPosition && !bestCoversOop);
        if (improvesMore) {
          bestGain = gain;
          bestCoversOop = slot.compatibility.isOutOfPosition;
        }
      }

      if (bestGain < 4) continue;

      const salaryDeltaPerRound = Math.round(fa.seasonSalary / totalRounds);
      // Avoid ruining per-round cashflow balance
      const maxSustainableSalary = Math.max(avgIncomePerRound * 1.15, avgIncomePerRound + 35_000);
      if (currentSalaryPerRound + salaryDeltaPerRound > maxSustainableSalary) continue;

      // Bid between 100% and 118% of market value (more aggressive for bigger upgrades or OOP holes)
      const factor =
        bestGain >= 8 || bestCoversOop
          ? 1.07 + rng() * 0.11
          : 1.01 + rng() * 0.11;
      const rawBid = Math.round((fa.marketValue * factor) / 10_000) * 10_000;
      const bidAmount = Math.max(fa.marketValue + 10_000, Math.min(availableBudget, rawBid));
      if (bidAmount <= fa.marketValue || bidAmount > availableBudget) continue;

      candidates.push({
        player: fa,
        gain: bestGain,
        coversOop: bestCoversOop,
        bidAmount,
        salaryDeltaPerRound,
        priority: bestGain * 10 + (bestCoversOop ? 25 : 0) + rng() * 4,
      });
    }

    candidates.sort((a, b) => b.priority - a.priority);
    const maxBidsForBot = availableBudget >= 2_000_000 ? 2 : 1;
    let placed = 0;

    for (const cand of candidates) {
      if (placed >= maxBidsForBot) break;
      if (cand.bidAmount > availableBudget) continue;
      generatedBids.push({
        id: `botbid_${now}_${bIdx}_${placed}_${Math.floor(rng() * 10000)}`,
        playerId: cand.player.id,
        clubId: bot.id,
        amount: cand.bidAmount,
        createdAt: now + bIdx * 10 + placed,
      });
      availableBudget -= cand.bidAmount;
      currentSalaryPerRound += cand.salaryDeltaPerRound;
      placed++;
    }
  }

  return generatedBids;
}

export function resolveDailyMarketAndRotate(league: LeagueState): LeagueState {
  let clubs = [...league.clubs];
  let players = [...league.players];
  const newFeeds: FeedEvent[] = [];
  const newTransfers: TransferHistoryEntry[] = [];
  const rng = createSeededRng(
    `market_close_${league.id}_s${league.currentSeason}_r${league.currentRound}_${Date.now()}`
  );

  // Inject competitive AI Bot bids before resolving blind bids
  const botBids = generateBotMarketBids(league, clubs, players, league.marketBids, rng);
  const allBids = [...league.marketBids, ...botBids];

  // Group bids by playerId
  const bidsByPlayer = new Map<string, MarketBid[]>();
  for (const bid of allBids) {
    const arr = bidsByPlayer.get(bid.playerId) ?? [];
    arr.push(bid);
    bidsByPlayer.set(bid.playerId, arr);
  }

  const botsToTrim = new Set<string>();

  for (const [playerId, bids] of bidsByPlayer.entries()) {
    const player = players.find((p) => p.id === playerId && p.ownerClubId === null);
    if (!player) continue;
    const sortedBids = [...bids].sort((a, b) => b.amount - a.amount || a.createdAt - b.createdAt);
    const failedFundsBidIds = new Set<string>();

    for (const bid of sortedBids) {
      const club = clubs.find((c) => c.id === bid.clubId);
      if (club && club.budget < bid.amount) {
        failedFundsBidIds.add(bid.id);
        continue;
      }
      if (club && club.budget >= bid.amount) {
        players = players.map((p) =>
          p.id === player.id
            ? { ...p, ownerClubId: club.id, isForSale: false, cpuOfferAmount: null }
            : p
        );
        const clubSquad = players.filter((p) => p.ownerClubId === club.id);
        const refreshedLineup = club.isBot
          ? buildAutoLineup(clubSquad, club.tactics.formation)
          : {
            starterIds: club.tactics.starterIds,
            benchIds: [...club.tactics.benchIds, player.id],
          };

        const updatedClub: Club = {
          ...club,
          budget: club.budget - bid.amount,
          tactics: {
            ...club.tactics,
            starterIds: refreshedLineup.starterIds,
            benchIds: refreshedLineup.benchIds,
          },
        };

        clubs = clubs.map((c) => (c.id === club.id ? updatedClub : c));

        const bidBreakdown: TransferBidSummary[] | undefined =
          sortedBids.length >= 2
            ? sortedBids.map((b) => {
              const bidderClub = clubs.find((c) => c.id === b.clubId);
              return {
                clubId: b.clubId,
                clubName: bidderClub?.clubName ?? 'Club',
                ...(bidderClub && !bidderClub.isBot
                  ? { managerName: bidderClub.managerName }
                  : {}),
                ...(bidderClub?.isBot ? { isBot: true } : {}),
                amount: Math.round(b.amount),
                won: b.id === bid.id,
                ...(failedFundsBidIds.has(b.id) ? { insufficientFunds: true } : {}),
              };
            })
            : undefined;

        newTransfers.push(
          makeTransferEntry({
            kind: 'market_buy',
            season: league.currentSeason,
            round: league.currentRound || 1,
            amount: bid.amount,
            player,
            fromClub: null,
            toClub: updatedClub,
            bids: bidBreakdown,
            suffix: `_${player.id}`,
          })
        );
        const rivalCount = sortedBids.length - 1;
        newFeeds.push(
          makeFeed(
            'transfer',
            `${club.isBot ? club.clubName : `${club.managerName} (${club.clubName})`} fichó a ${player.name} (${player.position} · ${player.ovr} OVR) por ${formatExactMoney(bid.amount)}${rivalCount > 0 ? ` (ganó subasta de ${sortedBids.length} pujas)` : ''
            }.`,
            `_${player.id}`
          )
        );
        if (club.isBot) {
          botsToTrim.add(club.id);
        }
        break;
      }
    }
  }

  // Bots with > 18 players sell their worst bench discard to CPU to free wages & budget
  for (const botId of botsToTrim) {
    let bot = clubs.find((c) => c.id === botId);
    if (!bot) continue;
    let botSquad = players.filter((p) => p.ownerClubId === botId);
    while (botSquad.length > 18) {
      const starterSet = new Set(bot.tactics.starterIds);
      const benchCandidates = botSquad
        .filter((p) => !starterSet.has(p.id))
        .sort((a, b) => a.ovr - b.ovr || a.marketValue - b.marketValue);
      const discard = benchCandidates[0];
      if (!discard) break;

      const salePrice = generateCpuOffer(discard.marketValue, rng());
      players = players.filter((p) => p.id !== discard.id);
      botSquad = players.filter((p) => p.ownerClubId === botId);
      const autoLineup = buildAutoLineup(botSquad, bot.tactics.formation);
      bot = {
        ...bot,
        budget: bot.budget + salePrice,
        tactics: {
          ...bot.tactics,
          starterIds: autoLineup.starterIds,
          benchIds: autoLineup.benchIds,
        },
      };
      clubs = clubs.map((c) => (c.id === botId ? bot! : c));
      newTransfers.push(
        makeTransferEntry({
          kind: 'cpu_sale',
          season: league.currentSeason,
          round: league.currentRound || 1,
          amount: salePrice,
          player: discard,
          fromClub: bot,
          toClub: null,
          suffix: `_trim_${discard.id}`,
        })
      );
      newFeeds.push(
        makeFeed(
          'transfer',
          `${bot.clubName} vendió a ${discard.name} (${discard.position}) a la CPU por ${formatExactMoney(salePrice)} para aligerar plantilla.`,
          `_trim_${discard.id}`
        )
      );
    }
  }

  // Generate fresh CPU offers (+/- 5%) for any player currently marked isForSale
  players = players.map((p) => {
    if (p.ownerClubId && p.isForSale) {
      return { ...p, cpuOfferAmount: generateCpuOffer(p.marketValue, rng()) };
    }
    return p;
  });

  // Remove unsold free agents and spawn fresh daily market rotation
  const ownedPlayers = players.filter((p) => p.ownerClubId !== null);
  const usedNames = collectUsedPlayerNames(ownedPlayers);
  const freshMarket = generateDailyMarketPlayers(
    league.marketSize,
    `${league.id}_${Date.now().toString(36)}`,
    usedNames
  );

  newFeeds.push(
    makeFeed(
      'transfer',
      `Rotación diaria del mercado completada: ${freshMarket.length} nuevos futbolistas disponibles.`
    )
  );

  return {
    ...league,
    clubs,
    players: [...ownedPlayers, ...freshMarket],
    marketBids: [],
    transferHistory: [...newTransfers, ...(league.transferHistory ?? [])].slice(0, 250),
    feed: [...newFeeds, ...league.feed].slice(0, 45),
  };
}

export function togglePlayerForSale(
  league: LeagueState,
  clubId: string,
  playerId: string
): LeagueState {
  const clubPlayers = league.players.filter((p) => p.ownerClubId === clubId);
  const target = clubPlayers.find((p) => p.id === playerId);
  if (!target) return league;

  const nextForSale = !target.isForSale;
  const rng = createSeededRng(`sale_${playerId}_${Date.now()}`);
  const cpuOfferAmount = nextForSale ? generateCpuOffer(target.marketValue, rng()) : null;

  return {
    ...league,
    players: league.players.map((p) =>
      p.id === playerId ? { ...p, isForSale: nextForSale, cpuOfferAmount } : p
    ),
  };
}

export function respondCpuOffer(
  league: LeagueState,
  clubId: string,
  playerId: string,
  accept: boolean
): LeagueState {
  const clubPlayers = league.players.filter((p) => p.ownerClubId === clubId);
  const player = clubPlayers.find((p) => p.id === playerId);
  const club = league.clubs.find((c) => c.id === clubId);
  if (!player || !club || player.cpuOfferAmount === null) return league;

  if (!accept) {
    return {
      ...league,
      players: league.players.map((p) =>
        p.id === playerId ? { ...p, isForSale: false, cpuOfferAmount: null } : p
      ),
    };
  }

  // Must maintain minimum 11 players in squad
  if (clubPlayers.length <= 11) return league;

  const salePrice = player.cpuOfferAmount;
  const remainingPlayers = clubPlayers.filter((p) => p.id !== playerId);
  const autoLineup = buildAutoLineup(remainingPlayers, club.tactics.formation);

  const transferEntry = makeTransferEntry({
    kind: 'cpu_sale',
    season: league.currentSeason,
    round: league.currentRound || 1,
    amount: salePrice,
    player,
    fromClub: club,
    toClub: null,
    suffix: `_cpu_${player.id}`,
  });

  return {
    ...league,
    clubs: league.clubs.map((c) =>
      c.id === clubId
        ? {
          ...c,
          budget: c.budget + salePrice,
          tactics: {
            ...c.tactics,
            starterIds: autoLineup.starterIds,
            benchIds: autoLineup.benchIds,
          },
        }
        : c
    ),
    players: league.players.filter((p) => p.id !== playerId),
    transferHistory: [transferEntry, ...(league.transferHistory ?? [])].slice(0, 250),
    feed: [
      makeFeed(
        'transfer',
        `${club.clubName} vendió a ${player.name} (${player.position}) a la CPU por ${formatExactMoney(salePrice)}.`
      ),
      ...league.feed,
    ].slice(0, 45),
  };
}

export function sendDirectTransferOffer(
  league: LeagueState,
  fromClubId: string,
  toClubId: string,
  playerId: string,
  amount: number
): LeagueState {
  const fromClub = league.clubs.find((c) => c.id === fromClubId);
  const toClub = league.clubs.find((c) => c.id === toClubId);
  const player = league.players.find((p) => p.id === playerId && p.ownerClubId === toClubId);
  if (!fromClub || !toClub || !player) return league;
  const cleanAmount = Math.round(amount);
  const availableBudget = getClubAvailableBidBudget(fromClub, league.marketBids);
  if (cleanAmount <= 0 || cleanAmount > availableBudget) return league;

  const offer = {
    id: `off_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
    playerId,
    fromClubId,
    toClubId,
    amount: cleanAmount,
    status: 'pending' as const,
    createdAt: Date.now(),
  };

  // If targeting a simulated friend or bot in demo mode, auto-evaluate fairly if >= 115% market value
  const toClubPlayers = league.players.filter((p) => p.ownerClubId === toClubId);
  if ((toClub.isBot || toClub.isSimulatedFriend) && toClubPlayers.length > 11) {
    const accepts = cleanAmount >= Math.round(player.marketValue * 1.15);
    if (accepts) {
      return respondDirectTransferOffer(
        { ...league, transferOffers: [offer, ...league.transferOffers] },
        offer.id,
        true
      );
    }
    return {
      ...league,
      transferOffers: [{ ...offer, status: 'rejected' }, ...league.transferOffers],
      feed: [
        makeFeed(
          'transfer',
          `${toClub.clubName} rechazó la oferta de ${formatExactMoney(cleanAmount)} de ${fromClub.clubName} por ${player.name}.`
        ),
        ...league.feed,
      ].slice(0, 45),
    };
  }

  return {
    ...league,
    transferOffers: [offer, ...league.transferOffers],
    feed: [
      makeFeed(
        'transfer',
        `${fromClub.clubName} envió una oferta de ${formatExactMoney(cleanAmount)} a ${toClub.clubName} por ${player.name}.`
      ),
      ...league.feed,
    ].slice(0, 45),
  };
}

export function respondDirectTransferOffer(
  league: LeagueState,
  offerId: string,
  accept: boolean
): LeagueState {
  const offer = league.transferOffers.find((o) => o.id === offerId && o.status === 'pending');
  if (!offer) return league;

  if (!accept) {
    return {
      ...league,
      transferOffers: league.transferOffers.map((o) =>
        o.id === offerId ? { ...o, status: 'rejected' } : o
      ),
    };
  }

  const fromClub = league.clubs.find((c) => c.id === offer.fromClubId);
  const toClub = league.clubs.find((c) => c.id === offer.toClubId);
  const player = league.players.find((p) => p.id === offer.playerId && p.ownerClubId === offer.toClubId);
  const sellerSquad = league.players.filter((p) => p.ownerClubId === offer.toClubId);
  if (!fromClub || !toClub || !player || fromClub.budget < offer.amount || sellerSquad.length <= 11) {
    return {
      ...league,
      transferOffers: league.transferOffers.map((o) =>
        o.id === offerId ? { ...o, status: 'rejected' } : o
      ),
    };
  }

  const sellerRemaining = sellerSquad.filter((p) => p.id !== player.id);
  const sellerLineup = buildAutoLineup(sellerRemaining, toClub.tactics.formation);

  const transferEntry = makeTransferEntry({
    kind: 'direct_transfer',
    season: league.currentSeason,
    round: league.currentRound || 1,
    amount: offer.amount,
    player,
    fromClub: toClub, // Seller is origin
    toClub: fromClub, // Buyer is destination
    suffix: `_dir_${offer.id}`,
  });

  return {
    ...league,
    clubs: league.clubs.map((c) => {
      if (c.id === fromClub.id) {
        return {
          ...c,
          budget: c.budget - offer.amount,
          tactics: { ...c.tactics, benchIds: [...c.tactics.benchIds, player.id] },
        };
      }
      if (c.id === toClub.id) {
        return {
          ...c,
          budget: c.budget + offer.amount,
          tactics: {
            ...c.tactics,
            starterIds: sellerLineup.starterIds,
            benchIds: sellerLineup.benchIds,
          },
        };
      }
      return c;
    }),
    players: league.players.map((p) =>
      p.id === player.id
        ? { ...p, ownerClubId: fromClub.id, isForSale: false, cpuOfferAmount: null }
        : p
    ),
    transferOffers: league.transferOffers.map((o) =>
      o.id === offerId ? { ...o, status: 'accepted' } : o
    ),
    transferHistory: [transferEntry, ...(league.transferHistory ?? [])].slice(0, 250),
    feed: [
      makeFeed(
        'transfer',
        `¡Traspaso cerrado! ${fromClub.clubName} fichó a ${player.name} (${player.position}) de ${toClub.clubName} por ${formatExactMoney(offer.amount)}.`
      ),
      ...league.feed,
    ].slice(0, 45),
  };
}

/**
 * Prepares (simulates deterministically) all matches of the current round if not yet simulated,
 * marking the round live with a synchronized start timestamp.
 */
export function startCurrentRoundMatches(league: LeagueState, nowMs = Date.now()): LeagueState {
  const round = league.currentRound;
  const roundMatches = league.matches.filter((m) => m.season === league.currentSeason && m.round === round);
  if (roundMatches.length === 0) return league;

  const updatedMatches = league.matches.map((m) => {
    if (m.season !== league.currentSeason || m.round !== round) return m;
    if (m.status !== 'scheduled') return m;
    const home = league.clubs.find((c) => c.id === m.homeClubId);
    const away = league.clubs.find((c) => c.id === m.awayClubId);
    if (!home || !away) return m;
    const homePlayers = league.players.filter((p) => p.ownerClubId === home.id);
    const awayPlayers = league.players.filter((p) => p.ownerClubId === away.id);
    const simulated = simulateDeterministicMatch(m, home, away, homePlayers, awayPlayers);
    return {
      ...simulated,
      scheduledAt: nowMs,
      status: 'live' as const,
    };
  });

  return {
    ...league,
    arcadeReadyClubIds: [],
    matches: updatedMatches,
  };
}

/**
 * Arcade Mode helpers & atomic Ready-Check state machine:
 * - 'prep': current round matches are scheduled -> N/N ready rotates Market AND kicks off the 1-min matches.
 * - 'live': current round matches are live -> N/N ready settles the round (standings, economics, match-performance stats) and advances to round + 1.
 */
export function isArcadeLeague(league: LeagueState): boolean {
  return league.gameMode === 'arcade';
}

export function getArcadeRequiredReadyClubs(league: LeagueState): Club[] {
  const realHumans = league.clubs.filter(
    (c) => c.status === 'approved' && !c.isBot && !c.isSimulatedFriend
  );
  if (realHumans.length > 0) return realHumans;
  return league.clubs.filter((c) => c.status === 'approved' && !c.isBot);
}

export function getArcadeRoundPhase(league: LeagueState): ArcadeRoundPhase {
  if (league.status !== 'active') return 'idle';
  const roundMatches = league.matches.filter(
    (m) => m.season === league.currentSeason && m.round === league.currentRound
  );
  if (roundMatches.some((m) => m.status === 'live')) return 'live';
  if (roundMatches.some((m) => m.status === 'scheduled')) return 'prep';
  return 'idle';
}

export function setLeagueGameMode(
  league: LeagueState,
  gameMode: LeagueGameMode
): LeagueState {
  // Game mode can only be changed during pretemporada ('lobby' before Season 1 or 'offseason' between seasons)
  if (league.status === 'active') return league;
  const normalized: LeagueGameMode = gameMode === 'arcade' ? 'arcade' : 'classic';
  if ((league.gameMode ?? 'classic') === normalized) return league;
  return {
    ...league,
    gameMode: normalized,
    arcadeReadyClubIds: [],
    feed: [
      makeFeed(
        'league',
        normalized === 'arcade'
          ? 'Modo Arcade activado: Ready-Check entre amigos, partidos de 1 min y progresión de stats por rendimiento (sin minijuegos).'
          : 'Modo Clásico activado: calendario por horario diario y centro de entrenamiento habilitado.'
      ),
      ...league.feed,
    ].slice(0, 45),
  };
}

export function advanceArcadePhase(
  league: LeagueState,
  expectedPhase: 'prep' | 'live',
  expectedRound: number,
  nowMs = Date.now(),
  forcedByAdmin = false
): LeagueState {
  if (league.status !== 'active') return league;
  if (league.currentRound !== expectedRound) return league;
  if (getArcadeRoundPhase(league) !== expectedPhase) return league;

  if (expectedPhase === 'prep') {
    const afterMarket = resolveDailyMarketAndRotate(league);
    const afterStart = startCurrentRoundMatches(afterMarket, nowMs);
    return {
      ...afterStart,
      arcadeReadyClubIds: [],
      feed: [
        makeFeed(
          'league',
          forcedByAdmin
            ? `Modo Arcade: el administrador forzó la rotación de mercado y el inicio de la Jornada ${expectedRound} (1 min).`
            : `Modo Arcade: ¡todos listos! Mercado rotado y Jornada ${expectedRound} en juego (1 min).`,
          '_arcade_go'
        ),
        ...afterStart.feed,
      ].slice(0, 45),
    };
  }

  // expectedPhase === 'live' -> settle round & advance
  return completeCurrentRound(league);
}

export function toggleArcadeReady(
  league: LeagueState,
  clubId: string,
  expectedPhase: 'prep' | 'live',
  expectedRound: number,
  nowMs = Date.now()
): LeagueState {
  if (league.gameMode !== 'arcade' || league.status !== 'active') return league;
  if (league.currentRound !== expectedRound) return league;
  if (getArcadeRoundPhase(league) !== expectedPhase) return league;

  const requiredClubs = getArcadeRequiredReadyClubs(league);
  if (requiredClubs.length === 0) return league;
  const requiredIdSet = new Set(requiredClubs.map((c) => c.id));
  if (!requiredIdSet.has(clubId)) return league;

  const currentValidReady = (league.arcadeReadyClubIds ?? []).filter((id) => requiredIdSet.has(id));
  const alreadyReady = currentValidReady.includes(clubId);
  const nextReady = alreadyReady
    ? currentValidReady.filter((id) => id !== clubId)
    : [...currentValidReady, clubId];

  // On the final round of a season, settling transitions the league to 'offseason' and increments currentSeason.
  // Keep final season closure under explicit Admin confirmation (after all managers confirm Ready)
  // so Firestore top-level status/currentSeason and inviteCodes stay 100% synchronized.
  const isFinalRoundSettle =
    expectedPhase === 'live' &&
    league.totalRounds > 0 &&
    expectedRound >= league.totalRounds;

  if (nextReady.length >= requiredClubs.length && !isFinalRoundSettle) {
    return advanceArcadePhase(
      { ...league, arcadeReadyClubIds: nextReady },
      expectedPhase,
      expectedRound,
      nowMs,
      false
    );
  }

  return {
    ...league,
    arcadeReadyClubIds: nextReady,
  };
}

/**
 * Settles all matches in the current round (applying economics, standings, happiness, stamina),
 * advances currentRound, or finishes the season into 'offseason' with prize payouts and champion record.
 */
export function completeCurrentRound(league: LeagueState): LeagueState {
  const round = league.currentRound;
  const arcadeMode = league.gameMode === 'arcade';
  let clubs = [...league.clubs];
  let players = [...league.players];
  const newFeeds: FeedEvent[] = [];
  const allPerfChanges: MatchPerformanceChange[] = [];

  const updatedMatches = league.matches.map((m) => {
    if (m.season !== league.currentSeason || m.round !== round || m.status === 'finished') {
      return m;
    }
    let simMatch = m;
    if (m.timeline.length === 0) {
      const home = clubs.find((c) => c.id === m.homeClubId);
      const away = clubs.find((c) => c.id === m.awayClubId);
      if (home && away) {
        simMatch = simulateDeterministicMatch(
          m,
          home,
          away,
          players.filter((p) => p.ownerClubId === home.id),
          players.filter((p) => p.ownerClubId === away.id)
        );
      }
    }
    const settled = applyMatchSettlement(simMatch, clubs, players, league.totalRounds, {
      applyPerformanceStats: arcadeMode,
    });
    clubs = settled.updatedClubs;
    players = settled.updatedPlayers;
    if (settled.performanceChanges.length > 0) {
      allPerfChanges.push(...settled.performanceChanges);
    }
    return settled.updatedMatch;
  });

  const finishedRoundMatches = updatedMatches.filter(
    (m) => m.season === league.currentSeason && m.round === round
  );
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const summaryScores = finishedRoundMatches
    .slice(0, 3)
    .map((m) => {
      const h = clubMap.get(m.homeClubId)?.shortName ?? 'LOC';
      const a = clubMap.get(m.awayClubId)?.shortName ?? 'VIS';
      return `${h} ${m.homeScore}-${m.awayScore} ${a}`;
    })
    .join(' · ');

  newFeeds.push(
    makeFeed(
      'match',
      `Jornada ${round} liquidada (taquilla, patrocinadores y salarios aplicados). ${summaryScores}`
    )
  );

  if (arcadeMode) {
    // Highlight notable human-club (or overall) performance-based stat changes in the League Feed
    const humanClubIds = new Set(clubs.filter((c) => !c.isBot).map((c) => c.id));
    const humanChanges = allPerfChanges.filter((ch) => humanClubIds.has(ch.clubId));
    const pool = humanChanges.length > 0 ? humanChanges : allPerfChanges;
    const risers = pool
      .filter((ch) => ch.delta > 0)
      .sort((a, b) => b.delta - a.delta || b.ovrAfter - a.ovrAfter)
      .slice(0, 3);
    const fallers = pool
      .filter((ch) => ch.delta < 0)
      .sort((a, b) => a.delta - b.delta)
      .slice(0, 2);

    const parts: string[] = [];
    if (risers.length > 0) {
      parts.push(
        `Suben: ${risers
          .map((r) => `${r.playerName} (+${r.delta} ${STAT_SHORT_LABELS[r.statKey]})`)
          .join(', ')}`
      );
    }
    if (fallers.length > 0) {
      parts.push(
        `Bajan: ${fallers
          .map((f) => `${f.playerName} (${f.delta} ${STAT_SHORT_LABELS[f.statKey]})`)
          .join(', ')}`
      );
    }
    if (parts.length > 0) {
      newFeeds.push(
        makeFeed('training', `Evolución por rendimiento J${round}: ${parts.join(' · ')}.`, '_perf')
      );
    }
  } else {
    // Classic Mode: Gentle organic Bot training progression on matchday completion so Bots stay competitive
    players = applyOrganicBotTraining(
      clubs,
      players,
      `${league.id}_s${league.currentSeason}_r${round}`,
      1,
      0.6
    );
  }

  // Check if Season Completed
  if (round >= league.totalRounds) {
    const standings = sortStandings(clubs);
    const champion = standings[0];
    const prizeMap = new Map<string, number>();
    standings.forEach((c, idx) => {
      const prize = Math.max(500_000, Math.round((5_000_000 - idx * 450_000) / 100_000) * 100_000);
      prizeMap.set(c.id, prize);
    });

    clubs = clubs.map((c) => ({
      ...c,
      budget: c.budget + (prizeMap.get(c.id) ?? 0),
    }));

    const topScorers = calculateTopScorers(updatedMatches, clubs, players, league.currentSeason);
    const pichichi = topScorers[0];

    const champions = champion
      ? [
        {
          season: league.currentSeason,
          clubId: champion.id,
          clubName: champion.clubName,
          shortName: champion.shortName,
          primaryColor: champion.primaryColor,
          secondaryColor: champion.secondaryColor,
          managerName: champion.managerName,
          points: champion.standing.points,
          topScorerName: pichichi?.playerName,
          topScorerGoals: pichichi?.goals,
        },
        ...league.champions,
      ]
      : league.champions;

    newFeeds.unshift(
      makeFeed(
        'league',
        `¡Fin de la Temporada ${league.currentSeason}! Campeón: ${champion?.clubName ?? '—'} (${champion?.standing.points ?? 0} pts). Premios repartidos y pretemporada abierta.`
      )
    );

    // Advance age (+1 year) for all owned players at the close of the season
    players = players.map((p) => (p.ownerClubId ? agePlayerForNewSeason(p, league.currentSeason) : p));

    return {
      ...league,
      status: 'offseason',
      arcadeReadyClubIds: [],
      currentSeason: league.currentSeason + 1,
      clubs,
      players,
      matches: updatedMatches,
      champions,
      feed: [...newFeeds, ...league.feed].slice(0, 45),
    };
  }

  return {
    ...league,
    arcadeReadyClubIds: [],
    currentRound: round + 1,
    clubs,
    players,
    matches: updatedMatches,
    feed: [...newFeeds, ...league.feed].slice(0, 45),
  };
}
