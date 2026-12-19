import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Clock,
  Flame,
  History,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Wallet,
  X,
} from 'lucide-react';
import type {
  Club,
  LeagueState,
  PackType,
  Player,
  PlayerTier,
  Position,
  PositionLine,
  TransferKind,
} from '../types/game';
import {
  filterMarketPlayers,
  formatExactMoney,
  formatMoneyInputValue,
  getAuctionCompetitionThermometer,
  getClubAvailableBidBudget,
  getClubCommittedBids,
  getClubCommittedDirectOffers,
  getClubMinBidAmount,
  getPlayerAgeStage,
  getPositionFullName,
  getTierLabel,
  isPlayerProtectedRookie,
  LINE_SUBPOSITIONS,
  parseFormattedMoneyInput,
} from '../engine/calculations';
import { getClubStaffLevel } from '../config/staffBalance';
import { getCountryInfo } from '../engine/nationalities';
import {
  getOvrBadgeClass,
  getStatBadgeClass,
  getTierFromOvr,
  PlayerAvatar,
  TIER_STYLES,
} from '../components/PlayerAvatar';
import { ClubCrest } from '../components/ClubCrest';
import { CountryFlag } from '../components/CountryFlag';
import { CurrencyInput } from '../components/CurrencyInput';
import { CustomSelect } from '../components/CustomSelect';
import { PlayerProgressionBadge } from '../components/PlayerProgressionBadge';
import { PlayerStatusBadges } from '../components/PlayerStatusBadges';
import { RangeSlider } from '../components/RangeSlider';
import { ClosedPackVisual } from '../components/packs/PackVisual';
import { PACK_DEFINITIONS, PUBLIC_PACK_TYPES } from '../config/packBalance';
import { DraftLockBadge } from '../components/draft/DraftBadges';
import { PostDraftMarketBanner } from '../components/draft/PostDraftMarketBanner';

interface MarketTabProps {
  league: LeagueState;
  myClub: Club;
  isAdmin: boolean;
  isDemo: boolean;
  busyAction?: string | null;
  classicLiveLocked?: boolean;
  navTarget?: { subTab: MarketSubTab; rivalClubId?: string; nonce: number } | null;
  onConsumeNavTarget?: () => void;
  onPlaceBid: (playerId: string, amount: number) => void;
  onCancelBid: (bidId: string) => void;
  onResolveMarket: () => Promise<boolean> | void;
  onToggleForSale: (playerId: string) => void;
  onRespondCpuOffer: (playerId: string, accept: boolean) => void;
  onSendDirectOffer: (toClubId: string, playerId: string, amount: number) => void;
  onCancelDirectOffer: (offerId: string) => void;
  onRespondDirectOffer: (offerId: string, accept: boolean) => void;
  onOpenPack?: (packId: string) => void;
  // TODO: Quitar prop temporal de pruebas de sobres en Modo Demo
  onDemoOpenPack?: (packType: PackType, forceDiamond?: boolean) => void;
  onSignPrivateScout?: () => void;
  onTogglePostDraftReady?: () => void;
  onAdminClosePostDraftRotation?: () => void;
  onInspectClub: (clubId: string) => void;
}

type MarketSubTab = 'daily' | 'sales' | 'rivals' | 'packs' | 'history';
type MarketSourceFilter = 'all' | 'free' | 'listed';

function getTransferKindMeta(kind: TransferKind): { label: string; badgeClass: string } {
  switch (kind) {
    case 'market_buy':
      return {
        label: 'Fichaje Mercado',
        badgeClass:
          'bg-[#DCFCE7] dark:bg-[#15803D]/25 text-[#166534] dark:text-[#86EFAC] border border-[#86EFAC] dark:border-[#3E8E52]/60',
      };
    case 'cpu_sale':
      return {
        label: 'Venta CPU',
        badgeClass:
          'bg-[#FEF3C7] dark:bg-[#B45309]/25 text-[#92400E] dark:text-[#FDE68A] border border-[#F5C84B] dark:border-[#D97706]/60',
      };
    case 'direct_transfer':
      return {
        label: 'Traspaso',
        badgeClass:
          'bg-[#E0F2FE] dark:bg-[#0284C7]/25 text-[#0369A1] dark:text-[#7DD3FC] border border-[#7DD3FC] dark:border-[#38BDF8]/60',
      };
  }
}

export const MarketTab: React.FC<MarketTabProps> = ({
  league,
  myClub,
  isAdmin,
  isDemo,
  busyAction,
  classicLiveLocked = false,
  navTarget,
  onConsumeNavTarget,
  onPlaceBid,
  onCancelBid,
  onResolveMarket,
  onToggleForSale,
  onRespondCpuOffer,
  onSendDirectOffer,
  onCancelDirectOffer,
  onRespondDirectOffer,
  onOpenPack,
  onDemoOpenPack,
  onSignPrivateScout,
  onTogglePostDraftReady,
  onAdminClosePostDraftRotation,
  onInspectClub,
}) => {
  const pendingPacks = myClub.pendingPacks ?? [];
  const isNegativeBudget = myClub.budget < 0;
  const chiefScoutLevel = getClubStaffLevel(
    myClub.staff,
    'chiefScout',
    Boolean(league.clubStaffEnabled)
  );
  const hasScoutThermometer = chiefScoutLevel >= 1;
  const hasScoutMarketDiscount = chiefScoutLevel >= 3;
  const activePrivateOffer =
    Boolean(league.clubStaffEnabled) && chiefScoutLevel >= 4 && myClub.scoutPrivateOffer
      ? myClub.scoutPrivateOffer
      : null;
  const isArcade = league.gameMode === 'arcade';
  const isPreseason = league.status !== 'active';
  const isDraftActive = league.draftState?.status === 'active';
  // Admin retains manual "Cerrar Pujas y Rotar" ONLY during lobby / offseason when Draft is NOT active
  const canManualRotateMarket = isAdmin && isPreseason && !isDraftActive;
  const isResolvingMarket = busyAction === 'resolve_market';
  const [subTab, setSubTab] = useState<MarketSubTab>('daily');
  const [posFilter, setPosFilter] = useState<'ALL' | PositionLine>('ALL');
  const [specificPosFilter, setSpecificPosFilter] = useState<'ALL' | Position>('ALL');
  const [tierFilter, setTierFilter] = useState<'ALL' | PlayerTier>('ALL');
  const [marketSource, setMarketSource] = useState<MarketSourceFilter>('all');
  const [withinBudgetOnly, setWithinBudgetOnly] = useState(false);
  const [priceRange, setPriceRange] = useState<[number | null, number | null]>([null, null]);
  const [ageRange, setAgeRange] = useState<[number | null, number | null]>([null, null]);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [bidInputs, setBidInputs] = useState<Record<string, string>>({});
  const [offerInputs, setOfferInputs] = useState<Record<string, string>>({});
  const [selectedRivalId, setSelectedRivalId] = useState<string>(() => {
    const firstRival = league.clubs.find((c) => c.id !== myClub.id && c.status === 'approved');
    return firstRival?.id ?? '';
  });
  const [historyScope, setHistoryScope] = useState<'all' | 'mine'>('all');
  const [historyKind, setHistoryKind] = useState<'all' | TransferKind>('all');
  const [historyClubId, setHistoryClubId] = useState<string>('ALL');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [cardFeedback, setCardFeedback] = useState<
    Record<string, { kind: 'ok' | 'err'; text: string }>
  >({});

  // Sync one-shot external navigation (e.g. clicking a rival club in Standings or returning to Mercado Diario)
  useEffect(() => {
    if (!navTarget) return;
    setSubTab(navTarget.subTab);
    if (navTarget.rivalClubId) {
      setSelectedRivalId(navTarget.rivalClubId);
    }
    onConsumeNavTarget?.();
  }, [navTarget, onConsumeNavTarget]);

  const approvedClubs = useMemo(
    () => league.clubs.filter((c) => c.status === 'approved'),
    [league.clubs]
  );
  const approvedClubIds = useMemo(
    () => new Set(approvedClubs.map((c) => c.id)),
    [approvedClubs]
  );

  const allFreeAgents = useMemo(
    () => league.players.filter((p) => p.ownerClubId === null),
    [league.players]
  );

  const clubListedPlayers = useMemo(
    () =>
      league.players.filter(
        (p) => p.ownerClubId !== null && p.isForSale && approvedClubIds.has(p.ownerClubId)
      ),
    [league.players, approvedClubIds]
  );

  const allMarketPool = useMemo(
    () => [...allFreeAgents, ...clubListedPlayers],
    [allFreeAgents, clubListedPlayers]
  );

  const activeSourceFilter: MarketSourceFilter =
    clubListedPlayers.length > 0 ? marketSource : 'all';

  const myPlayers = useMemo(
    () => league.players.filter((p) => p.ownerClubId === myClub.id),
    [league.players, myClub.id]
  );
  const myListedPlayers = myPlayers.filter((p) => p.isForSale);

  const myBids = useMemo(
    () => league.marketBids.filter((b) => b.clubId === myClub.id),
    [league.marketBids, myClub.id]
  );
  const myBidByPlayer = useMemo(() => new Map(myBids.map((b) => [b.playerId, b])), [myBids]);
  const committedBidsTotal = useMemo(
    () => getClubCommittedBids(league.marketBids, myClub.id),
    [league.marketBids, myClub.id]
  );
  const committedOffersTotal = useMemo(
    () => getClubCommittedDirectOffers(league.transferOffers, myClub.id),
    [league.transferOffers, myClub.id]
  );
  const committedTotal = committedBidsTotal + committedOffersTotal;
  const availableBidBudget = useMemo(
    () => getClubAvailableBidBudget(myClub, league.marketBids, undefined, league.transferOffers),
    [myClub, league.marketBids, league.transferOffers]
  );

  const sliderMaxBound = useMemo(() => {
    const highest = allMarketPool.reduce((acc, p) => Math.max(acc, p.marketValue), 0);
    return Math.max(1_000_000, Math.ceil(highest / 100_000) * 100_000);
  }, [allMarketPool]);
  const sliderStep = sliderMaxBound >= 5_000_000 ? 100_000 : 50_000;
  const effectiveMinPrice =
    priceRange[0] !== null ? Math.max(0, Math.min(priceRange[0], sliderMaxBound)) : 0;
  const effectiveMaxPrice =
    priceRange[1] !== null
      ? Math.max(effectiveMinPrice, Math.min(priceRange[1], sliderMaxBound))
      : sliderMaxBound;
  const minPriceFilter = effectiveMinPrice > 0 ? effectiveMinPrice : null;
  const maxPriceFilter = effectiveMaxPrice < sliderMaxBound ? effectiveMaxPrice : null;

  const { minAgeBound, maxAgeBound } = useMemo(() => {
    let lo = 17;
    let hi = 38;
    for (const p of allMarketPool) {
      if (p.age < lo) lo = Math.floor(p.age);
      if (p.age > hi) hi = Math.ceil(p.age);
    }
    return { minAgeBound: lo, maxAgeBound: Math.max(lo + 1, hi) };
  }, [allMarketPool]);
  const effectiveMinAge =
    ageRange[0] !== null ? Math.max(minAgeBound, Math.min(ageRange[0], maxAgeBound)) : minAgeBound;
  const effectiveMaxAge =
    ageRange[1] !== null
      ? Math.max(effectiveMinAge, Math.min(ageRange[1], maxAgeBound))
      : maxAgeBound;
  const minAgeFilter = effectiveMinAge > minAgeBound ? effectiveMinAge : null;
  const maxAgeFilter = effectiveMaxAge < maxAgeBound ? effectiveMaxAge : null;

  const marketPlayers = useMemo(
    () =>
      filterMarketPlayers(league.players, {
        line: posFilter,
        position: specificPosFilter,
        tier: tierFilter,
        withinBudgetOnly,
        availableBudget: availableBidBudget,
        minPrice: minPriceFilter,
        maxPrice: maxPriceFilter,
        minAge: minAgeFilter,
        maxAge: maxAgeFilter,
        includeClubListed: true,
        source: activeSourceFilter,
        approvedClubIds,
      }),
    [
      league.players,
      posFilter,
      specificPosFilter,
      tierFilter,
      withinBudgetOnly,
      availableBidBudget,
      minPriceFilter,
      maxPriceFilter,
      minAgeFilter,
      maxAgeFilter,
      activeSourceFilter,
      approvedClubIds,
    ]
  );

  const sourcePoolForCounts = useMemo(() => {
    if (activeSourceFilter === 'free') return allFreeAgents;
    if (activeSourceFilter === 'listed') return clubListedPlayers;
    return allMarketPool;
  }, [activeSourceFilter, allFreeAgents, clubListedPlayers, allMarketPool]);

  const positionCounts = useMemo(() => {
    const counts = new Map<Position, number>();
    for (const p of sourcePoolForCounts) {
      counts.set(p.position, (counts.get(p.position) ?? 0) + 1);
    }
    return counts;
  }, [sourcePoolForCounts]);

  const hasActiveMarketFilters =
    posFilter !== 'ALL' ||
    specificPosFilter !== 'ALL' ||
    tierFilter !== 'ALL' ||
    activeSourceFilter !== 'all' ||
    withinBudgetOnly ||
    minPriceFilter !== null ||
    maxPriceFilter !== null ||
    minAgeFilter !== null ||
    maxAgeFilter !== null;

  const activeAdvancedFilterCount =
    (tierFilter !== 'ALL' ? 1 : 0) +
    (activeSourceFilter !== 'all' ? 1 : 0) +
    (withinBudgetOnly ? 1 : 0) +
    (minPriceFilter !== null || maxPriceFilter !== null ? 1 : 0) +
    (minAgeFilter !== null || maxAgeFilter !== null ? 1 : 0);

  const clearMarketFilters = () => {
    setPosFilter('ALL');
    setSpecificPosFilter('ALL');
    setTierFilter('ALL');
    setMarketSource('all');
    setWithinBudgetOnly(false);
    setPriceRange([null, null]);
    setAgeRange([null, null]);
  };

  const rivalClubs = useMemo(
    () => approvedClubs.filter((c) => c.id !== myClub.id),
    [approvedClubs, myClub.id]
  );
  const activeRivalId = rivalClubs.some((c) => c.id === selectedRivalId)
    ? selectedRivalId
    : rivalClubs[0]?.id ?? '';
  const activeRival = rivalClubs.find((c) => c.id === activeRivalId);
  const rivalPlayers = useMemo(
    () =>
      league.players
        .filter((p) => p.ownerClubId === activeRivalId)
        .sort((a, b) => b.ovr - a.ovr),
    [activeRivalId, league.players]
  );

  const incomingOffers = league.transferOffers.filter(
    (o) => o.toClubId === myClub.id && o.status === 'pending'
  );
  const myOutgoingOffersAll = useMemo(
    () => league.transferOffers.filter((o) => o.fromClubId === myClub.id),
    [league.transferOffers, myClub.id]
  );
  const pendingOutgoingOffers = useMemo(
    () => myOutgoingOffersAll.filter((o) => o.status === 'pending'),
    [myOutgoingOffersAll]
  );
  const resolvedOutgoingOffers = useMemo(
    () => myOutgoingOffersAll.filter((o) => o.status !== 'pending').slice(0, 8),
    [myOutgoingOffersAll]
  );
  const pendingOutgoingByPlayer = useMemo(
    () => new Map(pendingOutgoingOffers.map((o) => [o.playerId, o])),
    [pendingOutgoingOffers]
  );
  const clubMap = useMemo(() => new Map(league.clubs.map((c) => [c.id, c])), [league.clubs]);
  const playerMap = useMemo(() => new Map(league.players.map((p) => [p.id, p])), [league.players]);

  const handleClubLinkClick = (clubId: string | null) => {
    if (!clubId) return;
    if (clubId === myClub.id) {
      onInspectClub(clubId);
      return;
    }
    if (rivalClubs.some((c) => c.id === clubId)) {
      setSelectedRivalId(clubId);
      setSubTab('rivals');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    onInspectClub(clubId);
  };

  const transferHistory = league.transferHistory ?? [];
  const filteredHistory = useMemo(() => {
    return [...transferHistory]
      .sort((a, b) => b.createdAt - a.createdAt)
      .filter((entry) => {
        if (historyScope === 'mine') {
          const iCompeted = entry.bids?.some((b) => b.clubId === myClub.id) ?? false;
          if (entry.fromClubId !== myClub.id && entry.toClubId !== myClub.id && !iCompeted) {
            return false;
          }
        }
        if (historyKind !== 'all' && entry.kind !== historyKind) return false;
        if (historyClubId !== 'ALL') {
          const clubCompeted = entry.bids?.some((b) => b.clubId === historyClubId) ?? false;
          if (
            entry.fromClubId !== historyClubId &&
            entry.toClubId !== historyClubId &&
            !clubCompeted
          ) {
            return false;
          }
        }
        return true;
      });
  }, [transferHistory, historyScope, historyKind, historyClubId, myClub.id]);

  const setPlayerCardFeedback = (playerId: string, kind: 'ok' | 'err', text: string) => {
    setCardFeedback((prev) => ({ ...prev, [playerId]: { kind, text } }));
  };

  const handleWithdrawBid = (bidId: string, player: Player) => {
    onCancelBid(bidId);
    setBidInputs((prev) => {
      const next = { ...prev };
      delete next[player.id];
      return next;
    });
    setPlayerCardFeedback(player.id, 'ok', 'Puja retirada. Saldo liberado.');
    setFeedback(`Puja retirada por ${player.name}.`);
  };

  const submitBlindBid = (player: Player) => {
    if (isNegativeBudget) {
      const msg = 'Con saldo negativo no puedes realizar nuevas pujas. Vende jugadores o salda deuda.';
      setPlayerCardFeedback(player.id, 'err', msg);
      setFeedback(msg);
      return;
    }
    const existingBid = myBidByPlayer.get(player.id);
    const defaultMin = getClubMinBidAmount(player, myClub, Boolean(league.clubStaffEnabled));
    const rawStr = bidInputs[player.id];
    const parsed =
      rawStr !== undefined
        ? parseFormattedMoneyInput(rawStr)
        : existingBid?.amount ?? defaultMin;

    if (!Number.isFinite(parsed) || parsed < defaultMin) {
      const msg = `La puja mínima es ${formatExactMoney(defaultMin)}${
        hasScoutMarketDiscount ? ' (-5% Ojeador Jefe)' : ' (valor de mercado)'
      }.`;
      setPlayerCardFeedback(player.id, 'err', msg);
      setFeedback(msg);
      return;
    }

    const maxAllowed = getClubAvailableBidBudget(
      myClub,
      league.marketBids,
      player.id,
      league.transferOffers
    );
    if (parsed > maxAllowed) {
      const msg = `Supera tu saldo disponible (${formatExactMoney(maxAllowed)}).`;
      setPlayerCardFeedback(player.id, 'err', msg);
      setFeedback(msg);
      return;
    }

    if (existingBid && parsed === existingBid.amount) {
      setPlayerCardFeedback(
        player.id,
        'ok',
        `Ya tienes una puja de ${formatExactMoney(parsed)}. Cambia el importe o pulsa Retirar.`
      );
      return;
    }

    onPlaceBid(player.id, parsed);
    setBidInputs((prev) => ({ ...prev, [player.id]: formatMoneyInputValue(parsed) }));
    const okMsg = existingBid
      ? `Puja actualizada a ${formatExactMoney(parsed)}.`
      : `Puja ciega de ${formatExactMoney(parsed)} registrada.`;
    setPlayerCardFeedback(player.id, 'ok', okMsg);
    setFeedback(`${okMsg} (${player.name})`);
  };

  const submitDirectOfferForPlayer = (
    targetClub: Club,
    player: Player,
    defaultFactor = 1.18,
    showCardNotice = false
  ) => {
    if (isNegativeBudget) {
      const msg = 'Con saldo negativo no puedes enviar ofertas directas hasta sanear caja.';
      if (showCardNotice) setPlayerCardFeedback(player.id, 'err', msg);
      setFeedback(msg);
      return;
    }
    const existingPending = pendingOutgoingByPlayer.get(player.id);
    const defaultOffer = Math.max(
      10_000,
      Math.round((player.marketValue * defaultFactor) / 10_000) * 10_000
    );
    const rawStr = offerInputs[player.id];
    const parsed =
      rawStr !== undefined
        ? parseFormattedMoneyInput(rawStr)
        : existingPending?.amount ?? defaultOffer;

    const maxAllowedForOffer = getClubAvailableBidBudget(
      myClub,
      league.marketBids,
      undefined,
      league.transferOffers,
      player.id
    );

    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > maxAllowedForOffer) {
      const msg = `Introduce un importe válido dentro de tu saldo disponible (${formatExactMoney(maxAllowedForOffer)}).`;
      if (showCardNotice) setPlayerCardFeedback(player.id, 'err', msg);
      setFeedback(msg);
      return;
    }

    if (existingPending && parsed === existingPending.amount) return;

    onSendDirectOffer(targetClub.id, player.id, parsed);
    setOfferInputs((prev) => ({ ...prev, [player.id]: formatMoneyInputValue(parsed) }));
    const targetTiming = targetClub.isBot
      ? 'Se evaluará en el próximo cierre de mercado.'
      : 'Queda pendiente hasta que el mánager rival responda.';
    const okMsg = existingPending
      ? `Oferta por ${player.name} actualizada a ${formatExactMoney(parsed)}. ${targetTiming}`
      : `Oferta de ${formatExactMoney(parsed)} enviada a ${targetClub.clubName} por ${player.name}. ${targetTiming}`;
    if (showCardNotice) {
      setPlayerCardFeedback(
        player.id,
        'ok',
        existingPending
          ? `Oferta actualizada a ${formatExactMoney(parsed)}.`
          : `Oferta enviada a ${targetClub.clubName}.`
      );
    }
    setFeedback(okMsg);
  };

  const submitRivalOffer = (player: Player) => {
    if (!activeRival) return;
    submitDirectOfferForPlayer(activeRival, player, 1.18, false);
  };

  const handleWithdrawDirectOffer = (
    offerId: string,
    playerId: string,
    playerName: string,
    showCardNotice = false
  ) => {
    onCancelDirectOffer(offerId);
    setOfferInputs((prev) => {
      const next = { ...prev };
      delete next[playerId];
      return next;
    });
    if (showCardNotice) {
      setPlayerCardFeedback(playerId, 'ok', 'Oferta retirada. Saldo liberado.');
    }
    setFeedback(`Oferta retirada por ${playerName}. Saldo liberado.`);
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Post-Draft Market Window Banner (Unified Ready-Check + Admin Close/Rotate) */}
      {league.preseasonMarketState && onTogglePostDraftReady && onAdminClosePostDraftRotation && (
        <PostDraftMarketBanner
          league={league}
          myClub={myClub}
          isAdmin={isAdmin}
          busy={Boolean(busyAction)}
          onToggleReady={onTogglePostDraftReady}
          onAdminCloseRotation={onAdminClosePostDraftRotation}
        />
      )}

      {isDraftActive && (
        <div
          data-testid="market-draft-lock-banner"
          className="px-4 py-3 rounded-xl bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#D97706]/60 flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-[#92400E] dark:text-[#FDE68A]"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Mercado diario en pausa durante el Draft · Se abrirá en la Ventana Post-Draft.
          </span>
        </div>
      )}

      {classicLiveLocked && (
        <div
          data-testid="market-live-lock-banner"
          className="px-4 py-3 rounded-xl bg-[#FEE2E2]/85 dark:bg-[#7F1D1D]/35 border border-[#EF4444]/60 flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-[#991B1B] dark:text-[#FECACA]"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Partido en curso · Cambios bloqueados hasta el final (pujas, ventas y ofertas pausadas).
          </span>
        </div>
      )}

      {/* Header & Sub-Navigation (Responsive 5-tab switcher) */}
      <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-3.5 sm:p-5 space-y-3 sm:space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
              Mercado de Fichajes
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
              {isArcade
                ? `Mercado de ${league.marketSize} jugadores · Se cierra y rota automáticamente con cada jornada (Ready-Check) · Pujas ciegas y traspasos directos`
                : `Mercado de ${league.marketSize} jugadores · Se cierra y rota automáticamente al finalizar cada jornada (${league.matchesPerDay === 2 ? '2 partidos/día' : '1 partido/día'}) · Pujas ciegas y traspasos directos`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isArcade ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/40 text-xs font-semibold text-[var(--accent-bright)]">
                ⚡ Rota automáticamente con el Ready-Check
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]">
                <Clock className="w-3.5 h-3.5 text-[var(--accent-bright)]" />
                Cierre automático tras cada jornada ({league.matchesPerDay}/día)
              </span>
            )}

            {canManualRotateMarket && (
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => {
                  void (async () => {
                    const ok = await onResolveMarket();
                    if (ok !== false) {
                      setFeedback(
                        'Cierre de mercado ejecutado: pujas, ofertas a Bots y ofertas de la CPU procesadas, nuevos jugadores en rotación.'
                      );
                    }
                  })();
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  busyAction
                    ? 'bg-[#1F3429] opacity-65 cursor-not-allowed'
                    : 'bg-[#14201A] hover:bg-[#15803D] dark:bg-[#1F3A2B] dark:hover:bg-[#3E8E52] dark:border dark:border-[#4DA864]/70 cursor-pointer'
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isResolvingMarket ? 'animate-spin' : ''}`} />
                {isResolvingMarket ? 'Cerrando pujas...' : 'Cerrar Pujas y Rotar'}
              </button>
            )}
          </div>
        </div>

        {/* Single clean horizontal scrollable strip on mobile (no orphan 3rd row), inline-flex on sm+ */}
        <div className="flex overflow-x-auto no-scrollbar sm:inline-flex items-center gap-1 p-1 bg-[var(--bg-pill)] border border-[var(--border-inner)] rounded-lg w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setSubTab('daily')}
            className={`shrink-0 px-3 py-2 sm:py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer text-center leading-tight whitespace-nowrap ${
              subTab === 'daily'
                ? 'bg-[var(--bg-card)] dark:bg-[#1E3529] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="hidden sm:inline">Mercado Diario</span>
            <span className="sm:hidden">Diario</span> ({allMarketPool.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('sales')}
            className={`shrink-0 px-3 py-2 sm:py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer text-center leading-tight whitespace-nowrap ${
              subTab === 'sales'
                ? 'bg-[var(--bg-card)] dark:bg-[#1E3529] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="hidden sm:inline">Ventas y Ofertas</span>
            <span className="sm:hidden">Ventas</span> ({myListedPlayers.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('rivals')}
            className={`shrink-0 px-3 py-2 sm:py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer text-center leading-tight whitespace-nowrap ${
              subTab === 'rivals'
                ? 'bg-[var(--bg-card)] dark:bg-[#1E3529] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="hidden sm:inline">Clubes Rivales</span>
            <span className="sm:hidden">Rivales</span>
            {incomingOffers.length > 0 ? ` (${incomingOffers.length})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('packs')}
            data-testid="market-subtab-packs"
            className={`shrink-0 inline-flex items-center justify-center gap-1 px-3 py-2 sm:py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer text-center leading-tight whitespace-nowrap ${
              subTab === 'packs'
                ? 'bg-[var(--bg-card)] dark:bg-[#1E3529] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#CA8A04] dark:text-[#FACC15] shrink-0" />
            <span>Sobres</span>
            {pendingPacks.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[#15803D] dark:bg-[#56D382] text-white dark:text-[#0B140F] font-mono text-[10px] font-extrabold leading-none tabular-nums">
                {pendingPacks.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('history')}
            className={`shrink-0 inline-flex items-center justify-center gap-1 px-3 py-2 sm:py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer text-center leading-tight whitespace-nowrap ${
              subTab === 'history'
                ? 'bg-[var(--bg-card)] dark:bg-[#1E3529] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <History className="w-3.5 h-3.5 shrink-0" />
            <span>Historial</span>
            {transferHistory.length > 0 ? ` (${transferHistory.length})` : ''}
          </button>
        </div>
      </section>

      {isNegativeBudget && (
        <div className="px-4 py-3 rounded-xl bg-[#FEE2E2]/85 dark:bg-[#7F1D1D]/30 border border-[#EF4444]/45 flex items-center gap-3 text-xs sm:text-sm text-[#991B1B] dark:text-[#FECACA]">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            <strong>Saldo en negativo ({formatExactMoney(myClub.budget)}):</strong> las pujas y
            ofertas directas quedan bloqueadas hasta recuperar caja positiva.
          </span>
        </div>
      )}

      {feedback && (
        <div className="px-4 py-3 bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/45 rounded-lg flex items-center justify-between gap-3 text-sm text-[var(--text-primary)]">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar aviso"
            className="p-1 hover:bg-[var(--bg-hover)] rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SUBTAB 1: DAILY BLIND BID MARKET */}
      {subTab === 'daily' && (
        <div className="space-y-4">
          {/* Chief Scout Level 4: Private Agenda Exclusive Player */}
          {activePrivateOffer && (
            <section className="bg-[var(--bg-card)] border border-[var(--accent-primary)]/55 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 shadow-xs">
              <div className="flex items-center gap-3 min-w-0">
                <PlayerAvatar
                  seed={activePrivateOffer.player.avatarSeed}
                  tier={getTierFromOvr(activePrivateOffer.player.ovr)}
                  primaryColor={myClub.primaryColor}
                  secondaryColor={myClub.secondaryColor}
                  size={48}
                />
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--accent-bright)]">
                    <Search className="w-3 h-3" />
                    Agenda Privada · Ojeador Jefe Niv. 4 (exclusivo J{activePrivateOffer.round})
                  </div>
                  <div className="flex items-center gap-1.5 font-semibold text-sm text-[var(--text-primary)] mt-0.5">
                    <CountryFlag code={activePrivateOffer.player.nationality} size={15} />
                    <span className="truncate">{activePrivateOffer.player.name}</span>
                    <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-inner)]">
                      {activePrivateOffer.player.position}
                    </span>
                    <span
                      className={`font-mono text-xs font-bold px-1.5 py-0.5 rounded ${getOvrBadgeClass(
                        activePrivateOffer.player.ovr
                      )}`}
                    >
                      {activePrivateOffer.player.ovr} OVR
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-[var(--text-secondary)] mt-0.5 tabular-nums">
                    {activePrivateOffer.player.age} años · Sin puja rival · Salario{' '}
                    {formatExactMoney(activePrivateOffer.player.seasonSalary)}/t
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={
                  !onSignPrivateScout ||
                  isNegativeBudget ||
                  myClub.budget < activePrivateOffer.price ||
                  Boolean(busyAction)
                }
                onClick={() => onSignPrivateScout?.()}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                  onSignPrivateScout &&
                  !isNegativeBudget &&
                  myClub.budget >= activePrivateOffer.price &&
                  !busyAction
                    ? 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-inner)] cursor-not-allowed'
                }`}
              >
                Fichar ahora ({formatExactMoney(activePrivateOffer.price)})
              </button>
            </section>
          )}
          {/* Active Bids & Available Bidding Balance Strip */}
          {(myBids.length > 0 || committedOffersTotal > 0) && (
            <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">
                  Tus pujas ciegas activas ({myBids.length})
                  {pendingOutgoingOffers.length > 0
                    ? ` · Ofertas directas pendientes (${pendingOutgoingOffers.length})`
                    : ''}{' '}
                  ·{' '}
                  {isArcade
                    ? 'Se resuelven al estar todos Listos'
                    : 'Se resuelven al liquidar la jornada'}
                </span>
                <div className="inline-flex flex-wrap items-center gap-3 font-mono tabular-nums">
                  <span className="text-[var(--text-secondary)]">
                    Comprometido:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {formatExactMoney(committedTotal)}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/40 text-[var(--accent-bright)] font-bold">
                    <Wallet className="w-3 h-3" />
                    Saldo disponible: {formatExactMoney(availableBidBudget)}
                  </span>
                </div>
              </div>
              {myBids.length > 0 && (
                <div className="flex flex-wrap gap-2.5">
                  {myBids.map((bid) => {
                    const pl = playerMap.get(bid.playerId);
                    if (!pl) return null;
                    return (
                      <div
                        key={bid.id}
                        className="flex items-center gap-2.5 px-3 py-2 bg-[var(--bg-elevated)] border border-[var(--border-inner)] rounded-lg text-xs"
                      >
                        <span
                          title={getPositionFullName(pl.position)}
                          className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-inner)] text-[var(--text-primary)]"
                        >
                          {pl.position}
                        </span>
                        <CountryFlag code={pl.nationality} size={14} />
                        <span className="font-semibold text-[var(--text-primary)]">{pl.name}</span>
                        <span className="font-mono font-bold text-[var(--accent-bright)] tabular-nums">
                          {formatExactMoney(bid.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleWithdrawBid(bid.id, pl)}
                          aria-label={`Retirar puja por ${pl.name}`}
                          className="text-[var(--danger-text)] hover:underline cursor-pointer"
                        >
                          Retirar
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Filters: Lines -> Specific Positions, Tiers, Budget Toggle, Max Price (collapsible advanced filters on mobile) */}
          <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-3 sm:p-3.5 space-y-2.5 sm:space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
              {/* Line Filter */}
              <div className="flex items-center gap-1 p-1 bg-[var(--bg-pill)] border border-[var(--border-inner)] rounded-lg">
                {(['ALL', 'POR', 'DEF', 'MED', 'DEL'] as const).map((line) => (
                  <button
                    key={line}
                    type="button"
                    onClick={() => {
                      setPosFilter(line);
                      setSpecificPosFilter('ALL');
                    }}
                    className={`flex-1 sm:flex-none px-2 sm:px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap transition-colors ${
                      posFilter === line
                        ? 'bg-[#14201A] dark:bg-[#1E3529] text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {line === 'ALL' ? 'Todas' : line}
                  </button>
                ))}
              </div>

              {/* Mobile compact advanced-filters toggle + result counter */}
              <div className="flex md:hidden items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                    mobileFiltersOpen || activeAdvancedFilterCount > 0
                      ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)] text-[var(--accent-bright)]'
                      : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>{mobileFiltersOpen ? 'Ocultar filtros' : 'Filtros avanzados'}</span>
                  {activeAdvancedFilterCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[var(--accent-primary)] text-white font-mono text-[10px] leading-none">
                      {activeAdvancedFilterCount}
                    </span>
                  )}
                </button>
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono text-[var(--text-secondary)] tabular-nums">
                    <strong className="text-[var(--text-primary)]">{marketPlayers.length}</strong>/{allMarketPool.length}
                  </span>
                  {hasActiveMarketFilters && (
                    <button
                      type="button"
                      onClick={clearMarketFilters}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Limpiar
                    </button>
                  )}
                </div>
              </div>

              {/* Tier Filter (always visible on md+, collapsible on mobile) */}
              <div
                className={`${
                  mobileFiltersOpen ? 'flex' : 'hidden md:flex'
                } flex-wrap items-center gap-1 p-1 bg-[var(--bg-pill)] border border-[var(--border-inner)] rounded-lg`}
              >
                {(['ALL', 'bronze', 'silver', 'gold', 'diamond'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTierFilter(t)}
                    className={`flex-1 sm:flex-none px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap transition-colors ${
                      tierFilter === t
                        ? 'bg-[var(--accent-primary)] text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {t === 'ALL' ? 'Todos' : getTierLabel(t)}
                  </button>
                ))}
              </div>
            </div>

            {/* Secondary Specific Position Strip (when DEF / MED / DEL selected) */}
            {(posFilter === 'DEF' || posFilter === 'MED' || posFilter === 'DEL') && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] font-semibold text-[var(--text-muted)] mr-1">
                  Posición exacta:
                </span>
                <button
                  type="button"
                  onClick={() => setSpecificPosFilter('ALL')}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                    specificPosFilter === 'ALL'
                      ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)] text-[var(--accent-bright)]'
                      : 'bg-[var(--bg-elevated)] border-[var(--border-inner)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Todas {posFilter}
                </button>
                {LINE_SUBPOSITIONS[posFilter].map((pos) => {
                  const count = positionCounts.get(pos) ?? 0;
                  const active = specificPosFilter === pos;
                  return (
                    <button
                      key={pos}
                      type="button"
                      title={getPositionFullName(pos)}
                      onClick={() => setSpecificPosFilter(pos)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-mono font-semibold cursor-pointer transition-colors ${
                        active
                          ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-white'
                          : count === 0
                            ? 'bg-[var(--bg-elevated)] border-[var(--border-inner)] text-[var(--text-muted)] opacity-50 hover:opacity-80'
                            : 'bg-[var(--bg-elevated)] border-[var(--border-inner)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <span>{pos}</span>
                      <span
                        className={`text-[10px] ${
                          active ? 'text-white/85' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        ({count})
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Budget, Min–Max Price Range Slider, Source Toggle & Active Counter */}
            <div
              className={`${
                mobileFiltersOpen ? 'flex' : 'hidden md:flex'
              } flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pt-2.5 border-t border-[var(--border-inner)]`}
            >
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setWithinBudgetOnly((v) => !v)}
                  title={`Mostrar solo jugadores dentro de tu saldo disponible (${formatExactMoney(availableBidBudget)})`}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                    withinBudgetOnly
                      ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)] text-[var(--accent-bright)]'
                      : 'bg-[var(--bg-elevated)] border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>Dentro de mi presupuesto</span>
                </button>

                <RangeSlider
                  minBound={0}
                  maxBound={sliderMaxBound}
                  step={sliderStep}
                  minValue={effectiveMinPrice}
                  maxValue={effectiveMaxPrice}
                  className="w-full sm:w-auto sm:min-w-[240px]"
                  onChange={(nextMin, nextMax) => {
                    setPriceRange([
                      nextMin <= 0 ? null : nextMin,
                      nextMax >= sliderMaxBound ? null : nextMax,
                    ]);
                  }}
                />

                <RangeSlider
                  label="Rango de edad"
                  minAriaLabel="Edad mínima"
                  maxAriaLabel="Edad máxima"
                  formatRange={(minVal, maxVal) => `${minVal} – ${maxVal} años`}
                  minBound={minAgeBound}
                  maxBound={maxAgeBound}
                  step={1}
                  minValue={effectiveMinAge}
                  maxValue={effectiveMaxAge}
                  className="w-full sm:w-auto sm:min-w-[215px]"
                  onChange={(nextMin, nextMax) => {
                    setAgeRange([
                      nextMin <= minAgeBound ? null : nextMin,
                      nextMax >= maxAgeBound ? null : nextMax,
                    ]);
                  }}
                />

                {clubListedPlayers.length > 0 && (
                  <div className="inline-flex items-center gap-1 p-0.5 bg-[var(--bg-pill)] border border-[var(--border-inner)] rounded-lg text-[11px] font-semibold">
                    {(
                      [
                        ['all', `Todos (${allMarketPool.length})`],
                        ['free', `Libres (${allFreeAgents.length})`],
                        ['listed', `En venta (${clubListedPlayers.length})`],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setMarketSource(key)}
                        className={`px-2 py-1 rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                          activeSourceFilter === key
                            ? 'bg-[var(--bg-card)] dark:bg-[#1E3529] text-[var(--text-primary)] shadow-2xs'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2.5 text-xs shrink-0">
                <span className="font-mono text-[var(--text-secondary)] tabular-nums">
                  Mostrando <strong className="text-[var(--text-primary)]">{marketPlayers.length}</strong>{' '}
                  de {allMarketPool.length}
                </span>
                {hasActiveMarketFilters && (
                  <button
                    type="button"
                    onClick={clearMarketFilters}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Limpiar filtros
                  </button>
                )}
              </div>
            </div>
          </div>

          {marketPlayers.length === 0 ? (
            <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl px-6 py-12 text-center space-y-2.5">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                No hay jugadores en el mercado que coincidan con tus filtros.
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Prueba a ampliar el rango de precio, la edad o cambiar de posición.
              </p>
              {hasActiveMarketFilters && (
                <button
                  type="button"
                  onClick={clearMarketFilters}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Limpiar filtros
                </button>
              )}
            </div>
          ) : (
          /* Market Players Grid (Free Agents + Club-Listed "En Venta" Players) */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {marketPlayers.map((p) => {
              const tier = getTierFromOvr(p.ovr);
              const tierTheme = TIER_STYLES[tier];
              const ownerClub = p.ownerClubId ? clubMap.get(p.ownerClubId) ?? null : null;
              const isOwnListed = ownerClub?.id === myClub.id;
              const isRivalListed = Boolean(ownerClub && !isOwnListed);

              const existingBid = myBidByPlayer.get(p.id);
              const minBidForClub = getClubMinBidAmount(p, myClub, Boolean(league.clubStaffEnabled));
              const defaultBid = minBidForClub;
              const hasEditedBid = bidInputs[p.id] !== undefined;
              const displayedBidValue =
                bidInputs[p.id] ?? formatMoneyInputValue(existingBid?.amount ?? defaultBid);
              const parsedBidInput = parseFormattedMoneyInput(displayedBidValue);
              const isSameAsActiveBid = Boolean(existingBid && parsedBidInput === existingBid.amount);
              const maxAllowedBid = getClubAvailableBidBudget(
                myClub,
                league.marketBids,
                p.id,
                league.transferOffers
              );
              const bidBelowMin = !Number.isFinite(parsedBidInput) || parsedBidInput < minBidForClub;
              const bidExceedsBudget =
                Number.isFinite(parsedBidInput) && parsedBidInput > maxAllowedBid;
              const canBid =
                !isDraftActive &&
                !classicLiveLocked &&
                !isNegativeBudget &&
                !isSameAsActiveBid &&
                !bidBelowMin &&
                !bidExceedsBudget;
              const liveBidErrorHint =
                !isSameAsActiveBid && hasEditedBid
                  ? bidBelowMin
                    ? `Mínimo ${formatExactMoney(minBidForClub)}`
                    : bidExceedsBudget
                      ? `Supera tu saldo disponible (${formatExactMoney(maxAllowedBid)})`
                      : null
                  : null;
              const competitionThermo =
                !ownerClub && hasScoutThermometer
                  ? getAuctionCompetitionThermometer(league.marketBids, p.id)
                  : null;

              const existingDirectOffer = pendingOutgoingByPlayer.get(p.id);
              const defaultDirectOffer = Math.max(
                10_000,
                Math.round(p.marketValue / 10_000) * 10_000
              );
              const displayedOfferValue =
                offerInputs[p.id] ??
                formatMoneyInputValue(existingDirectOffer?.amount ?? defaultDirectOffer);
              const parsedOfferInput = parseFormattedMoneyInput(displayedOfferValue);
              const isSameAsActiveOffer = Boolean(
                existingDirectOffer && parsedOfferInput === existingDirectOffer.amount
              );
              const maxAllowedDirectOffer = getClubAvailableBidBudget(
                myClub,
                league.marketBids,
                undefined,
                league.transferOffers,
                p.id
              );
              const canAffordOffer =
                Number.isFinite(parsedOfferInput) &&
                parsedOfferInput > 0 &&
                parsedOfferInput <= maxAllowedDirectOffer;

              const cardNotice = cardFeedback[p.id];

              return (
                <article
                  key={p.id}
                  className={`border rounded-xl p-4 flex flex-col justify-between gap-4 shadow-2xs ${tierTheme.cardBg}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <PlayerAvatar
                          seed={p.avatarSeed}
                          tier={tier}
                          primaryColor={ownerClub ? ownerClub.primaryColor : '#334155'}
                          secondaryColor={ownerClub ? ownerClub.secondaryColor : '#F8FAFC'}
                          size={48}
                        />
                        <div className="min-w-0">
                          <h3 className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)] min-w-0">
                            <CountryFlag code={p.nationality} size={16} />
                            <span className="truncate">{p.name}</span>
                          </h3>
                          <div className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5 flex-wrap">
                            <span
                              title={getPositionFullName(p.position)}
                              className="font-mono font-bold text-[var(--text-primary)] underline decoration-dotted underline-offset-2 cursor-help"
                            >
                              {p.position}
                            </span>
                            <span>·</span>
                            <span
                              title={`${getCountryInfo(p.nationality).name} · ${getPlayerAgeStage(p.age).label}`}
                              className="font-mono tabular-nums cursor-help"
                            >
                              {p.age} años
                            </span>
                            <span>·</span>
                            <span className={`font-semibold ${tierTheme.badgeText}`}>
                              {getTierLabel(tier)}
                            </span>
                            <PlayerStatusBadges player={p} compact />
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`font-mono text-xl font-bold tabular-nums leading-none px-2 py-1 rounded-lg ${getOvrBadgeClass(
                            p.ovr
                          )}`}
                        >
                          {p.ovr}
                        </div>
                        <div className="text-[10px] font-mono text-[var(--text-muted)] mt-1">OVR</div>
                      </div>
                    </div>

                    {/* Club-Listed "En Venta" Ownership Banner */}
                    {ownerClub && (
                      <div className="mt-2.5 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)]/90 border border-[var(--border-inner)] text-[11px]">
                        <button
                          type="button"
                          onClick={() => handleClubLinkClick(ownerClub.id)}
                          title={isOwnListed ? 'Ver en Plantilla' : `Ver plantilla de ${ownerClub.clubName}`}
                          className="inline-flex items-center gap-1.5 min-w-0 font-semibold text-[var(--text-primary)] hover:text-[var(--accent-bright)] hover:underline cursor-pointer"
                        >
                          <ClubCrest
                            shortName={ownerClub.shortName}
                            primaryColor={ownerClub.primaryColor}
                            secondaryColor={ownerClub.secondaryColor}
                            crest={ownerClub.crest}
                            size={18}
                          />
                          <span className="truncate">{ownerClub.clubName}</span>
                        </button>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] dark:bg-[#B45309]/25 border border-[#F5C84B] dark:border-[#D97706]/50 text-[#92400E] dark:text-[#FDE68A] text-[10px] font-semibold shrink-0">
                          <Tag className="w-2.5 h-2.5" />
                          {isOwnListed ? 'En venta · Tuyo' : 'En venta'}
                        </span>
                      </div>
                    )}

                    {/* 5 Base Stats Row with Tier-Tinted High-Stat Badges */}
                    <div className="mt-3 pt-2.5 border-t border-black/8 dark:border-white/10 grid grid-cols-5 gap-1.5 text-center font-mono text-xs tabular-nums">
                      {(
                        [
                          ['ATQ', p.stats.atk],
                          ['DEF', p.stats.def],
                          ['POR', p.stats.gk],
                          ['PAS', p.stats.pas],
                          ['REG', p.stats.dri],
                        ] as const
                      ).map(([label, val]) => (
                        <div key={label} className="flex flex-col items-center gap-0.5">
                          <div className="text-[10px] text-[var(--text-secondary)]">{label}</div>
                          <div className={`w-full py-0.5 rounded text-xs ${getStatBadgeClass(val)}`}>
                            {val}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
                      <span>
                        Valor: {formatExactMoney(p.marketValue)}
                        {!ownerClub && hasScoutMarketDiscount && (
                          <span className="ml-1 text-[10px] text-[var(--accent-bright)] font-sans font-semibold">
                            (-5% Ojeador)
                          </span>
                        )}
                      </span>
                      <span>Salario: {formatExactMoney(p.seasonSalary)}/t</span>
                    </div>

                    {/* Chief Scout Lv1+: Qualitative Auction Competition Thermometer (never reveals amounts/rivals) */}
                    {competitionThermo && (
                      <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-[var(--text-muted)] inline-flex items-center gap-1">
                          <Search className="w-3 h-3" />
                          Interés mercado:
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            competitionThermo.level === 'hot'
                              ? 'bg-[#FEE2E2] dark:bg-[#7F1D1D]/40 border-[#EF4444]/45 text-[#991B1B] dark:text-[#FCA5A5]'
                              : competitionThermo.level === 'interest'
                                ? 'bg-[#FEF3C7] dark:bg-[#2B2210] border-[#D97706]/45 text-[#92400E] dark:text-[#F5C451]'
                                : 'bg-[#DCFCE7]/80 dark:bg-[#123022] border-[#15803D]/35 text-[#15803D] dark:text-[#56D382]'
                          }`}
                        >
                          {competitionThermo.level === 'hot' && <Flame className="w-2.5 h-2.5" />}
                          {competitionThermo.label}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Card Action Footer: Own Listed / Rival Club Direct Offer / Free Agent Blind Bid */}
                  {isOwnListed ? (
                    <div className="space-y-2 pt-2 border-t border-black/8 dark:border-white/10">
                      <div className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-inner)]">
                        <span className="text-[var(--text-secondary)] truncate">
                          {p.cpuOfferAmount !== null
                            ? `Oferta CPU lista: ${formatExactMoney(p.cpuOfferAmount)}`
                            : 'Visible para otros mánagers'}
                        </span>
                        {p.cpuOfferAmount !== null ? (
                          <button
                            type="button"
                            onClick={() => setSubTab('sales')}
                            className="px-2 py-0.5 rounded bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white font-semibold cursor-pointer shrink-0"
                          >
                            Ver oferta
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onToggleForSale(p.id);
                              setFeedback(`${p.name} retirado de la lista de venta.`);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold cursor-pointer shrink-0"
                          >
                            <X className="w-3 h-3" />
                            Retirar
                          </button>
                        )}
                      </div>
                    </div>
                  ) : isRivalListed && ownerClub ? (
                    <div className="space-y-2 pt-2 border-t border-black/8 dark:border-white/10">
                      {existingDirectOffer && (
                        <div className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded-lg bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/40">
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent-bright)] font-mono tabular-nums">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            Tu oferta: {formatExactMoney(existingDirectOffer.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleWithdrawDirectOffer(existingDirectOffer.id, p.id, p.name, true)
                            }
                            aria-label={`Retirar oferta por ${p.name}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FEE2E2] hover:bg-[#FECACA] dark:bg-[#991B1B]/45 dark:hover:bg-[#991B1B]/65 text-[#991B1B] dark:text-[#FCA5A5] font-semibold transition-colors cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                            Retirar
                          </button>
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <label htmlFor={`market-offer-${p.id}`} className="sr-only">
                          Oferta directa por {p.name}
                        </label>
                        <CurrencyInput
                          id={`market-offer-${p.id}`}
                          value={displayedOfferValue}
                          onChange={(val) => {
                            setOfferInputs((prev) => ({ ...prev, [p.id]: val }));
                            setCardFeedback((prev) => {
                              if (!prev[p.id]) return prev;
                              const next = { ...prev };
                              delete next[p.id];
                              return next;
                            });
                          }}
                          ariaLabel={`Oferta directa por ${p.name}`}
                          wrapperClassName="w-full min-w-0"
                          className="w-full min-w-0 pr-2.5 py-2 min-h-[42px] sm:min-h-0 text-base sm:text-xs font-mono tabular-nums bg-white/90 dark:bg-[#17281F] border border-[var(--border-subtle)] rounded-lg text-[var(--text-primary)]"
                        />
                        <button
                          type="button"
                          disabled={isSameAsActiveOffer}
                          onClick={() => submitDirectOfferForPlayer(ownerClub, p, 1.0, true)}
                          title={
                            isSameAsActiveOffer
                              ? 'Cambia el importe para actualizar tu oferta, o pulsa Retirar'
                              : canAffordOffer
                                ? `Enviar oferta directa a ${ownerClub.clubName}`
                                : `Saldo disponible insuficiente (${formatExactMoney(maxAllowedDirectOffer)})`
                          }
                          className={`inline-flex items-center justify-center gap-1 px-3 py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                            isSameAsActiveOffer
                              ? 'bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)] cursor-not-allowed'
                              : canAffordOffer
                                ? 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer'
                                : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)] cursor-pointer'
                          }`}
                        >
                          <Send className="w-3 h-3" />
                          {existingDirectOffer
                            ? isSameAsActiveOffer
                              ? 'Enviada'
                              : 'Actualizar'
                            : 'Ofertar'}
                        </button>
                      </div>

                      {cardNotice && (
                        <div
                          className={`text-[11px] leading-snug ${
                            cardNotice.kind === 'err'
                              ? 'text-[var(--danger-text)] font-medium'
                              : 'text-[var(--accent-bright)]'
                          }`}
                        >
                          {cardNotice.text}
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Blind Bid Form (Free Agents) */
                    <div className="space-y-2 pt-2 border-t border-black/8 dark:border-white/10">
                      {existingBid && (
                        <div className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded-lg bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/40">
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent-bright)] font-mono tabular-nums">
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            Tu puja: {formatExactMoney(existingBid.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleWithdrawBid(existingBid.id, p)}
                            aria-label={`Retirar puja por ${p.name}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FEE2E2] hover:bg-[#FECACA] dark:bg-[#991B1B]/45 dark:hover:bg-[#991B1B]/65 text-[#991B1B] dark:text-[#FCA5A5] font-semibold transition-colors cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                            Retirar
                          </button>
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <label htmlFor={`bid-${p.id}`} className="sr-only">
                          Importe de puja por {p.name}
                        </label>
                        <CurrencyInput
                          id={`bid-${p.id}`}
                          value={displayedBidValue}
                          onChange={(val) => {
                            setBidInputs((prev) => ({ ...prev, [p.id]: val }));
                            setCardFeedback((prev) => {
                              if (!prev[p.id]) return prev;
                              const next = { ...prev };
                              delete next[p.id];
                              return next;
                            });
                          }}
                          ariaLabel={`Importe de puja por ${p.name}`}
                          wrapperClassName="w-full min-w-0"
                          className="w-full min-w-0 pr-2.5 py-2 min-h-[42px] sm:min-h-0 text-base sm:text-xs font-mono tabular-nums bg-white/90 dark:bg-[#17281F] border border-[var(--border-subtle)] rounded-lg text-[var(--text-primary)]"
                        />
                        <button
                          type="button"
                          disabled={!canBid}
                          onClick={() => submitBlindBid(p)}
                          title={
                            isSameAsActiveBid
                              ? 'Cambia el importe para actualizar tu puja, o pulsa Retirar para cancelarla'
                              : bidBelowMin
                                ? `Mínimo ${formatExactMoney(p.marketValue)}`
                                : bidExceedsBudget
                                  ? `Supera tu saldo disponible (${formatExactMoney(maxAllowedBid)})`
                                  : `Registrar puja de ${formatExactMoney(parsedBidInput)}`
                          }
                          className={`px-3.5 py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                            canBid
                              ? 'bg-[#15803D] hover:bg-[#166534] dark:bg-[#3E8E52] dark:hover:bg-[#4DA864] text-white cursor-pointer'
                              : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)] opacity-70 cursor-not-allowed'
                          }`}
                        >
                          {existingBid ? (isSameAsActiveBid ? 'Pujado' : 'Actualizar') : 'Pujar'}
                        </button>
                      </div>

                      {liveBidErrorHint && !cardNotice && (
                        <div className="text-[11px] leading-snug text-[#B45309] dark:text-[#FBBF24] font-medium">
                          {liveBidErrorHint}
                        </div>
                      )}

                      {cardNotice && (
                        <div
                          className={`text-[11px] leading-snug ${
                            cardNotice.kind === 'err'
                              ? 'text-[var(--danger-text)] font-medium'
                              : 'text-[var(--accent-bright)]'
                          }`}
                        >
                          {cardNotice.text}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: PLAYER SALES, HUMAN OFFERS & DEFERRED CPU OFFERS */}
      {subTab === 'sales' && (
        <div className="space-y-4">
          {incomingOffers.length > 0 && (
            <section className="bg-[var(--bg-card)] border border-[var(--accent-primary)]/40 rounded-xl p-4 sm:p-5 space-y-3">
              <h3 className="font-display text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
                Ofertas Recibidas de otros Mánagers ({incomingOffers.length})
              </h3>
              <div className="space-y-2">
                {incomingOffers.map((off) => {
                  const from = clubMap.get(off.fromClubId);
                  const pl = playerMap.get(off.playerId);
                  if (!from || !pl) return null;
                  return (
                    <div
                      key={off.id}
                      className="p-3 bg-[var(--bg-elevated)] border border-[var(--border-inner)] rounded-lg flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2 text-sm text-[var(--text-primary)] flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleClubLinkClick(from.id)}
                          title="Ver plantilla en Clubes Rivales"
                          className="inline-flex items-center gap-1.5 font-bold hover:text-[var(--accent-bright)] hover:underline cursor-pointer"
                        >
                          <ClubCrest
                            shortName={from.shortName}
                            primaryColor={from.primaryColor}
                            secondaryColor={from.secondaryColor}
                            crest={from.crest}
                            size={18}
                          />
                          <span>{from.clubName}</span>
                        </button>
                        <span>ofrece</span>
                        <strong className="font-mono text-[var(--accent-bright)] tabular-nums">
                          {formatExactMoney(off.amount)}
                        </strong>
                        <span>
                          por <strong>{pl.name}</strong> ({pl.position} · {pl.ovr} OVR)
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={myPlayers.length <= 11}
                          onClick={() => onRespondDirectOffer(off.id, true)}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg ${
                            myPlayers.length <= 11
                              ? 'bg-[var(--bg-card)] text-[var(--text-muted)] cursor-not-allowed'
                              : 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          Aceptar
                        </button>
                        <button
                          type="button"
                          onClick={() => onRespondDirectOffer(off.id, false)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          Rechazar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border-inner)]">
              <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                Ventas y Ofertas
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Marca jugadores como &quot;En Venta&quot; para mostrarlos en el Mercado Diario ante otros mánagers y recibir oferta de la CPU en el próximo cierre. Debes conservar al menos 11 futbolistas.
              </p>
            </div>

            <div className="divide-y divide-[var(--border-inner)]">
              {myPlayers
                .slice()
                .sort((a, b) => Number(b.isForSale) - Number(a.isForSale) || b.ovr - a.ovr)
                .map((p) => {
                  const tier = getTierFromOvr(p.ovr);
                  const tierTheme = TIER_STYLES[tier];
                  return (
                    <div
                      key={p.id}
                      className={`px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors ${tierTheme.rowBg}`}
                    >
                      <div className="flex items-center gap-3">
                        <PlayerAvatar
                          seed={p.avatarSeed}
                          tier={tier}
                          primaryColor={myClub.primaryColor}
                          secondaryColor={myClub.secondaryColor}
                          size={40}
                        />
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 font-semibold text-sm text-[var(--text-primary)]">
                            <CountryFlag code={p.nationality} size={15} />
                            <span>{p.name}</span>
                            <PlayerStatusBadges player={p} />
                          </div>
                          <div className="text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                            <span
                              title={getPositionFullName(p.position)}
                              className="font-bold text-[var(--text-primary)] cursor-help"
                            >
                              {p.position}
                            </span>{' '}
                            · {p.age} años · {p.ovr} OVR · Valor {formatExactMoney(p.marketValue)}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        {p.isForSale && p.cpuOfferAmount !== null ? (
                          <>
                            <div className="text-right mr-1">
                              <div className="text-[11px] text-[var(--text-secondary)]">
                                Oferta CPU
                              </div>
                              <div className="font-mono text-sm font-bold text-[var(--accent-bright)] tabular-nums">
                                {formatExactMoney(p.cpuOfferAmount)}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={myPlayers.length <= 11}
                              onClick={() => {
                                onRespondCpuOffer(p.id, true);
                                setFeedback(
                                  `Vendiste a ${p.name} a la CPU por ${formatExactMoney(p.cpuOfferAmount!)}.`
                                );
                              }}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg ${
                                myPlayers.length <= 11
                                  ? 'bg-[var(--bg-elevated)] text-[var(--text-muted)] cursor-not-allowed'
                                  : 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                              Aceptar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onRespondCpuOffer(p.id, false);
                                setFeedback(
                                  `Oferta de la CPU rechazada por ${p.name}. Recibirás una nueva oferta en el próximo cierre de mercado.`
                                );
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              Rechazar
                            </button>
                          </>
                        ) : p.isForSale ? (
                          <>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FEF3C7] dark:bg-[#B45309]/25 border border-[#F5C84B] dark:border-[#D97706]/50 text-[#92400E] dark:text-[#FDE68A] text-[11px] font-semibold">
                              <Clock className="w-3 h-3" />
                              En venta · Ofertas en el próximo cierre
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                onToggleForSale(p.id);
                                setFeedback(`${p.name} retirado de la lista de venta.`);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              Retirar de la venta
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onToggleForSale(p.id);
                              if (!p.retiringAfterSeason && !p.isFranchisePlayer && !isPlayerProtectedRookie(p)) {
                                setFeedback(
                                  `${p.name} puesto en venta. Ya aparece en el Mercado Diario para otros mánagers y recibirá oferta en el próximo cierre.`
                                );
                              }
                            }}
                            title={
                              isPlayerProtectedRookie(p)
                                ? 'Protegido Draft: intransferible durante 1 temporada'
                                : undefined
                            }
                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                              isPlayerProtectedRookie(p)
                                ? 'bg-[var(--bg-elevated)] border border-[#D97706]/55 text-[var(--text-secondary)]'
                                : 'bg-[#14201A] hover:bg-[#15803D] dark:bg-[#1F3A2B] dark:hover:bg-[#3E8E52] dark:border dark:border-[#4DA864]/70 text-white'
                            }`}
                          >
                            {isPlayerProtectedRookie(p) && <DraftLockBadge size={14} />}
                            <span>Poner en Venta</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>
        </div>
      )}

      {/* SUBTAB 3: RIVAL SQUADS & DIRECT MANAGER OFFERS (NO BUYOUT CLAUSES) */}
      {subTab === 'rivals' && (
        <div className="space-y-5">
          {/* Compact Available Balance Bar for Direct Offers */}
          <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[var(--text-secondary)]">
              Las ofertas a <strong className="text-[var(--text-primary)]">Bots IA</strong> se evalúan en el próximo cierre de mercado; a mánagers humanos, cuando respondan.
            </span>
            <div className="inline-flex flex-wrap items-center gap-3 font-mono tabular-nums">
              {committedTotal > 0 && (
                <span className="text-[var(--text-secondary)]">
                  Comprometido:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {formatExactMoney(committedTotal)}
                  </strong>
                </span>
              )}
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/40 text-[var(--accent-bright)] font-bold">
                <Wallet className="w-3 h-3" />
                Disponible: {formatExactMoney(availableBidBudget)}
              </span>
            </div>
          </div>

          {/* Incoming Direct Offers */}
          {incomingOffers.length > 0 && (
            <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-5 space-y-3">
              <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                Ofertas Recibidas por tus Jugadores
              </h3>
              {incomingOffers.map((off) => {
                const from = clubMap.get(off.fromClubId);
                const pl = playerMap.get(off.playerId);
                if (!from || !pl) return null;
                return (
                  <div
                    key={off.id}
                    className="p-3 bg-[var(--bg-elevated)] border border-[var(--border-inner)] rounded-lg flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="text-sm text-[var(--text-primary)]">
                      <button
                        type="button"
                        onClick={() => handleClubLinkClick(from.id)}
                        title="Ver plantilla en Clubes Rivales"
                        className="font-bold hover:text-[var(--accent-bright)] hover:underline cursor-pointer"
                      >
                        {from.clubName}
                      </button>{' '}
                      ofrece{' '}
                      <strong className="font-mono text-[var(--accent-bright)]">
                        {formatExactMoney(off.amount)}
                      </strong>{' '}
                      por <strong>{pl.name}</strong> ({pl.position} · {pl.ovr} OVR)
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onRespondDirectOffer(off.id, true)}
                        className="px-3 py-1.5 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        Aceptar Traspaso
                      </button>
                      <button
                        type="button"
                        onClick={() => onRespondDirectOffer(off.id, false)}
                        className="px-3 py-1.5 bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        Rechazar
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* Rival Club Selector & Roster */}
          <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl">
            <div className="px-5 py-4 border-b border-[var(--border-inner)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                  Negociación Directa con Clubes Rivales
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Sin cláusulas de rescisión: puedes modificar o retirar tus ofertas pendientes antes de que se resuelvan.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  Club rival:
                </span>
                <CustomSelect
                  ariaLabel="Club rival"
                  compact
                  className="w-full sm:w-auto sm:min-w-[220px]"
                  value={activeRivalId}
                  onChange={setSelectedRivalId}
                  options={rivalClubs.map((c) => ({
                    value: c.id,
                    label: c.clubName,
                    sublabel: c.isBot ? 'Bot IA' : c.managerName,
                  }))}
                />
              </div>
            </div>

            {activeRival && (
              <div className="divide-y divide-[var(--border-inner)]">
                {rivalPlayers.map((p) => {
                  const defaultOffer = Math.round((p.marketValue * 1.18) / 10_000) * 10_000;
                  const tier = getTierFromOvr(p.ovr);
                  const tierTheme = TIER_STYLES[tier];
                  const activePendingOffer = pendingOutgoingByPlayer.get(p.id);
                  const displayedOffer =
                    offerInputs[p.id] ??
                    formatMoneyInputValue(activePendingOffer?.amount ?? defaultOffer);
                  const parsedOffer = parseFormattedMoneyInput(displayedOffer);
                  const unchangedOffer = Boolean(
                    activePendingOffer && parsedOffer === activePendingOffer.amount
                  );

                  return (
                    <div
                      key={p.id}
                      className={`px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                        activePendingOffer
                          ? 'bg-[var(--bg-highlight)]/75 ring-1 ring-inset ring-[var(--accent-primary)]/40'
                          : tierTheme.rowBg
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <PlayerAvatar
                          seed={p.avatarSeed}
                          tier={tier}
                          primaryColor={activeRival.primaryColor}
                          secondaryColor={activeRival.secondaryColor}
                          size={38}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 font-semibold text-sm text-[var(--text-primary)]">
                            <CountryFlag code={p.nationality} size={15} />
                            <span className="truncate">{p.name}</span>
                            <PlayerStatusBadges player={p} />
                            <PlayerProgressionBadge player={p} />
                            {activePendingOffer && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] dark:bg-[#B45309]/30 border border-[#F5C84B] dark:border-[#D97706]/60 text-[#92400E] dark:text-[#FDE68A] text-[10px] font-mono font-bold whitespace-nowrap">
                                Oferta activa: {formatExactMoney(activePendingOffer.amount)} · Pendiente
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                            <span
                              title={getPositionFullName(p.position)}
                              className="font-bold text-[var(--text-primary)] cursor-help"
                            >
                              {p.position}
                            </span>{' '}
                            · {p.age} años · {p.ovr} OVR ({getTierLabel(tier)}) · Valor{' '}
                            {formatExactMoney(p.marketValue)}
                          </div>
                        </div>
                      </div>

                      {p.isFranchisePlayer ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#D97706] dark:border-[#7A5B1A] text-[#92400E] dark:text-[#F5C451] text-xs font-bold whitespace-nowrap">
                          ★ Insignia · Intransferible
                        </span>
                      ) : isPlayerProtectedRookie(p) ? (
                        <span
                          title="Contrato Rookie activo: intransferible durante 1 temporada (incluida la ventana post-Draft)."
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#DCFCE7] dark:bg-[#1A3526] border border-[#15803D]/55 dark:border-[#56D382]/55 text-[#15803D] dark:text-[#56D382] text-xs font-bold whitespace-nowrap"
                        >
                          <DraftLockBadge size={16} />
                          <span>Protegido Draft · Intransferible</span>
                        </span>
                      ) : p.retiringAfterSeason ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FEF3C7] dark:bg-[#92400E]/25 border border-[#F5C84B] dark:border-[#D97706]/55 text-[#92400E] dark:text-[#FDE68A] text-xs font-semibold whitespace-nowrap">
                          ⏳ Se retira al final de temporada
                        </span>
                      ) : (
                        <div className="flex items-center gap-2 w-full sm:w-auto">
                          <label htmlFor={`offer-${p.id}`} className="sr-only">
                            Oferta por {p.name}
                          </label>
                          <CurrencyInput
                            id={`offer-${p.id}`}
                            value={displayedOffer}
                            onChange={(val) => setOfferInputs((prev) => ({ ...prev, [p.id]: val }))}
                            ariaLabel={`Oferta por ${p.name}`}
                            wrapperClassName="flex-1 sm:flex-none sm:w-36"
                            className="w-full pr-2.5 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-base sm:text-xs font-mono tabular-nums bg-white/90 dark:bg-[#17281F] border border-[var(--border-subtle)] rounded-lg text-[var(--text-primary)]"
                          />
                          <button
                            type="button"
                            disabled={unchangedOffer}
                            onClick={() => submitRivalOffer(p)}
                            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                              unchangedOffer
                                ? 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)] cursor-not-allowed'
                                : 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer'
                            }`}
                          >
                            <Send className="w-3.5 h-3.5" />
                            {activePendingOffer ? 'Actualizar' : 'Ofertar'}
                          </button>
                          {activePendingOffer && (
                            <button
                              type="button"
                              onClick={() =>
                                handleWithdrawDirectOffer(activePendingOffer.id, p.id, p.name)
                              }
                              title="Retirar oferta"
                              aria-label={`Retirar oferta por ${p.name}`}
                              className="inline-flex items-center justify-center gap-1 px-2.5 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 rounded-lg border border-[#EF4444]/40 bg-[var(--bg-card)] hover:bg-[#FEE2E2] dark:hover:bg-[#7F1D1D]/35 text-[var(--danger-text)] text-xs font-semibold cursor-pointer transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Quitar</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Outgoing Offers History (Pending separated from Resolved) */}
          {(pendingOutgoingOffers.length > 0 || resolvedOutgoingOffers.length > 0) && (
            <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-5 space-y-4">
              <h4 className="font-display text-xl font-bold text-[var(--text-primary)]">
                Tus Ofertas Enviadas
              </h4>

              {pendingOutgoingOffers.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#B45309] dark:text-[#FDE68A]">
                    Pendientes ({pendingOutgoingOffers.length})
                  </div>
                  <div className="divide-y divide-[var(--border-inner)] border border-[var(--border-inner)] rounded-lg overflow-hidden text-xs">
                    {pendingOutgoingOffers.map((off) => {
                      const to = clubMap.get(off.toClubId);
                      const pl = playerMap.get(off.playerId);
                      return (
                        <div
                          key={off.id}
                          className="px-3.5 py-2.5 bg-[var(--bg-highlight)]/45 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {to && (
                              <ClubCrest
                                primaryColor={to.primaryColor}
                                secondaryColor={to.secondaryColor}
                                shortName={to.shortName}
                                crest={to.crest}
                                crestShape={to.crestShape}
                                crestPattern={to.crestPattern}
                                size={20}
                              />
                            )}
                            <span className="text-[var(--text-primary)] truncate">
                              <strong>{pl?.name ?? 'Jugador'}</strong> (
                              {to ? (
                                <button
                                  type="button"
                                  onClick={() => handleClubLinkClick(to.id)}
                                  title="Ver plantilla en Clubes Rivales"
                                  className="hover:text-[var(--accent-bright)] hover:underline cursor-pointer"
                                >
                                  {to.clubName}
                                </button>
                              ) : (
                                'Club'
                              )}
                              ) ·{' '}
                              <strong className="font-mono text-[var(--accent-bright)]">
                                {formatExactMoney(off.amount)}
                              </strong>
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] dark:bg-[#B45309]/30 text-[#92400E] dark:text-[#FDE68A] text-[10px] font-bold">
                              Pendiente
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleWithdrawDirectOffer(
                                  off.id,
                                  off.playerId,
                                  pl?.name ?? 'Jugador'
                                )
                              }
                              className="text-[var(--danger-text)] font-semibold hover:underline cursor-pointer"
                            >
                              Retirar
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {resolvedOutgoingOffers.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Resueltas ({resolvedOutgoingOffers.length})
                  </div>
                  <div className="divide-y divide-[var(--border-inner)] text-xs">
                    {resolvedOutgoingOffers.map((off) => {
                      const to = clubMap.get(off.toClubId);
                      const pl = playerMap.get(off.playerId);
                      return (
                        <div
                          key={off.id}
                          className="flex items-center justify-between py-2 gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {to && (
                              <ClubCrest
                                primaryColor={to.primaryColor}
                                secondaryColor={to.secondaryColor}
                                shortName={to.shortName}
                                crest={to.crest}
                                crestShape={to.crestShape}
                                crestPattern={to.crestPattern}
                                size={20}
                              />
                            )}
                            <span className="text-[var(--text-secondary)] truncate">
                              {pl?.name ?? 'Jugador'} (
                              {to ? (
                                <button
                                  type="button"
                                  onClick={() => handleClubLinkClick(to.id)}
                                  title="Ver plantilla en Clubes Rivales"
                                  className="text-[var(--text-primary)] hover:text-[var(--accent-bright)] hover:underline cursor-pointer"
                                >
                                  {to.clubName}
                                </button>
                              ) : (
                                'Club'
                              )}
                              ) ·{' '}
                              <strong className="font-mono text-[var(--text-primary)]">
                                {formatExactMoney(off.amount)}
                              </strong>
                            </span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              off.status === 'accepted'
                                ? 'bg-[#DCFCE7] dark:bg-[#15803D]/30 text-[#166534] dark:text-[#86EFAC]'
                                : 'bg-[#FEE2E2] dark:bg-[#7F1D1D]/35 text-[#991B1B] dark:text-[#FCA5A5]'
                            }`}
                          >
                            {off.status === 'accepted' ? 'Aceptada' : 'Rechazada'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* SUBTAB 4: LEAGUE TRANSFER HISTORY */}
      {subTab === 'history' && (
        <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl">
          <div className="px-5 py-4 border-b border-[var(--border-inner)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                  Historial de Fichajes de la Liga
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Registro persistente de fichajes del Mercado Diario (humanos y Bots IA), ventas a la CPU y traspasos directos.
                </p>
              </div>
              <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                {filteredHistory.length} movimiento{filteredHistory.length === 1 ? '' : 's'}
              </span>
            </div>

            {/* Quick Filters: Scope + Type + Club */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-1 p-1 bg-[var(--bg-pill)] border border-[var(--border-inner)] rounded-lg">
                {(
                  [
                    ['all', 'Todos'],
                    ['mine', 'Mis movimientos'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setHistoryScope(val)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      historyScope === val
                        ? 'bg-[var(--bg-card)] dark:bg-[#1E3529] text-[var(--text-primary)] shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[var(--bg-pill)] border border-[var(--border-inner)] rounded-lg">
                {(
                  [
                    ['all', 'Todos los tipos'],
                    ['market_buy', 'Fichaje Mercado'],
                    ['cpu_sale', 'Venta CPU'],
                    ['direct_transfer', 'Traspaso'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setHistoryKind(val)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      historyKind === val
                        ? 'bg-[var(--accent-primary)] text-white shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 w-full sm:w-auto sm:ml-auto">
                <CustomSelect
                  ariaLabel="Filtrar por club"
                  compact
                  className="w-full sm:w-auto sm:min-w-[185px]"
                  value={historyClubId}
                  onChange={setHistoryClubId}
                  options={[
                    { value: 'ALL', label: 'Todos los clubes' },
                    ...approvedClubs.map((c) => ({
                      value: c.id,
                      label: c.clubName,
                      sublabel: c.isBot ? 'Bot IA' : undefined,
                    })),
                  ]}
                />
              </div>
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-1.5">
              <History className="w-8 h-8 text-[var(--text-muted)] mx-auto opacity-60" />
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                Sin operaciones registradas todavía
              </div>
              <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
                Cuando cierres pujas del mercado diario, vendas un jugador a la CPU o se complete un traspaso entre clubes, aparecerá aquí con todo detalle.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-inner)]">
              {filteredHistory.map((entry) => {
                const kindMeta = getTransferKindMeta(entry.kind);
                const tier = getTierFromOvr(entry.playerOvr);
                const fromLive = entry.fromClubId ? clubMap.get(entry.fromClubId) : undefined;
                const toLive = entry.toClubId ? clubMap.get(entry.toClubId) : undefined;
                const avatarPrimary = toLive?.primaryColor ?? entry.toPrimaryColor ?? fromLive?.primaryColor ?? entry.fromPrimaryColor ?? '#334155';
                const avatarSecondary = toLive?.secondaryColor ?? entry.toSecondaryColor ?? fromLive?.secondaryColor ?? entry.fromSecondaryColor ?? '#F8FAFC';

                const iCompeted = entry.bids?.some((b) => b.clubId === myClub.id) ?? false;
                const isInvolvingMe =
                  entry.fromClubId === myClub.id || entry.toClubId === myClub.id || iCompeted;
                const multiBids =
                  entry.bids && entry.bids.length >= 2 ? entry.bids : null;
                const runnerUpBid = multiBids
                  ? multiBids.find((b) => !b.won && !b.insufficientFunds)
                  : undefined;
                const winningMargin =
                  runnerUpBid && entry.amount >= runnerUpBid.amount
                    ? entry.amount - runnerUpBid.amount
                    : null;

                return (
                  <div
                    key={entry.id}
                    className={`px-4 sm:px-5 py-3.5 space-y-2.5 transition-colors ${
                      isInvolvingMe
                        ? 'bg-[var(--bg-highlight)]/65 hover:bg-[var(--bg-highlight)]'
                        : 'hover:bg-[var(--bg-hover)]/50'
                    }`}
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      {/* Player info + movement type */}
                      <div className="flex items-center gap-3 min-w-0">
                        <PlayerAvatar
                          seed={entry.playerAvatarSeed}
                          tier={tier}
                          primaryColor={avatarPrimary}
                          secondaryColor={avatarSecondary}
                          size={40}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {entry.playerNationality && (
                              <CountryFlag code={entry.playerNationality} size={14} />
                            )}
                            <span className="font-semibold text-sm text-[var(--text-primary)] truncate">
                              {entry.playerName}
                            </span>
                            {typeof entry.playerAge === 'number' && (
                              <span className="text-[11px] font-mono text-[var(--text-secondary)] tabular-nums">
                                {entry.playerAge}a
                              </span>
                            )}
                            <span
                              title={getPositionFullName(entry.playerPosition)}
                              className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-inner)] font-mono text-[10px] font-bold text-[var(--text-primary)] cursor-help"
                            >
                              {entry.playerPosition}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded font-mono text-[11px] font-bold tabular-nums ${getOvrBadgeClass(
                                entry.playerOvr
                              )}`}
                            >
                              {entry.playerOvr}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${kindMeta.badgeClass}`}
                            >
                              {kindMeta.label}
                            </span>
                            {multiBids && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF3C7] dark:bg-[#B45309]/25 text-[#92400E] dark:text-[#FDE68A] border border-[#F5C84B] dark:border-[#D97706]/60 whitespace-nowrap">
                                <Flame className="w-2.5 h-2.5" />
                                {multiBids.length} pujas
                              </span>
                            )}
                          </div>

                          {/* Origin -> Destination (clickable club links) */}
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                            {entry.fromClubId && fromLive ? (
                              <button
                                type="button"
                                onClick={() => handleClubLinkClick(entry.fromClubId)}
                                title={
                                  entry.fromClubId === myClub.id
                                    ? 'Ir a tu plantilla'
                                    : 'Ver plantilla en Clubes Rivales'
                                }
                                className="inline-flex items-center gap-1.5 min-w-0 group cursor-pointer"
                              >
                                <ClubCrest
                                  primaryColor={fromLive.primaryColor}
                                  secondaryColor={fromLive.secondaryColor}
                                  shortName={fromLive.shortName}
                                  crest={fromLive.crest}
                                  crestShape={fromLive.crestShape}
                                  crestPattern={fromLive.crestPattern}
                                  size={18}
                                />
                                <span className="font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-bright)] group-hover:underline underline-offset-2 transition-colors truncate max-w-[140px] sm:max-w-[180px]">
                                  {fromLive.clubName}
                                </span>
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 min-w-0">
                                {entry.fromClubId ? (
                                  <ClubCrest
                                    primaryColor={entry.fromPrimaryColor ?? '#475569'}
                                    secondaryColor={entry.fromSecondaryColor ?? '#FFFFFF'}
                                    shortName={entry.fromShortName ?? 'CLB'}
                                    size={18}
                                  />
                                ) : (
                                  <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                                )}
                                <span className="font-medium text-[var(--text-primary)] truncate max-w-[140px] sm:max-w-[180px]">
                                  {entry.fromClubName}
                                </span>
                              </span>
                            )}

                            <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />

                            {entry.toClubId && toLive ? (
                              <button
                                type="button"
                                onClick={() => handleClubLinkClick(entry.toClubId)}
                                title={
                                  entry.toClubId === myClub.id
                                    ? 'Ir a tu plantilla'
                                    : 'Ver plantilla en Clubes Rivales'
                                }
                                className="inline-flex items-center gap-1.5 min-w-0 group cursor-pointer"
                              >
                                <ClubCrest
                                  primaryColor={toLive.primaryColor}
                                  secondaryColor={toLive.secondaryColor}
                                  shortName={toLive.shortName}
                                  crest={toLive.crest}
                                  crestShape={toLive.crestShape}
                                  crestPattern={toLive.crestPattern}
                                  size={18}
                                />
                                <span className="font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-bright)] group-hover:underline underline-offset-2 transition-colors truncate max-w-[140px] sm:max-w-[180px]">
                                  {toLive.clubName}
                                </span>
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 min-w-0">
                                {entry.toClubId ? (
                                  <ClubCrest
                                    primaryColor={entry.toPrimaryColor ?? '#475569'}
                                    secondaryColor={entry.toSecondaryColor ?? '#FFFFFF'}
                                    shortName={entry.toShortName ?? 'CLB'}
                                    size={18}
                                  />
                                ) : (
                                  <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                                )}
                                <span className="font-medium text-[var(--text-primary)] truncate max-w-[140px] sm:max-w-[180px]">
                                  {entry.toClubName}
                                </span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Exact Amount + Round & Timestamp */}
                      <div className="flex md:flex-col items-center md:items-end justify-between md:justify-center gap-1 shrink-0 pl-13 md:pl-0">
                        <div className="font-mono text-sm sm:text-base font-bold text-[var(--accent-bright)] tabular-nums">
                          {formatExactMoney(entry.amount)}
                        </div>
                        <div className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                          J{entry.round} (T{entry.season}) ·{' '}
                          {new Date(entry.createdAt).toLocaleString('es-ES', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Detailed Competing Bids Breakdown (shown whenever 2+ clubs bid for this player) */}
                    {multiBids && (
                      <div className="md:ml-[52px] rounded-lg bg-[var(--bg-elevated)]/90 border border-[var(--border-inner)] px-3 py-2 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                          <span>Detalle de la subasta ({multiBids.length} clubes)</span>
                          {winningMargin !== null && (
                            <span className="font-mono normal-case text-[#B45309] dark:text-[#FDE68A]">
                              Ganó por +{formatExactMoney(winningMargin)}
                            </span>
                          )}
                        </div>

                        <div className="divide-y divide-[var(--border-inner)]/70">
                          {multiBids.map((b, bIdx) => {
                            const bClub = clubMap.get(b.clubId);
                            const isMe = b.clubId === myClub.id;
                            const diffFromWin = b.amount - entry.amount;
                            return (
                              <div
                                key={`${entry.id}_bid_${b.clubId}_${bIdx}`}
                                className="py-1.5 first:pt-0.5 last:pb-0.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`font-mono text-[10px] font-bold w-5 text-center rounded py-0.5 shrink-0 ${
                                      b.won
                                        ? 'bg-[#DCFCE7] dark:bg-[#15803D]/35 text-[#166534] dark:text-[#86EFAC]'
                                        : 'bg-[var(--bg-card)] text-[var(--text-muted)]'
                                    }`}
                                  >
                                    {bIdx + 1}º
                                  </span>
                                  {bClub ? (
                                    <button
                                      type="button"
                                      onClick={() => handleClubLinkClick(bClub.id)}
                                      title={
                                        isMe
                                          ? 'Ir a tu plantilla'
                                          : 'Ver plantilla en Clubes Rivales'
                                      }
                                      className="inline-flex items-center gap-2 min-w-0 group cursor-pointer"
                                    >
                                      <ClubCrest
                                        primaryColor={bClub.primaryColor}
                                        secondaryColor={bClub.secondaryColor}
                                        shortName={bClub.shortName}
                                        crest={bClub.crest}
                                        crestShape={bClub.crestShape}
                                        crestPattern={bClub.crestPattern}
                                        size={16}
                                      />
                                      <span
                                        className={`truncate group-hover:text-[var(--accent-bright)] group-hover:underline underline-offset-2 transition-colors ${
                                          b.won || isMe
                                            ? 'font-semibold text-[var(--text-primary)]'
                                            : 'text-[var(--text-secondary)]'
                                        }`}
                                      >
                                        {bClub.clubName}
                                      </span>
                                    </button>
                                  ) : (
                                    <>
                                      <span className="w-2 h-2 rounded-full bg-[var(--text-muted)] shrink-0" />
                                      <span
                                        className={`truncate ${
                                          b.won || isMe
                                            ? 'font-semibold text-[var(--text-primary)]'
                                            : 'text-[var(--text-secondary)]'
                                        }`}
                                      >
                                        {b.clubName}
                                      </span>
                                    </>
                                  )}
                                  <span className="text-[11px] text-[var(--text-muted)] truncate">
                                    {b.isBot
                                      ? '(Bot IA)'
                                      : b.managerName
                                        ? `(${b.managerName})`
                                        : ''}
                                  </span>
                                  {isMe && (
                                    <span className="px-1.5 py-0.5 rounded bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/40 text-[10px] font-bold text-[var(--accent-bright)]">
                                      Tú
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                                  {b.won ? (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#DCFCE7] dark:bg-[#15803D]/30 text-[#166534] dark:text-[#86EFAC] text-[10px] font-bold">
                                      <Check className="w-2.5 h-2.5" />
                                      Ganadora
                                    </span>
                                  ) : b.insufficientFunds ? (
                                    <span className="px-1.5 py-0.5 rounded bg-[#FEF3C7] dark:bg-[#B45309]/30 text-[#92400E] dark:text-[#FDE68A] text-[10px] font-semibold">
                                      Sin fondos
                                    </span>
                                  ) : (
                                    <span className="text-[11px] text-[var(--text-muted)]">
                                      {diffFromWin < 0
                                        ? formatExactMoney(diffFromWin)
                                        : 'Empate (desempate por hora)'}
                                    </span>
                                  )}
                                  <span
                                    className={`text-xs font-bold ${
                                      b.won
                                        ? 'text-[var(--accent-bright)]'
                                        : 'text-[var(--text-primary)]'
                                    }`}
                                  >
                                    {formatExactMoney(b.amount)}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SUBTAB 5: REWARD PACKS ("Sobres") — Pending Packs + Dynamic Drop Odds Table */}
      {subTab === 'packs' && (
        <div className="space-y-6">
          {/* TODO: Quitar panel temporal de pruebas de sobres en Modo Demo cuando termine la QA */}
          {isDemo && onDemoOpenPack && (
            <section className="bg-[var(--bg-card)] border border-dashed border-[#D97706]/60 dark:border-[#F59E0B]/50 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#B45309] dark:text-[#FCD34D]">
                    <Sparkles className="w-3.5 h-3.5" />
                    Solo Liga Demo · Pruebas temporales
                  </div>
                  <h3 className="font-display text-xl font-bold text-[var(--text-primary)] leading-tight mt-0.5">
                    Laboratorio de Apertura de Sobres
                  </h3>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Abre al instante cualquier sobre (solo local, sin tocar Firestore)
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => onDemoOpenPack('franchise')}
                  className="flex flex-col items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#FEF3C7]/70 hover:bg-[#FEF3C7] dark:bg-[#78350F]/35 dark:hover:bg-[#78350F]/55 border border-[#F59E0B]/55 text-[#92400E] dark:text-[#FDE68A] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <ClosedPackVisual packType="franchise" height={54} floating={false} sheen={false} />
                  <span className="text-xs font-bold leading-tight text-center">★ Insignia</span>
                  <span className="text-[10px] opacity-80 leading-none">Oro 82–86</span>
                </button>

                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => onDemoOpenPack('basic')}
                  className="flex flex-col items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#DCFCE7]/60 hover:bg-[#DCFCE7] dark:bg-[#14532D]/35 dark:hover:bg-[#14532D]/55 border border-[#22C55E]/45 text-[#166534] dark:text-[#BBF7D0] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <ClosedPackVisual packType="basic" height={54} floating={false} sheen={false} />
                  <span className="text-xs font-bold leading-tight text-center">Básico (1★)</span>
                  <span className="text-[10px] opacity-80 leading-none">Bronce · Plata · Oro</span>
                </button>

                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => onDemoOpenPack('elite')}
                  className="flex flex-col items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#FEF9C3]/70 hover:bg-[#FEF9C3] dark:bg-[#713F12]/35 dark:hover:bg-[#713F12]/55 border border-[#EAB308]/55 text-[#854D0E] dark:text-[#FEF08A] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <ClosedPackVisual packType="elite" height={54} floating={false} sheen={false} />
                  <span className="text-xs font-bold leading-tight text-center">Élite (2★)</span>
                  <span className="text-[10px] opacity-80 leading-none">Plata · Oro · Diam.</span>
                </button>

                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => onDemoOpenPack('legendary')}
                  className="flex flex-col items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#E0F2FE]/75 hover:bg-[#E0F2FE] dark:bg-[#0C4A6E]/40 dark:hover:bg-[#0C4A6E]/65 border border-[#38BDF8]/55 text-[#0369A1] dark:text-[#BAE6FD] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <ClosedPackVisual packType="legendary" height={54} floating={false} sheen={false} />
                  <span className="text-xs font-bold leading-tight text-center">Legendario (3★)</span>
                  <span className="text-[10px] opacity-80 leading-none">Oro · Diamante</span>
                </button>

                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => onDemoOpenPack('legendary', true)}
                  className="col-span-2 sm:col-span-1 flex flex-col items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-gradient-to-b from-[#0EA5E9]/20 to-[#06B6D4]/25 hover:from-[#0EA5E9]/30 hover:to-[#06B6D4]/35 border border-[#22D3EE]/70 text-[#0E7490] dark:text-[#A5F3FC] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <ClosedPackVisual packType="legendary" height={54} floating={false} sheen />
                  <span className="text-xs font-bold leading-tight text-center">💎 Walkout</span>
                  <span className="text-[10px] opacity-85 leading-none">Diamante 91+ fijo</span>
                </button>
              </div>
            </section>
          )}

          {/* Pending Reward Packs */}
          <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-3.5 sm:p-5 space-y-3.5 sm:space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                  Tus Sobres Pendientes ({pendingPacks.length})
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Abre tus recompensas oficiales para incorporar nuevos futbolistas directamente a tu plantilla.
                </p>
              </div>
            </div>

            {pendingPacks.length === 0 ? (
              <div className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-inner)] px-5 py-8 text-center space-y-2">
                <div className="inline-flex items-center justify-center gap-3 opacity-85">
                  <ClosedPackVisual packType="elite" height={86} floating={false} sheen={false} />
                  <ClosedPackVisual packType="legendary" height={96} floating={false} sheen={false} />
                </div>
                <p className="font-display text-xl font-bold text-[var(--text-primary)] pt-1">
                  No tienes sobres pendientes ahora mismo
                </p>
                <p className="text-xs text-[var(--text-secondary)] max-w-lg mx-auto leading-relaxed">
                  <strong>Campeón de liga:</strong> Sobre Legendario · <strong>2º y 3º puesto:</strong> Sobre Élite ·{' '}
                  <strong>Inicio de liga con opción activa:</strong> Sobre Insignia.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {pendingPacks.map((pk) => {
                  const def = PACK_DEFINITIONS[pk.type];
                  const isOpening = busyAction === 'open_pack';
                  return (
                    <article
                      key={pk.id}
                      className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-strong)] p-4 flex flex-col items-center text-center justify-between gap-3.5 hover:border-[var(--accent-primary)] transition-colors"
                    >
                      <div className="pt-2 pb-1">
                        <ClosedPackVisual packType={pk.type} height={156} floating sheen />
                      </div>
                      <div className="space-y-1">
                        <h4 className="font-display text-2xl font-bold text-[var(--text-primary)] leading-none">
                          {def.name}
                        </h4>
                        <div className="inline-block px-2 py-0.5 rounded-full bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/35 text-[11px] font-semibold text-[var(--accent-bright)]">
                          {pk.label}
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] leading-snug pt-0.5">
                          {def.description}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(busyAction) || !onOpenPack}
                        onClick={() => onOpenPack?.(pk.id)}
                        data-testid={`open-pack-btn-${pk.id}`}
                        className={`w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg text-sm font-bold transition-colors ${
                          busyAction || !onOpenPack
                            ? 'bg-[#15803D]/55 text-white/80 cursor-not-allowed'
                            : 'bg-[#15803D] hover:bg-[#166534] dark:bg-[#3E8E52] dark:hover:bg-[#4DA864] text-white cursor-pointer shadow-sm'
                        }`}
                      >
                        <Sparkles className="w-4 h-4" />
                        {isOpening ? 'Abriendo sobre...' : 'Abrir Sobre'}
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Compact Pack Odds Reference Table (dynamically driven by packBalance.ts) */}
          <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-3.5 sm:p-5 space-y-3 sm:space-y-3.5">
            <div>
              <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                Probabilidades por Tipo de Sobre
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Cada sobre contiene 1 futbolista (18–30 años). Los sobres se obtienen exclusivamente como recompensas de temporada o proyecto de liga.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {PUBLIC_PACK_TYPES.map((pt) => {
                const def = PACK_DEFINITIONS[pt];
                return (
                  <div
                    key={pt}
                    className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-inner)] p-3.5 flex flex-col gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <ClosedPackVisual packType={pt} height={74} floating={false} sheen={false} />
                      <div className="min-w-0">
                        <div className="font-display text-lg font-bold text-[var(--text-primary)] leading-tight">
                          {def.name}
                        </div>
                        <div className="text-[11px] font-mono text-[#B45309] dark:text-[#FACC15]">
                          {'★'.repeat(def.stars)}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs font-mono tabular-nums">
                      {def.drops.map((d) => {
                        const tierTheme = TIER_STYLES[d.tier];
                        const isZero = d.probabilityPct <= 0;
                        return (
                          <div
                            key={d.tier}
                            className={`flex items-center justify-between gap-2 px-2 py-1 rounded bg-[var(--bg-card)] border border-[var(--border-inner)] ${
                              isZero ? 'opacity-45' : ''
                            }`}
                          >
                            <span className={`font-sans font-semibold ${tierTheme.badgeText}`}>
                              {getTierLabel(d.tier)}
                              {!isZero && (
                                <span className="ml-1 font-mono text-[10px] text-[var(--text-muted)]">
                                  ({d.minOvr}–{d.maxOvr})
                                </span>
                              )}
                            </span>
                            <span className="font-bold text-[var(--text-primary)]">
                              {d.probabilityPct}%
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
