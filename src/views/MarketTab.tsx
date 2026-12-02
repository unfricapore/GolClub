import React, { useMemo, useState } from 'react';
import { Check, RefreshCw, Send, X } from 'lucide-react';
import type { Club, LeagueState, Player, PlayerTier, Position } from '../types/game';
import { formatMoney, getTierLabel } from '../engine/calculations';
import {
  getOvrBadgeClass,
  getStatBadgeClass,
  getTierFromOvr,
  PlayerAvatar,
  TIER_STYLES,
} from '../components/PlayerAvatar';
import { ClubCrest } from '../components/ClubCrest';

interface MarketTabProps {
  league: LeagueState;
  myClub: Club;
  onPlaceBid: (playerId: string, amount: number) => void;
  onCancelBid: (bidId: string) => void;
  onResolveMarket: () => void;
  onToggleForSale: (playerId: string) => void;
  onRespondCpuOffer: (playerId: string, accept: boolean) => void;
  onSendDirectOffer: (toClubId: string, playerId: string, amount: number) => void;
  onRespondDirectOffer: (offerId: string, accept: boolean) => void;
}

type MarketSubTab = 'daily' | 'sales' | 'rivals';

export const MarketTab: React.FC<MarketTabProps> = ({
  league,
  myClub,
  onPlaceBid,
  onCancelBid,
  onResolveMarket,
  onToggleForSale,
  onRespondCpuOffer,
  onSendDirectOffer,
  onRespondDirectOffer,
}) => {
  const [subTab, setSubTab] = useState<MarketSubTab>('daily');
  const [posFilter, setPosFilter] = useState<'ALL' | Position>('ALL');
  const [tierFilter, setTierFilter] = useState<'ALL' | PlayerTier>('ALL');
  const [bidInputs, setBidInputs] = useState<Record<string, string>>({});
  const [offerInputs, setOfferInputs] = useState<Record<string, string>>({});
  const [selectedRivalId, setSelectedRivalId] = useState<string>(() => {
    const firstRival = league.clubs.find((c) => c.id !== myClub.id && c.status === 'approved');
    return firstRival?.id ?? '';
  });
  const [feedback, setFeedback] = useState<string | null>(null);

  const marketPlayers = useMemo(() => {
    return league.players
      .filter((p) => p.ownerClubId === null)
      .filter((p) => (posFilter === 'ALL' ? true : p.position === posFilter))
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

  const rivalClubs = useMemo(
    () => league.clubs.filter((c) => c.id !== myClub.id && c.status === 'approved'),
    [league.clubs, myClub.id]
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

  const submitBlindBid = (player: Player) => {
    const defaultMin = player.marketValue + 50_000;
    const raw = bidInputs[player.id] ? Number(bidInputs[player.id]) : defaultMin;
    if (!Number.isFinite(raw) || raw <= player.marketValue) {
      setFeedback(`La puja debe superar el valor de mercado (${formatMoney(player.marketValue)}).`);
      return;
    }
    if (raw > myClub.budget) {
      setFeedback(`Presupuesto insuficiente (${formatMoney(myClub.budget)} disponibles).`);
      return;
    }
    onPlaceBid(player.id, raw);
    setFeedback(`Puja ciega de ${formatMoney(raw)} registrada por ${player.name}.`);
  };

  const submitRivalOffer = (player: Player) => {
    if (!activeRival) return;
    const defaultOffer = Math.round((player.marketValue * 1.18) / 10_000) * 10_000;
    const raw = offerInputs[player.id] ? Number(offerInputs[player.id]) : defaultOffer;
    if (!Number.isFinite(raw) || raw <= 0 || raw > myClub.budget) {
      setFeedback(`Introduce un importe válido dentro de tu presupuesto (${formatMoney(myClub.budget)}).`);
      return;
    }
    onSendDirectOffer(activeRival.id, player.id, raw);
    setFeedback(`Oferta directa de ${formatMoney(raw)} enviada a ${activeRival.clubName} por ${player.name}.`);
  };

  return (
    <div className="space-y-6">
      {/* Header & Sub-Navigation (Responsive without horizontal overflow) */}
      <section className="bg-white border border-[#DCE3DC] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#14201A]">
              Mercado de Fichajes
            </h2>
            <p className="text-xs sm:text-sm text-[#54665D] mt-0.5">
              Rotación diaria de {league.marketSize} jugadores · Puja ciega · Ofertas CPU (±5%) y negociación directa sin cláusulas
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              onResolveMarket();
              setFeedback('Cierre de mercado ejecutado: pujas resueltas y nuevos jugadores en rotación.');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#14201A] hover:bg-[#15803D] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Cerrar Pujas y Rotar
          </button>
        </div>

        {/* 3-col grid on mobile, inline flex on sm+ so it NEVER overflows the card */}
        <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-[#F1F4F0] rounded-lg w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setSubTab('daily')}
            className={`px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold rounded-md transition-colors cursor-pointer text-center leading-tight ${
              subTab === 'daily'
                ? 'bg-white text-[#14201A] shadow-xs'
                : 'text-[#54665D] hover:text-[#14201A]'
            }`}
          >
            <span className="hidden sm:inline">Mercado Diario</span>
            <span className="sm:hidden">Diario</span> ({league.players.filter((p) => p.ownerClubId === null).length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('sales')}
            className={`px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold rounded-md transition-colors cursor-pointer text-center leading-tight ${
              subTab === 'sales'
                ? 'bg-white text-[#14201A] shadow-xs'
                : 'text-[#54665D] hover:text-[#14201A]'
            }`}
          >
            <span className="hidden sm:inline">Ventas y CPU</span>
            <span className="sm:hidden">Ventas</span> ({myListedPlayers.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('rivals')}
            className={`px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold rounded-md transition-colors cursor-pointer text-center leading-tight ${
              subTab === 'rivals'
                ? 'bg-white text-[#14201A] shadow-xs'
                : 'text-[#54665D] hover:text-[#14201A]'
            }`}
          >
            <span className="hidden sm:inline">Clubes Rivales</span>
            <span className="sm:hidden">Rivales</span>
            {incomingOffers.length > 0 ? ` (${incomingOffers.length})` : ''}
          </button>
        </div>
      </section>

      {feedback && (
        <div className="px-4 py-3 bg-[#EEF7F0] border border-[#15803D]/35 rounded-lg flex items-center justify-between gap-3 text-sm text-[#14532D]">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar aviso"
            className="p-1 hover:bg-[#15803D]/10 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SUBTAB 1: DAILY BLIND BID MARKET */}
      {subTab === 'daily' && (
        <div className="space-y-4">
          {/* Active Bids Strip */}
          {myBids.length > 0 && (
            <div className="bg-white border border-[#DCE3DC] rounded-xl p-4">
              <div className="text-xs font-semibold text-[#54665D] mb-2.5">
                Tus pujas ciegas activas ({myBids.length}) · Se resuelven al cierre diario
              </div>
              <div className="flex flex-wrap gap-2.5">
                {myBids.map((bid) => {
                  const pl = playerMap.get(bid.playerId);
                  if (!pl) return null;
                  return (
                    <div
                      key={bid.id}
                      className="flex items-center gap-3 px-3 py-2 bg-[#F8FAF7] border border-[#E1E7E0] rounded-lg text-xs"
                    >
                      <span className="font-semibold text-[#14201A]">{pl.name}</span>
                      <span className="font-mono font-bold text-[#15803D] tabular-nums">
                        {formatMoney(bid.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onCancelBid(bid.id)}
                        aria-label={`Retirar puja por ${pl.name}`}
                        className="text-[#B91C1C] hover:underline cursor-pointer"
                      >
                        Retirar
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Filters (wrapped cleanly for narrow mobile viewports) */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-[#DCE3DC] rounded-lg max-w-full">
              {(['ALL', 'POR', 'DEF', 'MED', 'DEL'] as const).map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => setPosFilter(pos)}
                  className={`flex-1 sm:flex-none px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                    posFilter === pos
                      ? 'bg-[#14201A] text-white'
                      : 'text-[#54665D] hover:text-[#14201A]'
                  }`}
                >
                  {pos === 'ALL' ? 'Todas' : pos}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-[#DCE3DC] rounded-lg max-w-full">
              {(['ALL', 'bronze', 'silver', 'gold', 'diamond'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTierFilter(t)}
                  className={`flex-1 sm:flex-none px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                    tierFilter === t
                      ? 'bg-[#15803D] text-white'
                      : 'text-[#54665D] hover:text-[#14201A]'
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
                          <h3 className="font-semibold text-[#14201A] truncate">{p.name}</h3>
                          <div className="text-xs text-[#54665D]">
                            <span className="font-mono font-bold text-[#14201A]">{p.position}</span>
                            {' · '}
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
                        <div className="text-[10px] font-mono text-[#64756C] mt-1">OVR</div>
                      </div>
                    </div>

                    {/* 5 Base Stats Row with Tier-Tinted High-Stat Badges */}
                    <div className="mt-3 pt-2.5 border-t border-black/8 grid grid-cols-5 gap-1.5 text-center font-mono text-xs tabular-nums">
                      {(
                        [
                          ['ATK', p.stats.atk],
                          ['DEF', p.stats.def],
                          ['POR', p.stats.gk],
                          ['PAS', p.stats.pas],
                          ['REG', p.stats.dri],
                        ] as const
                      ).map(([label, val]) => (
                        <div key={label} className="flex flex-col items-center gap-0.5">
                          <div className="text-[10px] text-[#54665D]">{label}</div>
                          <div className={`w-full py-0.5 rounded text-xs ${getStatBadgeClass(val)}`}>
                            {val}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 flex items-center justify-between text-xs font-mono tabular-nums text-[#4A5A52]">
                      <span>Valor: {formatMoney(p.marketValue)}</span>
                      <span>Salario: {formatMoney(p.seasonSalary)}/t</span>
                    </div>
                  </div>

                  {/* Blind Bid Form */}
                  <div className="flex items-center gap-2 pt-2 border-t border-black/8">
                    <label htmlFor={`bid-${p.id}`} className="sr-only">
                      Importe de puja por {p.name}
                    </label>
                    <input
                      id={`bid-${p.id}`}
                      type="number"
                      step={50000}
                      min={suggestedBid}
                      value={bidInputs[p.id] ?? String(existingBid?.amount ?? suggestedBid)}
                      onChange={(e) =>
                        setBidInputs((prev) => ({ ...prev, [p.id]: e.target.value }))
                      }
                      className="w-full min-w-0 px-2.5 py-2 text-xs font-mono tabular-nums bg-white/90 border border-[#DCE3DC] rounded-lg text-[#14201A]"
                    />
                    <button
                      type="button"
                      onClick={() => submitBlindBid(p)}
                      className="px-3.5 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {existingBid ? 'Actualizar' : 'Pujar'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* SUBTAB 2: SELL TO CPU (+/- 5% AUTO OFFERS) */}
      {subTab === 'sales' && (
        <section className="bg-white border border-[#DCE3DC] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E6EBE5]">
            <h3 className="font-display text-2xl font-bold text-[#14201A]">
              Ventas y Ofertas Automáticas de la CPU (±5%)
            </h3>
            <p className="text-xs text-[#54665D]">
              Marca jugadores como &quot;En Venta&quot; para recibir una oferta de la CPU cercana a su valor. Debes conservar al menos 11 futbolistas.
            </p>
          </div>

          <div className="divide-y divide-[#EEF2ED]">
            {myPlayers
              .slice()
              .sort((a, b) => Number(b.isForSale) - Number(a.isForSale) || b.ovr - a.ovr)
              .map((p) => {
                const tierTheme = TIER_STYLES[p.tier];
                return (
                <div
                  key={p.id}
                  className={`px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors ${tierTheme.rowBg}`}
                >
                  <div className="flex items-center gap-3">
                    <PlayerAvatar
                      seed={p.avatarSeed}
                      tier={p.tier}
                      primaryColor={myClub.primaryColor}
                      secondaryColor={myClub.secondaryColor}
                      size={40}
                    />
                    <div>
                      <div className="font-semibold text-sm text-[#14201A]">{p.name}</div>
                      <div className="text-xs text-[#54665D] font-mono tabular-nums">
                        {p.position} · {p.ovr} OVR · Valor {formatMoney(p.marketValue)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {p.isForSale && p.cpuOfferAmount !== null ? (
                      <>
                        <div className="text-right mr-2">
                          <div className="text-[11px] text-[#54665D]">Oferta CPU</div>
                          <div className="font-mono text-sm font-bold text-[#15803D] tabular-nums">
                            {formatMoney(p.cpuOfferAmount)}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={myPlayers.length <= 11}
                          onClick={() => {
                            onRespondCpuOffer(p.id, true);
                            setFeedback(`Vendiste a ${p.name} a la CPU por ${formatMoney(p.cpuOfferAmount!)}.`);
                          }}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg ${
                            myPlayers.length <= 11
                              ? 'bg-[#E5EAE4] text-[#7D8C84] cursor-not-allowed'
                              : 'bg-[#15803D] hover:bg-[#166534] text-white cursor-pointer'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          Aceptar
                        </button>
                        <button
                          type="button"
                          onClick={() => onRespondCpuOffer(p.id, false)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#F3F5F2] text-[#14201A] hover:bg-[#E5EAE4] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          Rechazar
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onToggleForSale(p.id)}
                        className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#14201A] hover:bg-[#15803D] text-white cursor-pointer"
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
            <section className="bg-white border border-[#DCE3DC] rounded-xl p-5 space-y-3">
              <h3 className="font-display text-2xl font-bold text-[#14201A]">
                Ofertas Recibidas por tus Jugadores
              </h3>
              {incomingOffers.map((off) => {
                const from = clubMap.get(off.fromClubId);
                const pl = playerMap.get(off.playerId);
                if (!from || !pl) return null;
                return (
                  <div
                    key={off.id}
                    className="p-3 bg-[#F8FAF7] border border-[#E1E7E0] rounded-lg flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="text-sm text-[#14201A]">
                      <strong>{from.clubName}</strong> ofrece{' '}
                      <strong className="font-mono text-[#15803D]">{formatMoney(off.amount)}</strong>{' '}
                      por <strong>{pl.name}</strong> ({pl.ovr} OVR)
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onRespondDirectOffer(off.id, true)}
                        className="px-3 py-1.5 bg-[#15803D] text-white text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        Aceptar Traspaso
                      </button>
                      <button
                        type="button"
                        onClick={() => onRespondDirectOffer(off.id, false)}
                        className="px-3 py-1.5 bg-[#E5EAE4] text-[#14201A] text-xs font-semibold rounded-lg cursor-pointer"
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
          <section className="bg-white border border-[#DCE3DC] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E6EBE5] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-bold text-[#14201A]">
                  Negociación Directa con Clubes Rivales
                </h3>
                <p className="text-xs text-[#54665D]">
                  Sin cláusulas de rescisión: el dueño del club decide si acepta o rechaza tu oferta.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="rival-select" className="text-xs font-semibold text-[#4A5A52]">
                  Club rival:
                </label>
                <select
                  id="rival-select"
                  value={activeRivalId}
                  onChange={(e) => setSelectedRivalId(e.target.value)}
                  className="px-3 py-1.5 text-sm font-semibold bg-[#F8FAF7] border border-[#DCE3DC] rounded-lg text-[#14201A] cursor-pointer"
                >
                  {rivalClubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.clubName} ({c.isBot ? 'Bot IA' : c.managerName})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {activeRival && (
              <div className="divide-y divide-[#EEF2ED]">
                {rivalPlayers.map((p) => {
                  const defaultOffer = Math.round((p.marketValue * 1.18) / 10_000) * 10_000;
                  const tierTheme = TIER_STYLES[p.tier];
                  return (
                    <div
                      key={p.id}
                      className={`px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 transition-colors ${tierTheme.rowBg}`}
                    >
                      <div className="flex items-center gap-3">
                        <PlayerAvatar
                          seed={p.avatarSeed}
                          tier={p.tier}
                          primaryColor={activeRival.primaryColor}
                          secondaryColor={activeRival.secondaryColor}
                          size={38}
                        />
                        <div>
                          <div className="font-semibold text-sm text-[#14201A]">{p.name}</div>
                          <div className="text-xs text-[#54665D] font-mono tabular-nums">
                            {p.position} · {p.ovr} OVR ({getTierLabel(p.tier)}) · Valor{' '}
                            {formatMoney(p.marketValue)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <label htmlFor={`offer-${p.id}`} className="sr-only">
                          Oferta por {p.name}
                        </label>
                        <input
                          id={`offer-${p.id}`}
                          type="number"
                          step={50000}
                          value={offerInputs[p.id] ?? String(defaultOffer)}
                          onChange={(e) =>
                            setOfferInputs((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          className="w-32 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#F8FAF7] border border-[#DCE3DC] rounded-lg text-[#14201A]"
                        />
                        <button
                          type="button"
                          onClick={() => submitRivalOffer(p)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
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
            <section className="bg-white border border-[#DCE3DC] rounded-xl p-5">
              <h4 className="font-display text-xl font-bold text-[#14201A] mb-3">
                Tus Ofertas Enviadas
              </h4>
              <div className="space-y-2 text-xs">
                {outgoingOffers.map((off) => {
                  const to = clubMap.get(off.toClubId);
                  const pl = playerMap.get(off.playerId);
                  return (
                    <div
                      key={off.id}
                      className="flex items-center justify-between py-2 border-b border-[#EEF2ED] last:border-b-0"
                    >
                      <div className="flex items-center gap-2">
                        {to && (
                          <ClubCrest
                            primaryColor={to.primaryColor}
                            secondaryColor={to.secondaryColor}
                            shortName={to.shortName}
                            size={20}
                          />
                        )}
                        <span className="text-[#14201A]">
                          {pl?.name ?? 'Jugador'} ({to?.clubName ?? 'Club'}) ·{' '}
                          <strong className="font-mono">{formatMoney(off.amount)}</strong>
                        </span>
                      </div>
                      <span
                        className={`font-semibold ${
                          off.status === 'accepted'
                            ? 'text-[#15803D]'
                            : off.status === 'rejected'
                            ? 'text-[#B91C1C]'
                            : 'text-[#B45309]'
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
    </div>
  );
};
