import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Flame, History, RefreshCw, Send, Wallet, X } from 'lucide-react';
import type {
  Club,
  LeagueState,
  Player,
  PlayerTier,
  PositionLine,
  TransferKind,
} from '../types/game';
import {
  formatExactMoney,
  formatMoneyInputValue,
  getClubAvailableBidBudget,
  getClubCommittedBids,
  getPlayerAgeStage,
  getPositionFullName,
  getPositionLine,
  getTierLabel,
  parseFormattedMoneyInput,
} from '../engine/calculations';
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

interface MarketTabProps {
  league: LeagueState;
  myClub: Club;
  isAdmin: boolean;
  isDemo: boolean;
  busyAction?: string | null;
  onPlaceBid: (playerId: string, amount: number) => void;
  onCancelBid: (bidId: string) => void;
  onResolveMarket: () => Promise<boolean> | void;
  onToggleForSale: (playerId: string) => void;
  onRespondCpuOffer: (playerId: string, accept: boolean) => void;
  onSendDirectOffer: (toClubId: string, playerId: string, amount: number) => void;
  onRespondDirectOffer: (offerId: string, accept: boolean) => void;
}

type MarketSubTab = 'daily' | 'sales' | 'rivals' | 'history';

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
  onPlaceBid,
  onCancelBid,
  onResolveMarket,
  onToggleForSale,
  onRespondCpuOffer,
  onSendDirectOffer,
  onRespondDirectOffer,
}) => {
  const isArcade = league.gameMode === 'arcade';
  const canManageMarket = !isArcade && (isDemo || isAdmin);
  const isResolvingMarket = busyAction === 'resolve_market';
  const [subTab, setSubTab] = useState<MarketSubTab>('daily');
  const [posFilter, setPosFilter] = useState<'ALL' | PositionLine>('ALL');
  const [tierFilter, setTierFilter] = useState<'ALL' | PlayerTier>('ALL');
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

  const marketPlayers = useMemo(() => {
    return league.players
      .filter((p) => p.ownerClubId === null)
      .filter((p) => (posFilter === 'ALL' ? true : getPositionLine(p.position) === posFilter))
      .filter((p) => (tierFilter === 'ALL' ? true : p.tier === tierFilter))
      .sort((a, b) => b.ovr - a.ovr);
  }, [league.players, posFilter, tierFilter]);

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
  const availableBidBudget = useMemo(
    () => getClubAvailableBidBudget(myClub, league.marketBids),
    [myClub, league.marketBids]
  );

  const approvedClubs = useMemo(
    () => league.clubs.filter((c) => c.status === 'approved'),
    [league.clubs]
  );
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
  const outgoingOffers = league.transferOffers.filter((o) => o.fromClubId === myClub.id).slice(0, 8);
  const clubMap = useMemo(() => new Map(league.clubs.map((c) => [c.id, c])), [league.clubs]);
  const playerMap = useMemo(() => new Map(league.players.map((p) => [p.id, p])), [league.players]);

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
    const existingBid = myBidByPlayer.get(player.id);
    const defaultMin = player.marketValue + 50_000;
    const rawStr = bidInputs[player.id];
    const parsed =
      rawStr !== undefined
        ? parseFormattedMoneyInput(rawStr)
        : existingBid?.amount ?? defaultMin;

    if (!Number.isFinite(parsed) || parsed <= player.marketValue) {
      const msg = `La puja debe superar el valor de mercado (${formatExactMoney(player.marketValue)}).`;
      setPlayerCardFeedback(player.id, 'err', msg);
      setFeedback(msg);
      return;
    }

    const maxAllowed = getClubAvailableBidBudget(myClub, league.marketBids, player.id);
    if (parsed > maxAllowed) {
      const msg = `Saldo disponible insuficiente (${formatExactMoney(maxAllowed)} libres tras tus otras pujas activas).`;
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

  const submitRivalOffer = (player: Player) => {
    if (!activeRival) return;
    const defaultOffer = Math.round((player.marketValue * 1.18) / 10_000) * 10_000;
    const rawStr = offerInputs[player.id];
    const parsed = rawStr !== undefined ? parseFormattedMoneyInput(rawStr) : defaultOffer;

    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > availableBidBudget) {
      setFeedback(
        `Introduce un importe válido dentro de tu saldo disponible (${formatExactMoney(availableBidBudget)}).`
      );
      return;
    }
    onSendDirectOffer(activeRival.id, player.id, parsed);
    setOfferInputs((prev) => ({ ...prev, [player.id]: formatMoneyInputValue(parsed) }));
    setFeedback(
      `Oferta directa de ${formatExactMoney(parsed)} enviada a ${activeRival.clubName} por ${player.name}.`
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Sub-Navigation (Responsive 4-tab switcher) */}
      <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
              Mercado de Fichajes
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
              {isArcade
                ? `Mercado de ${league.marketSize} jugadores · Se cierra y rota automáticamente cuando todos marquen Listo · Pujas ciegas y traspasos directos`
                : `Rotación diaria de ${league.marketSize} jugadores · Puja ciega contra rivales y Bots IA · Ofertas CPU (±5%) y traspasos directos`}
            </p>
          </div>

          {isArcade && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/40 text-xs font-semibold text-[var(--accent-bright)] shrink-0">
              ⚡ Rota automáticamente con el Ready-Check
            </span>
          )}

          {canManageMarket && (
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => {
                void (async () => {
                  const ok = await onResolveMarket();
                  if (ok !== false) {
                    setFeedback(
                      'Cierre de mercado ejecutado: pujas de clubes y Bots resueltas, nuevos jugadores en rotación.'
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

        {/* 2x2 grid on narrow mobile, clean inline flex on sm+ */}
        <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-[var(--bg-pill)] border border-[var(--border-inner)] rounded-lg w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setSubTab('daily')}
            className={`px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold rounded-md transition-colors cursor-pointer text-center leading-tight ${
              subTab === 'daily'
                ? 'bg-[var(--bg-card)] dark:bg-[#1E3529] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="hidden sm:inline">Mercado Diario</span>
            <span className="sm:hidden">Diario</span> (
            {league.players.filter((p) => p.ownerClubId === null).length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('sales')}
            className={`px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold rounded-md transition-colors cursor-pointer text-center leading-tight ${
              subTab === 'sales'
                ? 'bg-[var(--bg-card)] dark:bg-[#1E3529] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="hidden sm:inline">Ventas y CPU</span>
            <span className="sm:hidden">Ventas</span> ({myListedPlayers.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('rivals')}
            className={`px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold rounded-md transition-colors cursor-pointer text-center leading-tight ${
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
            onClick={() => setSubTab('history')}
            className={`inline-flex items-center justify-center gap-1 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold rounded-md transition-colors cursor-pointer text-center leading-tight ${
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
          {/* Active Bids & Available Bidding Balance Strip */}
          {myBids.length > 0 && (
            <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">
                  Tus pujas ciegas activas ({myBids.length}) ·{' '}
                  {isArcade ? 'Se resuelven al estar todos Listos' : 'Se resuelven al cierre diario'}
                </span>
                <div className="inline-flex flex-wrap items-center gap-3 font-mono tabular-nums">
                  <span className="text-[var(--text-secondary)]">
                    Comprometido:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {formatExactMoney(committedBidsTotal)}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/40 text-[var(--accent-bright)] font-bold">
                    <Wallet className="w-3 h-3" />
                    Saldo disponible para pujar: {formatExactMoney(availableBidBudget)}
                  </span>
                </div>
              </div>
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
            </div>
          )}

          {/* Filters (line-level position filter + tier filter) */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-lg max-w-full">
              {(['ALL', 'POR', 'DEF', 'MED', 'DEL'] as const).map((line) => (
                <button
                  key={line}
                  type="button"
                  onClick={() => setPosFilter(line)}
                  className={`flex-1 sm:flex-none px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                    posFilter === line
                      ? 'bg-[#14201A] dark:bg-[#1E3529] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {line === 'ALL' ? 'Todas' : line}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-lg max-w-full">
              {(['ALL', 'bronze', 'silver', 'gold', 'diamond'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTierFilter(t)}
                  className={`flex-1 sm:flex-none px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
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

          {/* Market Players Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {marketPlayers.map((p) => {
              const tier = getTierFromOvr(p.ovr);
              const tierTheme = TIER_STYLES[tier];
              const existingBid = myBidByPlayer.get(p.id);
              const suggestedBid = p.marketValue + 50_000;
              const displayedInputValue =
                bidInputs[p.id] ?? formatMoneyInputValue(existingBid?.amount ?? suggestedBid);
              const parsedCurrentInput = parseFormattedMoneyInput(displayedInputValue);
              const isSameAsActiveBid = Boolean(existingBid && parsedCurrentInput === existingBid.amount);
              const maxAllowed = getClubAvailableBidBudget(myClub, league.marketBids, p.id);
              const canAffordMin = suggestedBid <= maxAllowed;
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
                          primaryColor="#334155"
                          secondaryColor="#F8FAFC"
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

                    <div className="mt-3 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
                      <span>Valor: {formatExactMoney(p.marketValue)}</span>
                      <span>Salario: {formatExactMoney(p.seasonSalary)}/t</span>
                    </div>
                  </div>

                  {/* Blind Bid Form (Formatted CurrencyInput + inline Retirar button when bid is active) */}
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
                        value={displayedInputValue}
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
                        className="w-full min-w-0 pr-2.5 py-2 text-xs font-mono tabular-nums bg-white/90 dark:bg-[#17281F] border border-[var(--border-subtle)] rounded-lg text-[var(--text-primary)]"
                      />
                      <button
                        type="button"
                        disabled={isSameAsActiveBid}
                        onClick={() => submitBlindBid(p)}
                        title={
                          isSameAsActiveBid
                            ? 'Cambia el importe para actualizar tu puja, o pulsa Retirar para cancelarla'
                            : canAffordMin
                              ? undefined
                              : `Requiere al menos ${formatExactMoney(suggestedBid)} disponibles`
                        }
                        className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                          isSameAsActiveBid
                            ? 'bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)] cursor-not-allowed'
                            : canAffordMin
                              ? 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer'
                              : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)] cursor-pointer'
                        }`}
                      >
                        {existingBid ? (isSameAsActiveBid ? 'Pujado' : 'Actualizar') : 'Pujar'}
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
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* SUBTAB 2: SELL TO CPU (+/- 5% AUTO OFFERS) */}
      {subTab === 'sales' && (
        <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-inner)]">
            <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
              Ventas y Ofertas Automáticas de la CPU (±5%)
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Marca jugadores como &quot;En Venta&quot; para recibir una oferta de la CPU cercana a su valor. Debes conservar al menos 11 futbolistas.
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
                        <div className="flex items-center gap-1.5 font-semibold text-sm text-[var(--text-primary)]">
                          <CountryFlag code={p.nationality} size={15} />
                          <span>{p.name}</span>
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

                    <div className="flex items-center gap-2.5">
                      {p.isForSale && p.cpuOfferAmount !== null ? (
                        <>
                          <div className="text-right mr-2">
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
                            onClick={() => onRespondCpuOffer(p.id, false)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            Rechazar
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onToggleForSale(p.id)}
                          className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#14201A] hover:bg-[#15803D] dark:bg-[#1F3A2B] dark:hover:bg-[#3E8E52] dark:border dark:border-[#4DA864]/70 text-white cursor-pointer"
                        >
                          Poner en Venta (Recibir Oferta CPU)
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </section>
      )}

      {/* SUBTAB 3: RIVAL SQUADS & DIRECT MANAGER OFFERS (NO BUYOUT CLAUSES) */}
      {subTab === 'rivals' && (
        <div className="space-y-5">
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
                      <strong>{from.clubName}</strong> ofrece{' '}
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
                  Sin cláusulas de rescisión: el dueño del club decide si acepta o rechaza tu oferta.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  Club rival:
                </span>
                <CustomSelect
                  ariaLabel="Club rival"
                  compact
                  className="min-w-[220px]"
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
                  const displayedOffer =
                    offerInputs[p.id] ?? formatMoneyInputValue(defaultOffer);
                  return (
                    <div
                      key={p.id}
                      className={`px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 transition-colors ${tierTheme.rowBg}`}
                    >
                      <div className="flex items-center gap-3">
                        <PlayerAvatar
                          seed={p.avatarSeed}
                          tier={tier}
                          primaryColor={activeRival.primaryColor}
                          secondaryColor={activeRival.secondaryColor}
                          size={38}
                        />
                        <div>
                          <div className="flex items-center gap-1.5 font-semibold text-sm text-[var(--text-primary)]">
                            <CountryFlag code={p.nationality} size={15} />
                            <span>{p.name}</span>
                            <PlayerProgressionBadge player={p} />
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

                      <div className="flex items-center gap-2">
                        <label htmlFor={`offer-${p.id}`} className="sr-only">
                          Oferta por {p.name}
                        </label>
                        <CurrencyInput
                          id={`offer-${p.id}`}
                          value={displayedOffer}
                          onChange={(val) => setOfferInputs((prev) => ({ ...prev, [p.id]: val }))}
                          ariaLabel={`Oferta por ${p.name}`}
                          wrapperClassName="w-36"
                          className="w-full pr-2.5 py-1.5 text-xs font-mono tabular-nums bg-white/90 dark:bg-[#17281F] border border-[var(--border-subtle)] rounded-lg text-[var(--text-primary)]"
                        />
                        <button
                          type="button"
                          onClick={() => submitRivalOffer(p)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Ofertar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Outgoing Offers History */}
          {outgoingOffers.length > 0 && (
            <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-5">
              <h4 className="font-display text-xl font-bold text-[var(--text-primary)] mb-3">
                Tus Ofertas Enviadas
              </h4>
              <div className="space-y-2 text-xs">
                {outgoingOffers.map((off) => {
                  const to = clubMap.get(off.toClubId);
                  const pl = playerMap.get(off.playerId);
                  return (
                    <div
                      key={off.id}
                      className="flex items-center justify-between py-2 border-b border-[var(--border-inner)] last:border-b-0"
                    >
                      <div className="flex items-center gap-2">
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
                        <span className="text-[var(--text-primary)]">
                          {pl?.name ?? 'Jugador'} ({to?.clubName ?? 'Club'}) ·{' '}
                          <strong className="font-mono">{formatExactMoney(off.amount)}</strong>
                        </span>
                      </div>
                      <span
                        className={`font-semibold ${
                          off.status === 'accepted'
                            ? 'text-[var(--accent-bright)]'
                            : off.status === 'rejected'
                              ? 'text-[var(--danger-text)]'
                              : 'text-[#B45309] dark:text-[#FBBF24]'
                        }`}
                      >
                        {off.status === 'accepted'
                          ? 'Aceptada'
                          : off.status === 'rejected'
                            ? 'Rechazada'
                            : 'Pendiente'}
                      </span>
                    </div>
                  );
                })}
              </div>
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

              <div className="flex items-center gap-1.5 ml-auto">
                <CustomSelect
                  ariaLabel="Filtrar por club"
                  compact
                  className="min-w-[185px]"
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

                          {/* Origin -> Destination */}
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              {entry.fromClubId ? (
                                <ClubCrest
                                  primaryColor={fromLive?.primaryColor ?? entry.fromPrimaryColor ?? '#475569'}
                                  secondaryColor={fromLive?.secondaryColor ?? entry.fromSecondaryColor ?? '#FFFFFF'}
                                  shortName={fromLive?.shortName ?? entry.fromShortName ?? 'CLB'}
                                  crest={fromLive?.crest}
                                  crestShape={fromLive?.crestShape}
                                  crestPattern={fromLive?.crestPattern}
                                  size={18}
                                />
                              ) : (
                                <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                              )}
                              <span className="font-medium text-[var(--text-primary)] truncate max-w-[140px] sm:max-w-[180px]">
                                {fromLive?.clubName ?? entry.fromClubName}
                              </span>
                            </span>

                            <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />

                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              {entry.toClubId ? (
                                <ClubCrest
                                  primaryColor={toLive?.primaryColor ?? entry.toPrimaryColor ?? '#475569'}
                                  secondaryColor={toLive?.secondaryColor ?? entry.toSecondaryColor ?? '#FFFFFF'}
                                  shortName={toLive?.shortName ?? entry.toShortName ?? 'CLB'}
                                  crest={toLive?.crest}
                                  crestShape={toLive?.crestShape}
                                  crestPattern={toLive?.crestPattern}
                                  size={18}
                                />
                              ) : (
                                <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                              )}
                              <span className="font-medium text-[var(--text-primary)] truncate max-w-[140px] sm:max-w-[180px]">
                                {toLive?.clubName ?? entry.toClubName}
                              </span>
                            </span>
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
                                    <ClubCrest
                                      primaryColor={bClub.primaryColor}
                                      secondaryColor={bClub.secondaryColor}
                                      shortName={bClub.shortName}
                                      crest={bClub.crest}
                                      crestShape={bClub.crestShape}
                                      crestPattern={bClub.crestPattern}
                                      size={16}
                                    />
                                  ) : (
                                    <span className="w-2 h-2 rounded-full bg-[var(--text-muted)] shrink-0" />
                                  )}
                                  <span
                                    className={`truncate ${
                                      b.won || isMe
                                        ? 'font-semibold text-[var(--text-primary)]'
                                        : 'text-[var(--text-secondary)]'
                                    }`}
                                  >
                                    {bClub?.clubName ?? b.clubName}
                                  </span>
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
    </div>
  );
};
