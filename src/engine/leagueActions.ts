import type {
  Club,
  FeedEvent,
  FormationId,
  LeagueState,
  Mentality,
  MinigameType,
  Player,
  SponsorContract,
  TicketPriceLevel,
} from '../types/game';
import {
  applyTrainingDeltaToPlayer,
  calculateDailyTrainingRanking,
  calculateMaxSponsorSlots,
  calculateStadiumUpgradeCost,
  calculateTopScorers,
  formatMoney,
  generateCpuOffer,
  MINIGAME_META,
  sortStandings,
  SPONSOR_CATALOG,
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
import { applyMatchSettlement, simulateDeterministicMatch } from './matchSimulator';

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

export function createNewLeagueLobby(params: {
  leagueName: string;
  maxTeams: number;
  matchesPerDay: 1 | 2;
  matchHours?: string[];
  marketSize: number;
  adminId: string;
  managerName: string;
  clubName: string;
  primaryColor: string;
  secondaryColor: string;
}): LeagueState {
  const maxTeams = Math.max(10, Math.min(20, Math.round(params.maxTeams)));
  const marketSize = Math.max(10, Math.min(50, Math.round(params.marketSize)));
  const leagueId = `lg_${Date.now().toString(36)}_${Math.floor(Math.random() * 9999)}`;
  const inviteCode = generateInviteCode(leagueId);
  const clubId = `club_${params.adminId}_${Date.now().toString(36)}`;
  const squad = generateInitialSquad(clubId, leagueId);
  const lineup = buildAutoLineup(squad, '4-4-2');
  const shortName = params.clubName
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 3)
    .toUpperCase() || 'CLB';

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
    budget: 9_000_000,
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
    maxTeams,
    matchesPerDay: params.matchesPerDay,
    matchHours:
      params.matchHours && params.matchHours.length >= params.matchesPerDay
        ? params.matchHours.slice(0, params.matchesPerDay)
        : params.matchesPerDay === 2
        ? ['13:00', '20:00']
        : ['20:00'],
    marketSize,
    currentSeason: 1,
    totalRounds: 0,
    currentRound: 0,
    activeDate: getTodayIso(),
    clubs: [adminClub],
    players: squad,
    minigameScores: [],
    marketBids: [],
    transferOffers: [],
    matches: [],
    feed: [
      makeFeed(
        'league',
        `${params.managerName} creó la liga "${params.leagueName.trim()}". Código: ${inviteCode}.`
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
  secondaryColor: string
): LeagueState {
  if (league.status === 'active') return league;
  if (league.clubs.some((c) => c.userId === userId)) return league;

  const clubId = `club_${userId}_${Date.now().toString(36)}`;
  const shortName = clubName
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 3)
    .toUpperCase() || 'MFC';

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
    budget: 9_000_000,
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

  return {
    ...league,
    clubs: league.clubs.filter((c) => c.id !== clubId),
    players: league.players.filter((p) => p.ownerClubId !== clubId),
    feed: [
      makeFeed('league', `${target.clubName} salió de la liga.`),
      ...league.feed,
    ].slice(0, 40),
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
    usedNames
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
        players = players.map((p) =>
          p.ownerClubId === entry.clubId
            ? applyTrainingDeltaToPlayer(p, type, entry.mainDelta, entry.otherDelta)
            : p
        );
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
  if (cleanAmount <= player.marketValue || cleanAmount > club.budget) return league;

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

export function resolveDailyMarketAndRotate(league: LeagueState): LeagueState {
  let clubs = [...league.clubs];
  let players = [...league.players];
  const newFeeds: FeedEvent[] = [];

  // Group bids by playerId
  const bidsByPlayer = new Map<string, typeof league.marketBids>();
  for (const bid of league.marketBids) {
    const arr = bidsByPlayer.get(bid.playerId) ?? [];
    arr.push(bid);
    bidsByPlayer.set(bid.playerId, arr);
  }

  for (const [playerId, bids] of bidsByPlayer.entries()) {
    const player = players.find((p) => p.id === playerId && p.ownerClubId === null);
    if (!player) continue;
    const sortedBids = [...bids].sort((a, b) => b.amount - a.amount || a.createdAt - b.createdAt);

    for (const bid of sortedBids) {
      const club = clubs.find((c) => c.id === bid.clubId);
      if (club && club.budget >= bid.amount) {
        clubs = clubs.map((c) =>
          c.id === club.id
            ? {
                ...c,
                budget: c.budget - bid.amount,
                tactics: {
                  ...c.tactics,
                  benchIds: [...c.tactics.benchIds, player.id],
                },
              }
            : c
        );
        players = players.map((p) =>
          p.id === player.id ? { ...p, ownerClubId: club.id, isForSale: false, cpuOfferAmount: null } : p
        );
        newFeeds.push(
          makeFeed(
            'transfer',
            `${club.managerName} (${club.clubName}) fichó a ${player.name} (${player.ovr} OVR) por ${formatMoney(bid.amount)}.`,
            `_${player.id}`
          )
        );
        break;
      }
    }
  }

  // Generate fresh CPU offers (+/- 5%) for any player currently marked isForSale
  const rng = createSeededRng(`cpu_offers_${Date.now()}`);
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
    feed: [
      makeFeed(
        'transfer',
        `${club.clubName} vendió a ${player.name} a la CPU por ${formatMoney(salePrice)}.`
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
  if (cleanAmount <= 0 || cleanAmount > fromClub.budget) return league;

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
          `${toClub.clubName} rechazó la oferta de ${formatMoney(cleanAmount)} de ${fromClub.clubName} por ${player.name}.`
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
        `${fromClub.clubName} envió una oferta de ${formatMoney(cleanAmount)} a ${toClub.clubName} por ${player.name}.`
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
    feed: [
      makeFeed(
        'transfer',
        `¡Traspaso cerrado! ${fromClub.clubName} fichó a ${player.name} de ${toClub.clubName} por ${formatMoney(offer.amount)}.`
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
    matches: updatedMatches,
  };
}

/**
 * Settles all matches in the current round (applying economics, standings, happiness, stamina),
 * advances currentRound, or finishes the season into 'offseason' with prize payouts and champion record.
 */
export function completeCurrentRound(league: LeagueState): LeagueState {
  const round = league.currentRound;
  let clubs = [...league.clubs];
  let players = [...league.players];
  const newFeeds: FeedEvent[] = [];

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
    const settled = applyMatchSettlement(simMatch, clubs, players, league.totalRounds);
    clubs = settled.updatedClubs;
    players = settled.updatedPlayers;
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

    return {
      ...league,
      status: 'offseason',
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
    currentRound: round + 1,
    clubs,
    players,
    matches: updatedMatches,
    feed: [...newFeeds, ...league.feed].slice(0, 45),
  };
}
