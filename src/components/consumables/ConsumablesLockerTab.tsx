import React, { useMemo, useState } from 'react';
import { SlidersHorizontal, Trash2 } from 'lucide-react';
import type {
  ActiveConsumableEffect,
  ConsumableCategory,
  ConsumableItem,
  ConsumableRarity,
  Player,
} from '../../types/game';
import {
  CONSUMABLE_DEF_MAP,
  CONSUMABLE_LOCKER_LIMIT,
  CONSUMABLE_RARITY_META,
  getConsumableRarityRank,
  MAX_TEMP_CONSUMABLES_PER_MATCH,
} from '../../config/consumableBalance';
import {
  ConsumableCard,
  ConsumableCardsIcon,
  ConsumableEffectMicroBadge,
  getActiveEffectTooltip,
} from './ConsumableVisual';

type LockerCategoryFilter =
  | 'all'
  | 'performance'
  | 'energy'
  | 'medical'
  | 'discipline'
  | 'position'
  | 'special';

interface ConsumablesLockerTabProps {
  lockerConsumables: ConsumableItem[];
  activeConsumableEffects: ActiveConsumableEffect[];
  playerMap: ReadonlyMap<string, Player>;
  busyAction?: string | null;
  onSelectToApply: (item: ConsumableItem) => void;
  onDiscardConsumable?: (consumableId: string) => Promise<boolean> | boolean | void;
}

const CATEGORY_FILTERS: readonly (readonly [LockerCategoryFilter, string])[] = [
  ['all', 'Todas'],
  ['performance', 'Rendimiento'],
  ['energy', 'Energía'],
  ['medical', 'Enfermería'],
  ['discipline', 'Disciplina'],
  ['position', 'Posición'],
  ['special', 'Especial'],
] as const;

const RARITY_FILTERS: readonly (readonly ['all' | ConsumableRarity, string])[] = [
  ['all', 'Cualquier rareza'],
  ['diamond', 'Diamante'],
  ['gold', 'Oro'],
  ['silver', 'Plata'],
  ['bronze', 'Bronce'],
] as const;

export const ConsumablesLockerTab: React.FC<ConsumablesLockerTabProps> = ({
  lockerConsumables,
  activeConsumableEffects,
  playerMap,
  busyAction,
  onSelectToApply,
  onDiscardConsumable,
}) => {
  const [rarityFilter, setRarityFilter] = useState<'all' | ConsumableRarity>('all');
  const [catFilter, setCatFilter] = useState<LockerCategoryFilter>('all');
  const [confirmDiscardId, setConfirmDiscardId] = useState<string | null>(null);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const hasActiveFilter = rarityFilter !== 'all' || catFilter !== 'all';

  const filteredLockerConsumables = useMemo(() => {
    return [...lockerConsumables]
      .filter((item) => (rarityFilter === 'all' ? true : item.rarity === rarityFilter))
      .filter((item) => {
        if (catFilter === 'all') return true;
        if (catFilter === 'energy') {
          return item.category === 'energy_single' || item.category === 'energy_squad';
        }
        return item.category === (catFilter as ConsumableCategory);
      })
      .sort(
        (a, b) =>
          getConsumableRarityRank(b.rarity) - getConsumableRarityRank(a.rarity) ||
          a.defId.localeCompare(b.defId)
      );
  }, [catFilter, lockerConsumables, rarityFilter]);

  return (
    <div className="space-y-3.5 sm:space-y-5">
      {/* Compact Locker & Active Match Boosts Header */}
      <section className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-3 sm:p-5 space-y-2.5 sm:space-y-4">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex items-center justify-between gap-2 sm:block">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--text-primary)] leading-none">
                Taquilla de Consumibles
              </h2>
              <p className="hidden sm:block text-xs text-[var(--text-secondary)] mt-1">
                Los sobres post-partido llegan a tu Correo del Club al liquidar cada jornada (elección 1 de 3).
              </p>
            </div>
            {lockerConsumables.length > 0 && (
              <button
                type="button"
                onClick={() => setShowMobileFilters((v) => !v)}
                aria-expanded={showMobileFilters}
                className={`sm:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer shrink-0 transition-colors ${
                  showMobileFilters || hasActiveFilter
                    ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)] text-[var(--accent-bright)]'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-strong)] text-[var(--text-secondary)]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Filtrar</span>
                {hasActiveFilter && <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-bright)]" />}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5">
            <div className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[11px] sm:text-xs font-mono tabular-nums flex items-center justify-between sm:justify-start gap-1.5">
              <span className="font-sans text-[var(--text-secondary)]">Taquilla</span>
              <strong
                data-testid="consumables-locker-count"
                className={
                  lockerConsumables.length >= CONSUMABLE_LOCKER_LIMIT
                    ? 'text-[#B45309] dark:text-[#FDE047]'
                    : 'text-[var(--accent-bright)]'
                }
              >
                {lockerConsumables.length}/{CONSUMABLE_LOCKER_LIMIT}
              </strong>
            </div>
            <div className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[11px] sm:text-xs font-mono tabular-nums flex items-center justify-between sm:justify-start gap-1.5">
              <span className="font-sans text-[var(--text-secondary)]">
                <span className="sm:hidden">Activos</span>
                <span className="hidden sm:inline">Potenciadores próximo partido</span>
              </span>
              <strong
                data-testid="consumables-active-count"
                className={
                  activeConsumableEffects.length >= MAX_TEMP_CONSUMABLES_PER_MATCH
                    ? 'text-[#B45309] dark:text-[#FDE047]'
                    : 'text-[var(--accent-bright)]'
                }
              >
                {activeConsumableEffects.length}/{MAX_TEMP_CONSUMABLES_PER_MATCH}
              </strong>
            </div>
          </div>
        </div>

        {/* Active Temporary Match Effects Strip */}
        {activeConsumableEffects.length > 0 && (
          <div className="pt-2 sm:pt-3 border-t border-[var(--border-inner)] space-y-1.5 sm:space-y-2">
            <div className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Efectos activos esta jornada
            </div>
            <div className="flex flex-wrap gap-1.5 sm:gap-2">
              {activeConsumableEffects.map((eff) => {
                const def = CONSUMABLE_DEF_MAP[eff.defId];
                const targetPlayer =
                  eff.kind !== 'master_plan' ? playerMap.get(eff.playerId) : null;
                return (
                  <div
                    key={eff.id}
                    title={getActiveEffectTooltip(eff)}
                    className="inline-flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[11px] sm:text-xs max-w-full"
                  >
                    <ConsumableEffectMicroBadge effect={eff} size={20} />
                    <div className="min-w-0 leading-tight">
                      <div className="font-semibold text-[var(--text-primary)] truncate">
                        {def.name}
                        {targetPlayer ? ` · ${targetPlayer.name}` : ' · Equipo'}
                      </div>
                      <div className="text-[10px] font-mono text-[var(--text-secondary)]">
                        {eff.remainingMatches === 1
                          ? '1 partido rest.'
                          : `${eff.remainingMatches} partidos rest.`}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Quick Optional Filters by Category & Rarity (collapsible on mobile so cards sit above the fold) */}
        {lockerConsumables.length > 0 && (
          <div
            className={`${
              showMobileFilters ? 'flex' : 'hidden sm:flex'
            } pt-2.5 sm:pt-3 border-t border-[var(--border-inner)] flex-wrap items-center justify-between gap-2 sm:gap-2.5`}
          >
            <div className="flex flex-wrap items-center gap-1">
              {CATEGORY_FILTERS.map(([catKey, label]) => (
                <button
                  key={catKey}
                  type="button"
                  onClick={() => setCatFilter(catKey)}
                  className={`px-2.5 py-1.5 sm:py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    catFilter === catKey
                      ? 'bg-[var(--accent-primary)] text-white'
                      : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {RARITY_FILTERS.map(([rarKey, label]) => (
                <button
                  key={rarKey}
                  type="button"
                  onClick={() => setRarityFilter(rarKey)}
                  className={`px-2.5 py-1.5 sm:py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    rarityFilter === rarKey
                      ? 'bg-[var(--bg-highlight)] border border-[var(--accent-bright)] text-[var(--accent-bright)]'
                      : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Locker Cards Grid or Empty State */}
      {lockerConsumables.length === 0 ? (
        <section className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] py-12 px-5 text-center space-y-2.5">
          <div className="w-12 h-12 mx-auto rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-strong)] flex items-center justify-center text-[var(--accent-bright)]">
            <ConsumableCardsIcon className="w-6 h-6" />
          </div>
          <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
            Tu Taquilla está vacía (0/{CONSUMABLE_LOCKER_LIMIT})
          </h3>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
            Cada vez que se liquide una jornada recibirás un Sobre de Consumibles en el Correo del Club para elegir 1 de 3 cartas tácticas.
          </p>
        </section>
      ) : filteredLockerConsumables.length === 0 ? (
        <section className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] py-10 px-5 text-center space-y-2">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Ningún consumible coincide con el filtro actual.
          </p>
          <button
            type="button"
            onClick={() => {
              setCatFilter('all');
              setRarityFilter('all');
            }}
            className="px-3.5 py-1.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            Limpiar filtros
          </button>
        </section>
      ) : (
        <section className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-4">
          {filteredLockerConsumables.map((item) => {
            const isConfirmingDiscard = confirmDiscardId === item.id;
            const rarityMeta = CONSUMABLE_RARITY_META[item.rarity];
            return (
              <div
                key={item.id}
                data-testid={`locker-consumable-${item.id}`}
                className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-2 sm:p-2.5 flex flex-col justify-between gap-2 sm:gap-2.5 shadow-sm"
              >
                <div className="w-full">
                  <ConsumableCard
                    consumable={item}
                    showFoil={item.rarity === 'gold' || item.rarity === 'diamond'}
                    onClick={() => onSelectToApply(item)}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-mono px-0.5">
                    <span style={{ color: rarityMeta.accent }} className="font-bold uppercase">
                      {rarityMeta.label}
                    </span>
                    {item.createdMatchday && (
                      <span className="text-[var(--text-secondary)]">
                        J{item.createdMatchday}
                      </span>
                    )}
                  </div>

                  {isConfirmingDiscard ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => {
                          setConfirmDiscardId(null);
                          void onDiscardConsumable?.(item.id);
                        }}
                        className="flex-1 min-h-[40px] sm:min-h-0 py-2 sm:py-1.5 px-2 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white text-[11px] font-bold cursor-pointer transition-colors"
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDiscardId(null)}
                        className="min-h-[40px] sm:min-h-0 py-2 sm:py-1.5 px-2.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[11px] font-semibold text-[var(--text-secondary)] cursor-pointer transition-colors"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => onSelectToApply(item)}
                        data-testid={`use-consumable-${item.id}`}
                        className="flex-1 min-h-[40px] sm:min-h-0 py-2 sm:py-1.5 px-2.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        Usar
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => setConfirmDiscardId(item.id)}
                        title="Descartar consumible"
                        aria-label="Descartar consumible"
                        data-testid={`discard-consumable-${item.id}`}
                        className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 rounded-lg bg-[var(--bg-elevated)] hover:bg-[#FEE2E2] dark:hover:bg-[#7F1D1D]/45 border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Empty Locker Slots visual cues (full on sm+, compact summary on mobile to avoid excess vertical scroll) */}
          {catFilter === 'all' &&
            rarityFilter === 'all' &&
            Array.from({
              length: Math.max(0, CONSUMABLE_LOCKER_LIMIT - lockerConsumables.length),
            }).map((_, idx) => (
              <div
                key={`empty-slot-${idx}`}
                aria-hidden="true"
                className={`${
                  idx === 0 ? 'flex' : 'hidden sm:flex'
                } rounded-xl bg-[var(--bg-elevated)]/70 border border-dashed border-[var(--border-strong)] min-h-[160px] sm:min-h-[210px] flex-col items-center justify-center gap-1 text-[var(--text-muted)]`}
              >
                <ConsumableCardsIcon className="w-5 h-5 opacity-40" />
                <span className="font-mono text-[10px] uppercase tracking-wider opacity-65">
                  <span className="sm:hidden">
                    +{Math.max(0, CONSUMABLE_LOCKER_LIMIT - lockerConsumables.length)} libres
                  </span>
                  <span className="hidden sm:inline">Hueco libre</span>
                </span>
              </div>
            ))}
        </section>
      )}
    </div>
  );
};
